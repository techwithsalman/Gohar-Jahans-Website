// Keep MP4 bytes compressed until the playhead needs them. A request spans
// several keyframes, so crossing one isn't a reason to restart the transfer.
class HeroRanges {
  constructor(index, progress, unavailable) {
    this.index = index;
    this.progress = progress;
    this.unavailable = unavailable;
    this.groups = index.groups.map(packets => {
      const [offset, size] = packets[packets.length - 1];
      return { start: packets[0][0], end: offset + size, first: packets[0][2], packets };
    });
    this.jobs = new Set();
    this.bytes = 0;
    this.narrow = index.width < 1000;
    this.budget = this.narrow ? 12e6 : navigator.deviceMemory <= 4 ? 20e6 : 44e6;
    this.saveData = navigator.connection?.saveData;
  }

  plan(id, direction, moving) {
    const jump = Math.abs(id - this.id) > 3;
    const reversal = direction !== this.direction;
    this.id = id;
    this.direction = direction;
    this.moving = moving;
    // Only interrupt obsolete runs on a real seek. Keep contiguous reads
    // alive when the network falls behind the scroll position.
    for (const job of this.jobs) {
      const gap = Math.max(job.lo - id, id - job.hi, 0);
      const behind = direction > 0 ? job.hi < id : job.lo > id;
      if (gap > 1 && (jump || reversal && behind || behind && gap > 6)) {
        this.cancel(job);
      }
    }
    this.fill();
  }

  fill() {
    if (this.closed) return;
    const { groups, id, direction } = this;
    // A sustained gesture can bank spare throughput during the sparse
    // opening scenes for the more detailed, much larger closing scenes.
    const active = performance.now() - this.lastMotion < 400;
    const ahead = this.saveData || !this.moving ? 0 : direction < 0 ? 3 :
      !active ? 2 : this.budget < 30e6 && !this.narrow ? 4 : 15;
    // Sequential reads keep bandwidth on the earliest useful packet. Some
    // browser caches serialize concurrent Range reads of the same URL.
    const size = this.narrow ? 1.5e6 : 6e6;
    for (let step = 0; step <= ahead && !this.jobs.size; step++) {
      const at = id + step * direction;
      const group = groups[at];
      if (!group || group.data) continue;
      if (step && Math.abs(group.start - groups[id].start) > this.budget / 2) break;
      let lo = at, hi = at;
      const limit = this.saveData ? 0 : this.moving ? size : size / 2;
      while (groups[hi].end - groups[lo].start < limit) {
        const next = direction > 0 ? hi + 1 : lo - 1;
        if (!groups[next] || groups[next].data) break;
        lo = Math.min(next, lo);
        hi = Math.max(next, hi);
      }
      this.load(lo, hi);
    }
    // Reserve the closing keyframe group if a cold stream falls behind.
    // Subsequent sequential reads stop at this reserved range.
    const end = groups.length - 1;
    if (this.narrow && direction > 0 && ahead && id >= end * .6 && !groups[id].complete &&
        !groups[end].data && this.jobs.size < 2) this.load(end, end);
  }

  evict(extra) {
    if (this.bytes + extra <= this.budget) return;
    // Evict distant completed groups, never an in-flight buffer or the playhead.
    const candidates = this.groups.filter((g, i) => g.complete && i !== this.id);
    const center = this.groups[this.id].first;
    candidates.sort((a, b) => Math.abs(b.first - center) - Math.abs(a.first - center));
    for (const g of candidates) {
      this.drop(g);
      if (this.bytes + extra <= this.budget) break;
    }
  }

  drop(g) {
    if (g.data) this.bytes -= g.data.length;
    g.data = null;
    g.received = 0;
    g.complete = false;
  }

  cancel(job) {
    this.jobs.delete(job);
    clearTimeout(job.timer);
    job.controller.abort();
    for (let i = job.lo; i <= job.hi; i++) {
      if (!this.groups[i].complete) this.drop(this.groups[i]);
    }
  }

