import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const videoDir = path.join(root, 'public/assets/cinema/videos');
const seqDir = path.join(root, 'public/assets/cinema/seq');
const cfgPath = path.join(root, 'src/data/sequenceConfig.js');

const expected = ['t01-02.mp4', 't02-03.mp4', 't03-04.mp4', 't04-05.mp4'];
const missing = expected.filter((f) => !fs.existsSync(path.join(videoDir, f)));

if (missing.length > 0) {
  console.error('[extract-frames] Missing transition clips in public/assets/cinema/videos/:', missing);
  process.exit(1);
}

fs.rmSync(seqDir, { recursive: true, force: true });
fs.mkdirSync(seqDir, { recursive: true });

const concatList = path.join(seqDir, '_concat.txt');
fs.writeFileSync(
  concatList,
  expected.map((f) => `file '${path.join(videoDir, f).replace(/'/g, "'\\''")}'`).join('\n'),
  'utf8'
);

execFileSync(
  'ffmpeg',
  [
    '-y',
    '-f', 'concat',
    '-safe', '0',
    '-i', concatList,
    '-vf', 'fps=18,scale=1280:720:flags=lanczos',
    '-c:v', 'libwebp',
    '-quality', '82',
    '-compression_level', '4',
    path.join(seqDir, 'f_%04d.webp'),
  ],
  { stdio: 'inherit' }
);

fs.unlinkSync(concatList);

const frames = fs
  .readdirSync(seqDir)
  .filter((f) => /^f_\d{4}\.webp$/.test(f))
  .sort();

fs.writeFileSync(
  cfgPath,
  `export const SEQUENCE_CONFIG = {\n  enabled: ${frames.length > 1},\n  frameCount: ${frames.length},\n  basePath: './assets/cinema/seq/',\n  ext: 'webp',\n};\n`,
  'utf8'
);

console.log(`[extract-frames] Extracted ${frames.length} WebP frames into public/assets/cinema/seq/ and updated src/data/sequenceConfig.js`);
