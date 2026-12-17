import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const out = path.dirname(fileURLToPath(import.meta.url));
const source = '/Users/marklyndoncarriaga/.codex/generated_images/01a244bd-714c-7ee2-b8ef-8924f0440335';
const localAtlas = path.join(out, 'walk-cycle-atlas.png');
const localPlate = path.join(out, 'mountain-background.png');
const atlas = fs.existsSync(localAtlas) ? localAtlas : path.join(source, 'exec-27da2583-4c6e-46b6-8992-bc8cb2a9c9cb.png');
const plate = fs.existsSync(localPlate) ? localPlate : path.join(source, 'exec-ca6177f0-4f64-40c6-bcfc-1ede96d4cada.png');
fs.mkdirSync(path.join(out, 'frames'), { recursive: true });
fs.mkdirSync(path.join(out, 'sprites'), { recursive: true });
function magick(args, binary = false) {
  const p = spawnSync('/opt/homebrew/bin/magick', args, { maxBuffer: 64 * 1024 * 1024 });
  if (p.status !== 0) throw new Error(p.stderr.toString());
  return binary ? p.stdout : p.stdout.toString().trim();
}
if (atlas !== localAtlas) fs.copyFileSync(atlas, localAtlas);
if (plate !== localPlate) fs.copyFileSync(plate, localPlate);

// Align the cap in every cell, so the torso stays stable throughout the cycle.
const cellW = 362, cellH = 543;
const anchors = [];
for (let i = 0; i < 8; i++) {
  const sprite = path.join(out, 'sprites', `${i}.png`);
  magick([atlas, '-crop', `${cellW}x${cellH}+${i % 4 * cellW}+${Math.floor(i / 4) * cellH}`, '+repage', sprite]);
  const pixels = magick([sprite, '-depth', '8', 'rgba:-'], true);
  let sx = 0, sy = 0, count = 0;
  for (let y = 0; y < 115; y++) for (let x = 0; x < cellW; x++) {
    const p = (y * cellW + x) * 4;
    if (pixels[p + 3] > 200 && pixels[p] > 180 && pixels[p + 1] > 45 && pixels[p + 1] < 155 && pixels[p + 2] < 110) {
      sx += x; sy += y; count++;
    }
  }
  if (!count) throw new Error(`No cap anchor in sprite ${i}`);
  anchors.push({ x: sx / count, y: sy / count });
}

const background = path.join(out, 'background-960.png');
magick([plate, '-resize', '960x720!', background]);
const ratio = 960 / 1448;
const frames = [];
const count = 80;
const smooth = t => t * t * (3 - 2 * t);
for (let f = 0; f < count; f++) {
  const progress = f / (count - 1);
  const i = f % 8;
  const opacity = smooth(Math.min(1, f / 5, (count - 1 - f) / 5));
  // Follow the center of the first ascending section of the trail.
  const groundX = (620 + 475 * progress) * ratio;
  const groundY = (950 - 310 * progress) * ratio;
  const h = (520 - 215 * progress) * ratio;
  const scale = h / 470;
  const capX = groundX + 40 * scale;
  const capY = groundY - (485 - anchors[0].y) * scale;
  const left = Math.round(capX - anchors[i].x * scale);
  const top = Math.round(capY - anchors[i].y * scale);
  const frame = path.join(out, 'frames', `frame-${String(f).padStart(3, '0')}.png`);
  const w = Math.round(cellW * scale), sh = Math.round(cellH * scale);
  const shadowOpacity = (0.18 * opacity).toFixed(4);
  magick([
    background,
    '-fill', `rgba(33,45,35,${shadowOpacity})`,
    '-draw', `translate ${groundX},${groundY - 5 * scale} rotate -22 ellipse 0,0 ${64 * scale},${10 * scale} 0,360`,
    '(', path.join(out, 'sprites', `${i}.png`), '-resize', `${w}x${sh}!`, '-channel', 'A', '-evaluate', 'multiply', String(opacity), '+channel', ')',
    '-geometry', `${left >= 0 ? '+' : ''}${left}${top >= 0 ? '+' : ''}${top}`, '-compose', 'Over', '-composite', frame,
  ]);
  frames.push(frame);
  if (f % 16 === 0) console.log(`Rendered ${f + 1}/${count}`);
}

const palette = path.join(out, 'palette.png');
magick([background, ...[8, 24, 40, 56, 72].map(n => frames[n]), '-append', '-resize', '25%', '+dither', '-colors', '256', '-unique-colors', palette]);
const gif = path.join(out, 'hiker-walking-uphill.gif');
magick(['-delay', '10', ...frames, '-loop', '0', '+dither', '-remap', palette, '-layers', 'Optimize', gif]);
magick(['montage', ...[8, 9, 10, 11, 12, 13, 14, 15].map(n => frames[n]), '-thumbnail', '360x270', '-tile', '4x2', '-geometry', '+4+4', path.join(out, 'walk-cycle-contact-sheet.jpg')]);
magick(['montage', ...[8, 24, 40, 56, 72].map(n => frames[n]), '-thumbnail', '288x216', '-tile', '5x1', '-geometry', '+4+4', path.join(out, 'trail-progress-contact-sheet.jpg')]);
console.log(JSON.stringify({ gif, frames: count, durationSeconds: count / 10, dimensions: [960, 720], bytes: fs.statSync(gif).size, anchors }, null, 2));
