// Validate deployed packet offsets against each MP4 without decoding in Node.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const manifest = fs.readFileSync('js/hero-index.js', 'utf8');
const tracks = vm.runInNewContext(manifest + '\n[HERO_INDEX, HERO_PORTRAIT]');
const home = fs.readFileSync('index.html', 'utf8');

for (const [i, track] of tracks.entries()) {
  assert.equal(track.count, 774);
  assert.equal(track.fps, 30);
  assert.equal(track.width, i ? 576 : 1920);
  assert.equal(track.height, 1080);
  assert(fs.existsSync(track.source));
  const frames = new Set();
  let total = 0;
  for (const [id, part] of track.parts.entries()) {
    const file = fs.readFileSync(part.source);
    total += file.length;
    assert.equal(file.toString('ascii', 4, 8), 'ftyp');
    const groups = track.groups.slice(part.group, track.parts[id + 1]?.group);
    assert.equal(part.first, frames.size);
    let end = 0;
    for (const group of groups) {
      const first = frames.size;
      assert.equal(group[0][2], first);
      for (const [offset, size, frame] of group) {
        assert(offset >= end && size > 4 && offset + size <= file.length, part.source);
        assert(!frames.has(frame) && frame >= first && frame < first + group.length);
        let nal = offset;
        end = offset + size;
        while (nal < end) nal += 4 + file.readUInt32BE(nal);
        assert.equal(nal, end, part.source);
        frames.add(frame);
      }
    }
    assert.equal(end, file.length, 'Re-index clips that have trailing data');
  }
  assert.equal(frames.size, track.count);
  console.log(track.width, 'x', track.height, frames.size, 'frames,', total, 'bytes');
}
for (let frame = 0; frame < 774; frame++) {
  const name = 'assets/scroll-frames/frame_' + String(frame).padStart(4, '0') + '.webp';
  assert(fs.statSync(name).size > 0, name);
}
for (const file of ['hero-index', 'hero-frames', 'hero-scroll']) {
  assert(home.includes('src="js/' + file + '.js?v='));
}
console.log('Verified both timelines and all 774 source frames.');

// Simulate a connection dropping partway through a packet. Both a server
// honoring Range and one returning the full response must recover exactly.
async function verifyResume(track, status) {
  const file = fs.readFileSync(track.parts[0].source);
  const offset = 135791;
  const requests = [];
  const fetch = async (url, options) => {
    requests.push(options.headers?.Range);
    if (requests.length === 1) {
      let sent = false;
      const read = async () => {
        if (sent) throw new Error('Simulated interruption');
        sent = true;
        return { value: file.subarray(0, offset) };
      };
      return { ok: true, status: 200, body: { getReader: () => ({ read }) } };
    }
    if (status === 200) return new Response(file);
    const range = 'bytes ' + offset + '-' + (file.length - 1) + '/' + file.length;
    return new Response(file.subarray(offset), { status, headers: { 'Content-Range': range } });
  };
  const source = fs.readFileSync('js/hero-frames.js', 'utf8');
  const Clips = vm.runInNewContext(source + '\nHeroClips', {
    navigator: {}, performance, setTimeout, clearTimeout, fetch, AbortController
  });
  const clips = new Clips(track, () => {}, () => assert.fail('Unexpected native fallback'));
  clips.part = 0;
  clips.target = 0;
  const part = clips.parts[0];
  await clips.load(part);
  assert.deepEqual(requests, [undefined, 'bytes=' + offset + '-']);
  assert(part.complete && file.equals(part.data));
  assert.equal(clips.jobs.size, 0);
  clips.dispose();
  assert.equal(clips.bytes, 0);
}

Promise.all(tracks.flatMap(track => [verifyResume(track, 206), verifyResume(track, 200)]))
  .then(() => console.log('Verified interrupted clip recovery with and without range support.'))
  .catch(error => { console.error(error); process.exitCode = 1; });
