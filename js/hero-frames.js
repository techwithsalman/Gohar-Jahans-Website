// Each group begins at an H.264 keyframe. The index lets us request just that
// span of the original MP4 and skip interleaved audio without transcoding.
class HeroFrames {
  constructor(index, ready, unavailable) {
    this.index = index;
    this.ready = ready;
    this.unavailable = unavailable;
    this.frames = new Map();
    this.ranges = new Map();
    this.loading = new Map();
    const small = matchMedia('(max-width: 768px)').matches || navigator.deviceMemory <= 4;
    this.capacity = small ? 8 : 14;
    this.config = {
      codec: index.codec, codedWidth: index.width, codedHeight: index.height,
      description: Uint8Array.from(index.description.match(/../g), pair => parseInt(pair, 16)),
      optimizeForLatency: true
    };
  }

  request(frame, direction) {
    this.target = frame;
    this.direction = direction;
    const groups = this.index.groups;
    const current = groups.findIndex(group => frame < group[0][2] + group.length);
    const next = current + direction;
    this.current = current;
    // Drop requests on large jumps, but retain the adjacent group on reversals.
    for (const [id, controller] of this.loading) {
      if (id !== current && id !== next) {
        this.loading.delete(id);
        this.ranges.delete(id);
        controller.abort();
      }
    }
    for (const id of this.ranges.keys()) {
      if (Math.abs(id - current) > 1) this.ranges.delete(id);
    }
    this.load(current);
    // On slow links the visible group gets the full connection first.
    if (this.ranges.get(current)?.complete) this.prefetch();
    this.pump();
  }

  prefetch() {
    const next = this.current + this.direction;
    if (this.index.groups[next] && this.target > 0 && !navigator.connection?.saveData) {
      this.load(next);
    }
  }

  async load(id) {
    if (this.loading.has(id) || this.ranges.has(id)) return;
    const group = this.index.groups[id];
    const start = group[0][0];
    const [last, size] = group[group.length - 1];
    const end = last + size - 1;
    const controller = new AbortController();
    this.loading.set(id, controller);
    try {
      const response = await fetch(this.index.source, {
        headers: { Range: 'bytes=' + start + '-' + end },
        priority: id === this.current ? 'high' : 'low',
        signal: controller.signal
      });
      if (controller.signal.aborted) return;
      if (response.status !== 206) {
        controller.abort();
        this.unavailable();
        return;
      }
      // Decode complete packets as they arrive. A full range can exceed 4 MB.
      const range = { bytes: new Uint8Array(end - start + 1), received: 0 };
      this.ranges.set(id, range);
      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (controller.signal.aborted) return;
        if (done) break;
        range.bytes.set(value, range.received);
        range.received += value.byteLength;
        if (id === this.current || id === this.current + 1) this.pump();
      }
      if (range.received !== range.bytes.length) throw new Error('Incomplete video range');
      range.complete = true;
      if (id === this.current) this.prefetch();
    } catch {
      if (controller.signal.aborted) return;
      this.ranges.delete(id);
      if (id === this.current) this.unavailable();
    } finally {
      if (this.loading.get(id) === controller) this.loading.delete(id);
    }
  }

  // Feed a single decoder in file order. A short lookahead covers reordered
  // frames. Reverse playback restarts from a keyframe only on a cache miss.
  pump() {
    const id = this.current;
    const range = this.ranges.get(id);
    if (!range) return;
    const group = this.index.groups[id];
    if (range.received < group[0][1]) return;
    const start = group[0][2];
    const cached = this.frames.has(this.target);
    if (!this.decoder || this.cursor < start || start < this.decodeStart ||
        (this.target <= this.outputIndex && !cached)) {
      if (cached) return;
      this.stopDecoder();
      this.decodeStart = this.cursor = start;
      this.outputIndex = -1;
      const decoder = this.decoder = new VideoDecoder({
        output: frame => {
          const index = Math.round(frame.timestamp * this.index.fps / 1e6);
          this.outputIndex = index;
          this.frames.get(index)?.close();
          this.frames.set(index, frame);
          this.trim();
          if (this.frames.has(index)) this.ready(index);
        },
        error: () => {
          if (this.decoder === decoder) this.unavailable();
        }
      });
      decoder.configure(this.config);
    }
    const ahead = this.direction === 1 ? this.capacity - 3 : 2;
    // Use an absolute packet cursor so the same decoder can warm the next
    // keyframe before the scroll position crosses a range boundary.
    const limit = this.target + ahead + 4;
    for (let part = id; part <= id + 1 && this.cursor < limit; part++) {
      const buffer = this.ranges.get(part);
      if (!buffer) return;
      const packets = this.index.groups[part];
      const first = packets[0][2];
      const end = first + packets.length;
      if (this.cursor >= end) continue;
      while (this.cursor < Math.min(limit, end)) {
        const [offset, size, index] = packets[this.cursor - first];
        const relative = offset - packets[0][0];
        if (relative + size > buffer.received) return;
        this.cursor++;
        this.decoder.decode(new EncodedVideoChunk({
          type: index === first ? 'key' : 'delta',
          timestamp: Math.round(index * 1e6 / this.index.fps),
          data: buffer.bytes.subarray(relative, relative + size)
        }));
      }
      if (this.cursor === end) {
        const decoder = this.decoder;
        decoder.flush().catch(() => {
          if (this.decoder === decoder) this.unavailable();
        });
      }
    }
  }

  trim() {
    if (this.frames.size <= this.capacity) return;
    let discard;
    let worst = -1;
    for (const index of this.frames.keys()) {
      const delta = (index - this.target) * this.direction;
      const cost = delta < 0 ? -delta * 3 : delta;
      if (cost > worst) {
        discard = index;
        worst = cost;
      }
    }
    this.frames.get(discard).close();
    this.frames.delete(discard);
  }

  // A late decode may advance the visible image toward the requested frame,
  // but must never overshoot or rewind it.
  closest(from, to) {
    let best = from;
    for (const index of this.frames.keys()) {
      if (to > from ? index > best && index <= to : index < best && index >= to) best = index;
    }
    return best === from ? null : { index: best, image: this.frames.get(best) };
  }

  stopDecoder() {
    if (this.decoder && this.decoder.state !== 'closed') this.decoder.close();
    this.decoder = null;
  }

  dispose() {
    this.stopDecoder();
    for (const controller of this.loading.values()) controller.abort();
    for (const frame of this.frames.values()) frame.close();
    this.frames.clear();
    this.loading.clear();
    this.ranges.clear();
  }
}
