// Rebuild from the project root with Node and FFprobe. Each cacheable clip
// starts at a keyframe. Packet positions are local to its own MP4 container.
const { execFileSync } = require('node:child_process');
const { writeFileSync } = require('node:fs');
const assert = require('node:assert/strict');

function build(source) {
  function probe(...args) {
    return JSON.parse(execFileSync('ffprobe', [
      '-v', 'error', '-select_streams', 'v:0', '-of', 'json', ...args, source
    ], { encoding: 'utf8' }));
  }

  const { streams: [video] } = probe('-show_data', '-show_entries',
    'stream=codec_tag_string,width,height,start_time,avg_frame_rate,nb_frames,extradata,extradata_size');
  const { packets } = probe('-show_entries', 'packet=pts,pos,size,flags');
  assert.equal(video.codec_tag_string, 'avc1');
  assert.equal(packets.length, Number(video.nb_frames));
  const [rate, scale] = video.avg_frame_rate.split('/').map(Number);
  const description = video.extradata.trim().split('\n')
    .map(line => line.slice(10, 49).replace(/ /g, '')).join('');
  assert.equal(description.length, video.extradata_size * 2);

  // B-frames appear out of order in the file. PTS determines the canvas frame.
  const sorted = packets.map(p => p.pts).sort((a, b) => a - b);
  const indices = new Map(sorted.map((pts, index) => [pts, index]));
  assert.equal(indices.size, packets.length);
  const groups = [];
  for (const packet of packets) {
    if (packet.flags.includes('K')) groups.push([]);
    groups.at(-1).push([Number(packet.pos), Number(packet.size), indices.get(packet.pts)]);
  }
  let first = 0;
  for (const group of groups) {
    assert.equal(group[0][2], first);
    assert(group.every(([, , frame]) => frame >= first && frame < first + group.length));
    first += group.length;
  }
  const index = {
    source, width: video.width, height: video.height, fps: rate / scale, count: packets.length,
    start: Number(video.start_time), codec: 'avc1.' + description.slice(2, 8), description, groups
  };
  return index;
}

function timeline(name, length, fallback) {
  const parts = [], groups = [];
  let count = 0, format;
  for (let n = 0; n < length; n++) {
    const source = 'assets/hero/' + name + '-' + String(n).padStart(2, '0') + '.mp4';
    const clip = build(source);
    const { width, height, fps, codec, description } = clip;
    const config = { width, height, fps, codec, description };
    if (format) assert.deepEqual(config, format);
    format = config;
    parts.push({ source, first: count, start: clip.start, group: groups.length });
    for (const packets of clip.groups) {
      groups.push(packets.map(([offset, size, i]) => [offset, size, count + i]));
    }
    count += clip.count;
  }
  return { ...format, count, parts, groups, source: fallback, start: build(fallback).start };
}

const wide = timeline('hall-v2', 10, 'assets/202612290217.mp4');
const narrow = timeline('aisle-v1', 5, 'assets/hero-portrait.mp4');
for (const key of ['height', 'fps', 'count']) assert.equal(narrow[key], wide[key]);
assert.equal(wide.count, 774);
writeFileSync('js/hero-index.js', 'const HERO_INDEX = ' + JSON.stringify(wide) +
  ';\nconst HERO_PORTRAIT = ' + JSON.stringify(narrow) + ';\n');
console.log(wide.count, 'frames in both tracks');
