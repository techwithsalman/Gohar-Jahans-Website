// Cache complete, versioned MP4 clips over ordinary HTTP 200 responses. A
// reversal may change the order of future reads, never invalidate downloaded
// packets. Each clip starts on a keyframe and works in a native video too.
class HeroClips {
  constructor(index, progress, unavailable) {
    this.index = index;
    this.progress = progress;
    this.unavailable = unavailable;
    this.groups = index.groups.map(packets => {
      const [offset, size] = packets.at(-1);
      return { start: packets[0][0], end: offset + size, first: packets[0][2], packets, received: 0 };
    });
    this.parts = index.parts.map((part, id) => {
      const next = index.parts[id + 1];
      const groups = this.groups.slice(part.group, next?.group);
      for (const g of groups) g.part = id;
      return { ...part, groups, id, failures: 0, last: (next?.first ?? index.count) - 1, size: groups.at(-1).end };
    });
    this.groupOf = new Uint16Array(index.count);
    this.groups.forEach((g, i) => this.groupOf.fill(i, g.first, g.first + g.packets.length));

    this.narrow = index.width < 1000;
    this.saveData = navigator.connection?.saveData;
    this.budget = this.narrow ? 11e6 : navigator.deviceMemory <= 4 ? 20e6 : 36e6;
    this.speed = 0;
    this.rate = (navigator.connection?.downlink || (this.narrow ? 5 : 15)) * 125000;
    this.bytes = 0;
    this.jobs = new Set();
  }

  plan(target, direction) {
    const now = performance.now();
    const delta = Math.abs(target - this.target);
    if (delta && delta < 40) {
      const speed = delta * 1000 / Math.max(10, now - this.time);
      this.speed = .8 * this.speed + .2 * Math.min(120, speed);
    }
    this.time = now;
    this.target = target;
    const part = this.groups[this.groupOf[target]].part;
    const change = this.part !== part || direction !== this.direction;
    this.part = part;
    this.direction = direction;
    if (change || now - this.lastPlan > 160) this.fill();
  }

  fill() {
    if (this.closed) return;
    this.lastPlan = performance.now();
    const current = this.parts[this.part];
    if (!current.data) {
      if (this.jobs.size >= 2) return;
      this.load(current);
    }
    if (this.saveData || this.jobs.size >= 2 || !this.target ||
        this.lastPlan - this.time > 600) return;

    // Keep one download ahead of playback. On long-latency links, overlap
    // the next handshake with the tail of the previous response. Avoid
    // splitting bandwidth while the current picture is still at risk.
    if (!current.complete && current.received < Math.min(350000, current.size / 2)) return;
    const speed = Math.max(30, this.speed);
    for (let i = this.part + this.direction; this.parts[i]; i += this.direction) {
      const next = this.parts[i];
      if (next.data) continue;
      if (next.failures) break;
      const distance = this.direction > 0 ? next.first - this.target : this.target - next.last;
      const rate = Math.max(this.rate, 80000);
      const seconds = next.size / rate;
      const horizon = Math.min(14, Math.max(this.narrow ? 6 : 9, 3 + 2 * seconds));
      if (distance > speed * horizon) break;
      const pending = this.jobs.values().next().value;
      if (pending) {
        const tail = (pending.size - pending.received) / rate;
        const slack = Math.max(.5, Math.min(1.6, this.latency ?? .8));
        if (tail > slack && distance / speed > seconds + slack) break;
      }
      this.load(next);
      break;
    }
  }

  drop(part) {
    if (!part.data) return;
    this.bytes -= part.size;
    part.data = null;
    part.complete = false;
    part.received = 0;
    for (const g of part.groups) {
      g.data = null;
      g.received = 0;
    }
  }