  // A missed speculative read must never tear down a healthy decoder or
  // throw away the reverse buffer. Re-plan only the missing visible span.
  recover(job) {
    this.cancel(job);
    if (this.closed || this.groups[this.id].data) return;
    if (this.id >= job.lo && this.id <= job.hi) {
      if (this.retry === this.id) return this.unavailable();
      this.retry = this.id;
    }
    this.fill();
  }

  async load(lo, hi) {
    const { groups } = this;
    const job = { lo, hi, controller: new AbortController() };
    const { signal } = job.controller;
    this.jobs.add(job);
    let lastPacket = performance.now();
    // A connection can remain open without delivering a single byte. Only
    // abandon it after sustained inactivity, never just because a file is big.
    const checkProgress = () => {
      const remaining = 8000 - (performance.now() - lastPacket);
      if (remaining > 0) job.timer = setTimeout(checkProgress, remaining);
      else this.recover(job);
    };
    job.timer = setTimeout(checkProgress, 8000);
    const start = groups[lo].start;
    const end = groups[hi].end;
    this.evict(end - start);
    for (let i = lo; i <= hi; i++) {
      const g = groups[i];
      g.data = new Uint8Array(g.end - g.start);
      g.received = 0;
      this.bytes += g.data.length;
    }

    let offset = start, id = lo;
    try {
      // Resume a truncated response once, without fetching the prefix again.
      for (let attempt = 0; attempt < 2 && offset < end; attempt++) {
        try {
          const response = await fetch(this.index.source, {
            headers: { Range: 'bytes=' + offset + '-' + (end - 1) },
            priority: lo <= this.id && hi >= this.id ? 'high' : 'low',
            signal
          });
          if (signal.aborted) return;
          if (response.status !== 206 || !response.headers.get('Content-Range')?.startsWith(
            'bytes ' + offset + '-' + (end - 1) + '/')) {
            this.cancel(job);
            this.unavailable();
            return;
          }
          const reader = response.body.getReader();
          while (offset < end) {
            const { done, value } = await reader.read();
            if (signal.aborted) return;
            if (done) break;
            lastPacket = performance.now();
            const next = offset + value.length;
            const firstId = id;
            // The original file interleaves small audio packets between GOPs.
            while (id <= hi && groups[id].start < next) {
              const g = groups[id];
              const from = Math.max(offset, g.start);
              const to = Math.min(next, g.end);
              g.data.set(value.subarray(from - offset, to - offset), from - g.start);
              g.received = to - g.start;
              if (to < g.end) break;
              g.complete = true;
              id++;
            }
            offset = next;
            if ((firstId <= this.id + 1 && id >= this.id - 1) || !groups[this.id].complete) {
              this.progress();
            }
          }
        } catch (error) {
          if (signal.aborted) return;
          if (attempt) throw error;
        }
      }
      if (offset !== end) throw new Error('Incomplete MP4 range');
      clearTimeout(job.timer);
      this.jobs.delete(job);
      if (this.retry >= lo && this.retry <= hi) this.retry = undefined;
      this.fill();
    } catch {
      if (signal.aborted) return;
      this.recover(job);
    }
  }

  dispose() {
    this.closed = true;
    for (const job of this.jobs) this.cancel(job);
    for (const g of this.groups) this.drop(g);
  }
}

// One asynchronous decoder, with separate bounds on input and decoded surfaces.
class HeroFrames {
  constructor(index, ready, unavailable) {
    this.index = index;
    this.ready = ready;
    this.unavailable = unavailable;
    this.frames = new Map();
    // VideoFrames pin hardware surfaces until close(). Leave headroom for
    // reference frames, including on decoders with small output pools.
    this.capacity = index.width < 1000 || navigator.deviceMemory <= 4 ? 8 : 12;
    this.config = {
      codec: index.codec, codedWidth: index.width, codedHeight: index.height,
      description: Uint8Array.from(index.description.match(/../g), hex => parseInt(hex, 16)),
      optimizeForLatency: true
    };
    this.ranges = new HeroRanges(index, () => this.pump(), unavailable);
    this.groups = this.ranges.groups;
    this.groupOf = new Uint16Array(index.count);
    this.groups.forEach((g, id) => this.groupOf.fill(id, g.first, g.first + g.packets.length));
  }

