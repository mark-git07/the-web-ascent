import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const out = path.dirname(fileURLToPath(import.meta.url));
const version = process.argv[2] || 'v2';
assert(/^v\d+$/.test(version));
const rig = path.join(out, `rig-${version}`);
const framesDir = path.join(out, `frames-${version}`);
fs.mkdirSync(framesDir, { recursive: true });
function magick(args, binary = false) {
  const p = spawnSync('/opt/homebrew/bin/magick', args, { maxBuffer: 64 * 1024 * 1024 });
  if (p.status !== 0) throw new Error(p.stderr.toString());
  return binary ? p.stdout : p.stdout.toString().trim();
}
const metrics = JSON.parse(fs.readFileSync(path.join(rig, 'rig-metrics.json'), 'utf8'));
assert.equal(metrics.frames, 24);
assert(metrics.maxLegLengthError < 1e-5);
const elbows = metrics.leftElbowPositions.map(p => p[2]);
assert(Math.max(...elbows) - Math.min(...elbows) > 0.20, 'Arm must swing visibly');
if (version === 'v3') {
  const bends = metrics.elbowBendDegrees;
  assert(Math.min(...bends) > 40, 'Elbows must remain visibly bent');
  assert(Math.max(...bends) > 65, 'Elbows must flex through the step');
  assert(Math.max(...bends) - Math.min(...bends) > 20, 'Elbow flexion must vary through the gait');
}
const bg = path.join(out, 'background-960.png');
magick([path.join(out, 'mountain-background.png'), '-resize', '960x720!', bg]);

// Ground origin in a 512x640 orthographic render. Camera looks at y=1.05.
const camHeight = 4.8 - 1.05;
const horizontal = Math.hypot(5, 6);
const upY = horizontal / Math.hypot(horizontal, camHeight);
const origin = { x: 256, y: 320 + 1.05 * upY * 640 / 2.8 };
const smooth = t => t * t * (3 - 2 * t);
const count = 168;
const files = [];
for (let f = 0; f < count; f++) {
  const t = f / (count - 1);
  const distance = (1 - Math.exp(-0.4 * t)) / (1 - Math.exp(-0.4));
  const scale = 0.80 * Math.exp(-0.4 * t);
  const x = 380 + 365 * distance;
  const y = 650 - 236 * distance;
  const opacity = smooth(Math.min(1, f / 8, (count - 1 - f) / 8));
  const left = Math.round(x - origin.x * scale);
  const top = Math.round(y - origin.y * scale);
  const file = path.join(framesDir, `frame-${String(f).padStart(3, '0')}.png`);
  magick([
    bg,
    '-fill', `rgba(35,43,34,${(0.18 * opacity).toFixed(4)})`,
    '-draw', `translate ${x},${y + 1} rotate -31 ellipse 0,0 ${45 * scale},${8 * scale} 0,360`,
    '(', path.join(rig, `rig-${String(f % 24).padStart(2, '0')}.png`),
    '-resize', `${Math.round(512 * scale)}x${Math.round(640 * scale)}!`,
    '-channel', 'A', '-evaluate', 'multiply', String(opacity), '+channel', ')',
    '-geometry', `+${left}+${top}`, '-compose', 'Over', '-composite', file,
  ]);
  files.push(file);
  if (f % 24 === 0) console.log(`Composited ${f + 1}/${count}`);
}
const palette = path.join(out, `palette-${version}.png`);
magick([bg, ...[12, 36, 60, 84, 108, 132, 156].map(f => files[f]), '-append', '-resize', '20%', '+dither', '-colors', '256', '-unique-colors', palette]);
const gif = path.join(out, `hiker-walking-uphill-${version}.gif`);
magick(['-delay', '5', ...files, '-loop', '0', '+dither', '-remap', palette, '-layers', 'Optimize', gif]);
magick(['montage', ...[24, 27, 30, 33, 36, 39, 42, 45].map(f => files[f]), '-thumbnail', '360x270', '-tile', '4x2', '-geometry', '+4+4', path.join(out, `walk-cycle-${version}.jpg`)]);
magick(['montage', ...[12, 48, 84, 120, 156].map(f => files[f]), '-thumbnail', '288x216', '-tile', '5x1', '-geometry', '+4+4', path.join(out, `trail-progress-${version}.jpg`)]);
const stats = { file: gif, width: 960, height: 720, frames: count, framesPerSecond: 20, durationSeconds: count / 20, bytes: fs.statSync(gif).size, maxLegLengthError: metrics.maxLegLengthError, armTravelMeters: Math.max(...elbows) - Math.min(...elbows) };
fs.writeFileSync(path.join(out, `animation-${version}.json`), JSON.stringify(stats, null, 2));
console.log(JSON.stringify(stats, null, 2));