  async load(part) {
    while (this.bytes + part.size > this.budget) {
      const distant = this.parts.filter(p => p.complete && p.id !== this.part && !this.jobs.has(p))
        .sort((a, b) => Math.abs(b.id - this.part) - Math.abs(a.id - this.part))[0];
      if (!distant || (part.id !== this.part &&
          Math.abs(distant.id - this.part) < Math.abs(part.id - this.part))) return;
      this.drop(distant);
    }
    part.data = new Uint8Array(part.size);
    this.bytes += part.size;
    part.received = 0;
    for (const g of part.groups) g.data = part.data.subarray(g.start, g.end);
    this.jobs.add(part);
    try {
      await this.read(part);
    } catch {
      if (this.closed) return;
      // An interrupted connection can leave useful, already displayed
      // packets in memory. Resume once without downloading that prefix again.
      if (part.received && part.received < part.size && !part.failures &&
          Math.abs(this.part - part.id) <= 1) {
        part.failures++;
        try {
          await this.read(part);
        } catch {
          if (this.closed) return;
        }
      }
      if (!this.closed && !part.complete) {
        this.drop(part);
        // A failed prediction must not tear down healthy buffered playback.
        if (++part.failures >= 2 && part.id === this.part) {
          this.unavailable();
          return;
        }
      }
    } finally {
      this.jobs.delete(part);
    }
    if (this.closed) return;
    this.fill();
    this.progress();
  }

  async read(part) {
    let offset = part.received;
    const controller = part.controller = new AbortController();
    const started = performance.now();
    let last = started;
    const watchdog = () => {
      const left = 12000 - (performance.now() - last);
      if (left > 0) part.timer = setTimeout(watchdog, left);
      else controller.abort();
    };
    part.timer = setTimeout(watchdog, 12000);
    try {
      const response = await fetch(part.source, {
        signal: controller.signal, cache: offset ? 'no-store' : 'force-cache',
        headers: offset ? { Range: 'bytes=' + offset + '-' } : undefined,
        priority: part.id === this.part ? 'high' : 'low'
      });
      if (!response.ok || !response.body) throw new Error('MP4 unavailable');
      if (response.status === 206) {
        const expected = 'bytes ' + offset + '-' + (part.size - 1) + '/' + part.size;
        if (response.headers.get('Content-Range') !== expected) {
          controller.abort();
          throw new Error('Invalid clip range');
        }
      } else if (offset) {
        // A server may ignore Range and return the entire immutable clip.
        offset = part.received = 0;
      }
      const latency = (performance.now() - started) / 1000;
      this.latency = Math.max(latency, (this.latency ?? .8) * .8);
      const reader = response.body.getReader();
      while (!this.closed) {
        const { done, value } = await reader.read();
        if (done) break;
        if (this.closed) return;
        last = performance.now();
        // Only copy the indexed video bytes, ignoring container padding.
        const end = Math.min(part.size, part.received + value.byteLength);
        if (end > part.received) {
          part.data.set(value.subarray(0, end - part.received), part.received);
          part.received = end;
          for (const g of part.groups) {
            if (g.start >= end) break;
            g.received = Math.min(g.end, end) - g.start;
          }
          if (part.id === this.part || Math.abs(part.id - this.part) === 1) this.progress();
        }
      }
      if (this.closed) return;
      if (part.received !== part.size) throw new Error('Truncated video clip');
      part.complete = true;
      const measured = (part.size - offset) * 1000 / Math.max(1, last - started);
      this.rate = Math.min(10e6, measured * .7 + this.rate * .3);
    } finally {
      clearTimeout(part.timer);
    }
  }

  dispose() {
    this.closed = true;
    for (const part of this.jobs) {
      clearTimeout(part.timer);
      part.controller.abort();
    }
    for (const part of this.parts) this.drop(part);
  }
}