  request(target, direction, drawn) {
    if (Math.abs(target - this.target) > this.capacity) {
      for (const [i, frame] of this.frames) {
        if (Math.abs(i - target) <= this.capacity) continue;
        frame.close();
        this.frames.delete(i);
      }
    }
    this.target = target;
    this.direction = direction;
    this.drawn = drawn;
    const id = this.groupOf[target];
    const moving = target > 0 && target < this.index.count - 1;
    if (moving) this.ranges.lastMotion = performance.now();
    if (this.id !== id || this.previousDirection !== direction || this.moving !== moving) {
      this.id = id;
      this.previousDirection = direction;
      this.moving = moving;
      this.ranges.plan(id, direction, moving);
    }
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
    // In reverse, consume most of the retained run before replaying the
    // keyframe. Chasing a single newly exposed frame each tick wastes CPU.
    const lead = direction < 0 ? 2 : Math.floor(this.capacity * .6);
    while (frames.has(wanted) && Math.abs(wanted - target) < lead) {
      wanted += direction;
    }
    if (frames.has(wanted) || wanted < 0 || wanted >= groupOf.length) return;
    let id = groupOf[wanted];
    const readable = i => groups[i].received >= groups[i].packets[0][1];
    if (!readable(id)) {
      // On a cold connection keep displaying arriving packets between the
      // last painted frame and the target instead of waiting for a new GOP.
      const step = Math.sign(this.drawn - wanted);
      while (id !== groupOf[this.drawn] && !readable(id)) id += step;
      if (!readable(id)) return;
      wanted = step < 0 ? groups[id].first + groups[id].packets.length - 1 : groups[id].first;
      if (frames.has(wanted) || (id === this.part && wanted <= this.output)) return;
    }
    const g = groups[id];
    if (this.part !== id || (wanted <= this.output && !frames.has(wanted))) {
      this.start(id);
    }
    // A B-frame can depend on a future reference. Limit both submitted
    // packets and unreturned output, including when the decoder is hardware-backed.
    const limit = Math.min(g.packets.length, wanted - g.first + 5 + (direction > 0 ? 3 : 0));
    while (this.cursor < limit && this.decoder.decodeQueueSize < 6 &&
           this.cursor + g.first - this.output <= 12) {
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
    this.decoder?.close();
    this.part = id;
    this.cursor = 0;
    this.output = this.groups[id].first - 1;
    this.flushing = false;
    const decoder = this.decoder = new VideoDecoder({
      output: frame => {
        if (decoder !== this.decoder) return frame.close();
        const index = Math.round(frame.timestamp * this.index.fps / 1e6);
        this.output = index;
        this.frames.get(index)?.close();
        this.frames.set(index, frame);
        this.trim();
        if (this.frames.has(index)) this.ready(index);
        this.pump();
      },
      error: () => { if (decoder === this.decoder) this.unavailable(); }
    });
    decoder.configure(this.config);
    decoder.ondequeue = () => { if (decoder === this.decoder) this.pump(); };
  }

  trim() {
    if (this.frames.size <= this.capacity) return;
    let discard, worst = -1;
    for (const index of this.frames.keys()) {
      const delta = (index - this.target) * this.direction;
      const cost = delta < 0 ? -delta * 4 : delta;
      if (cost > worst) {
        discard = index;
        worst = cost;
      }
    }
    this.frames.get(discard).close();
    this.frames.delete(discard);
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
    this.ranges.dispose();
    for (const frame of this.frames.values()) frame.close();
    this.frames.clear();
  }
}
