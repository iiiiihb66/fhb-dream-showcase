import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const videoDir = path.join(root, 'public/assets/cinema/videos');
const seqRoot = path.join(root, 'public/assets/cinema/seq');
const cfgPath = path.join(root, 'src/data/sequenceConfig.js');

const SEGMENT_MAP = [
  { key: '0-1', file: 't01-02.mp4' },
  { key: '1-2', file: 't02-03.mp4' },
  { key: '2-3', file: 't03-04.mp4' },
  { key: '3-4', file: 't04-05.mp4' },
  { key: '4-5', file: 't05-06.mp4' },
  { key: '5-6', file: 't06-07.mp4' },
  { key: '6-7', file: 't07-08.mp4' },
];

fs.mkdirSync(videoDir, { recursive: true });
fs.rmSync(seqRoot, { recursive: true, force: true });
fs.mkdirSync(seqRoot, { recursive: true });

const segments = {};
let totalFrames = 0;

for (const seg of SEGMENT_MAP) {
  const mp4Path = path.join(videoDir, seg.file);
  if (!fs.existsSync(mp4Path) || fs.statSync(mp4Path).size < 1024) {
    console.log(`[extract-frames] Skipping missing/empty clip ${seg.file}`);
    continue;
  }

  const outDir = path.join(seqRoot, seg.key);
  fs.mkdirSync(outDir, { recursive: true });

  console.log(`[extract-frames] Extracting ${seg.file} -> seq/${seg.key}/ ...`);
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i', mp4Path,
      '-vf', 'fps=20,scale=1280:720:flags=lanczos',
      '-c:v', 'libwebp',
      '-quality', '84',
      '-compression_level', '4',
      path.join(outDir, 'f_%04d.webp'),
    ],
    { stdio: 'inherit' }
  );

  const frames = fs
    .readdirSync(outDir)
    .filter((f) => /^f_\d{4}\.webp$/.test(f))
    .sort();

  if (frames.length > 1) {
    segments[seg.key] = {
      path: `./assets/cinema/seq/${seg.key}/`,
      count: frames.length,
    };
    totalFrames += frames.length;
  }
}

const segCount = Object.keys(segments).length;
const out = `export const SEQUENCE_CONFIG = {\n  enabled: ${segCount > 0},\n  ext: 'webp',\n  segments: ${JSON.stringify(segments, null, 2).replace(/\n/g, '\n  ')},\n};\n`;
fs.writeFileSync(cfgPath, out, 'utf8');

console.log(`[extract-frames] Done: ${segCount}/7 video segments active (${totalFrames} total WebP frames).`);