// One asynchronous decoder, with separate bounds on input and decoded surfaces.
class HeroFrames {
  constructor(index, ready, unavailable) {
    this.index = index;
    this.ready = ready;
    this.unavailable = unavailable;
    this.frames = new Map();
    const accelerate = typeof OffscreenCanvas !== 'undefined' && !(navigator.deviceMemory <= 2);
    this.capacity = index.width < 1000 ? (navigator.deviceMemory <= 2 ? 15 : 26)
      : navigator.deviceMemory <= 4 ? 15 : 20;
    this.accelerate = accelerate;
    this.config = {
      codec: index.codec, codedWidth: index.width, codedHeight: index.height,
      description: Uint8Array.from(index.description.match(/../g), hex => parseInt(hex, 16)),
      optimizeForLatency: accelerate,
      hardwareAcceleration: accelerate ? 'no-preference' : 'prefer-software'
    };
    this.clips = new HeroClips(index, () => this.pump(), unavailable);
    this.groups = this.clips.groups;
    this.groupOf = this.clips.groupOf;
  }

  request(target, direction) {
    if (Math.abs(target - this.target) > this.capacity) {
      for (const i of this.frames.keys()) {
        if (Math.abs(i - target) <= this.capacity) continue;
        this.discard(i);
      }
    }
    this.target = target;
    this.direction = direction;
    this.clips.plan(target, direction);
    this.pump();
  }

  pump() {
    if (this.closed) return;
    try {
      this.decode();
    } catch {
      this.unavailable();
    }
  }

  decode() {
    const { target, direction, groupOf, frames, groups } = this;
    // Warm the next window, including the previous keyframe on reverse.
    let wanted = target;
    // Start the preceding group while there are still cached frames to show.
    const lead = direction < 0 ? Math.max(4, this.capacity - 12) : 6;
    while (frames.has(wanted) && Math.abs(wanted - target) < lead) {
      wanted += direction;
    }
    if (frames.has(wanted) || wanted < 0 || wanted >= groupOf.length) return;
    const id = groupOf[wanted];
    const g = groups[id];
    if (g.received < g.packets[0][1]) return;
    if (this.part !== id || (wanted <= this.output && !frames.has(wanted))) {
      this.start(id);
    }
    // Reverse needs the end of the preceding group first. Forward needs
    // enough future references for B-frames. Bound both input and output.
    const limit = direction < 0 ? g.packets.length : Math.min(g.packets.length, wanted - g.first + 9);
    while (this.cursor < limit && this.decoder.decodeQueueSize < 10 &&
           this.cursor + g.first - this.output <= 16) {
      const [offset, size, index] = g.packets[this.cursor];
      const relative = offset - g.start;
      if (relative + size > g.received) break;
      this.decoder.decode(new EncodedVideoChunk({
        type: this.cursor === 0 ? 'key' : 'delta',
        timestamp: Math.round(index * 1e6 / this.index.fps),
        data: g.data.subarray(relative, relative + size)
      }));
      this.cursor++;
    }
    if (this.cursor === g.packets.length && !this.flushing) {
      this.flushing = true;
      const decoder = this.decoder;
      decoder.flush().catch(() => {
        if (decoder === this.decoder) this.unavailable();
      });
    }
  }

  start(id) {
    this.part = id;
    this.cursor = 0;
    // We can submit a fresh keyframe on the same codec after a complete
    // group. Reconfigure only when a seek leaves output in flight.
    const drained = this.flushing && this.output === this.groupEnd;
    this.output = this.groups[id].first - 1;
    this.groupEnd = this.output + this.groups[id].packets.length;
    this.flushing = false;
    if (drained) return;
    this.decoder?.close();
    const decoder = this.decoder = new VideoDecoder({
      output: frame => {
        if (decoder !== this.decoder) return frame.close();
        const index = Math.round(frame.timestamp * this.index.fps / 1e6);
        this.output = index;
        this.retain(frame, index);
      },
      error: () => { if (decoder === this.decoder) this.unavailable(); }
    });
    decoder.configure(this.config);
    decoder.ondequeue = () => { if (decoder === this.decoder) this.pump(); };
  }

  retain(frame, index) {
    this.discard(index);
    // Holding a whole reverse window can exhaust a hardware decoder's
    // surface pool. Take an independent snapshot without a CPU readback.
    if (this.accelerate) {
      try {
        if (!this.surface) {
          this.surface = new OffscreenCanvas(this.index.width, this.index.height);
          this.context = this.surface.getContext('2d', { alpha: false });
        }
        this.context.drawImage(frame, 0, 0);
        const picture = this.surface.transferToImageBitmap();
        frame.close();
        frame = picture;
      } catch {
        frame.close();
        return this.unavailable();
      }
    }
    this.frames.set(index, frame);
    this.trim();
    if (this.frames.has(index)) this.ready(index);
    this.pump();
  }

  discard(index) {
    this.frames.get(index)?.close();
    this.frames.delete(index);
  }

  trim() {
    if (this.frames.size <= this.capacity) return;
    let discard, worst = -1;
    for (const index of this.frames.keys()) {
      const delta = (index - this.target) * this.direction;
      // Reverse requires replay from the keyframe. Retain a contiguous
      // window before the target, discarding surplus B-frame output first.
      const cost = delta < 0 ? this.capacity + 1 - delta : delta;
      if (cost > worst) {
        discard = index;
        worst = cost;
      }
    }
    this.discard(discard);
  }

  closest(from, to) {
    let best = from;
    for (const index of this.frames.keys()) {
      if (to > from ? index > best && index <= to : index < best && index >= to) best = index;
    }
    return best === from ? null : { index: best, image: this.frames.get(best) };
  }

  dispose() {
    this.closed = true;
    if (this.decoder && this.decoder.state !== 'closed') this.decoder.close();
    this.decoder = null;
    this.clips.dispose();
    for (const frame of this.frames.values()) frame.close();
    this.frames.clear();
    this.surface = this.context = null;
  }
}

// Seek directly inside independently playable clips. Safari can use native
// range reads and hardware decoding without waiting for a Blob to complete.
class HeroNativeFrames {
  constructor(index, ready, unavailable) {
    this.index = index;
    this.ready = ready;
    this.unavailable = unavailable;
    this.videos = new Map();
  }

  prepare(part) {
    if (this.videos.has(part)) return this.videos.get(part);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.onloadedmetadata = () => this.pump();
    video.onloadeddata = () => this.ready();
    video.onerror = () => {
      if (this.part === part) this.unavailable();
      else this.remove(part);
    };
    video.onseeked = () => {
      if (video !== this.video || video.seeking || this.seeking == null) return;
      this.available = this.seeking;
      this.seeking = null;
      this.ready();
    };
    this.videos.set(part, video);
    video.src = part.source;
    return video;
  }

  request(target, direction) {
    this.target = target;
    const parts = this.index.parts;
    const id = parts.findIndex((_, i) => target < (parts[i + 1]?.first ?? this.index.count));
    const part = parts[id];
    if (part !== this.part) {
      this.part = part;
      this.seeking = this.available = null;
      this.video = this.prepare(part);
    }
    const ahead = parts[id + direction];
    const distance = direction > 0 ? ahead?.first - target : target - part.first;
    if (ahead && distance < 65 && target && !navigator.connection?.saveData) this.prepare(ahead);
    for (const other of this.videos.keys()) {
      if (other !== part && other !== ahead) this.remove(other);
    }
    this.pump();
  }

  pump() {
    const video = this.video;
    if (!video?.readyState || this.seeking != null || this.available != null) return;
    this.seeking = this.target;
    video.currentTime = this.part.start + (this.target - this.part.first + .5) / this.index.fps;
  }

  closest(from, to) {
    const index = this.available;
    if (index == null || this.video.readyState < 2) return null;
    this.available = null;
    // drawImage needs the completed seek until the current paint finishes.
    if (index !== this.target) queueMicrotask(() => this.pump());
    if (to > from ? index > from && index <= to : index < from && index >= to) {
      return { index, image: this.video };
    }
    return null;
  }

  remove(part) {
    const video = this.videos.get(part);
    this.videos.delete(part);
    video.onloadedmetadata = video.onloadeddata = video.onseeked = video.onerror = null;
    video.removeAttribute('src');
    video.load();
  }

  dispose() {
    this.video = null;
    for (const part of this.videos.keys()) this.remove(part);
  }
}
