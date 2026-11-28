/**
 * Composite one or more sprite atlases over a flat backdrop into a single PNG for visual review.
 *   node scripts/assets/review.mjs <out.png> <atlas.webp> [<atlas.webp> ...] [--height 520]
 * Requires ffmpeg on PATH (development tool only; the game never needs it).
 */
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const heightIndex = args.indexOf('--height');
const maxHeight = heightIndex >= 0 ? Number(args.splice(heightIndex, 2)[1]) : 520;
const [out, ...inputs] = args;
if (!out || inputs.length === 0) {
  console.error('usage: node scripts/assets/review.mjs out.png a.webp [b.webp...]');
  process.exit(1);
}
const filters = inputs.map(
  (_, i) => `[${i}]format=rgba,pad=2048:ih:0:0:color=0x00000000,crop=2048:min(ih\\,${maxHeight}):0:0,split[a${i}][b${i}];[a${i}]drawbox=c=0x6b8a5a:t=fill[bg${i}];[bg${i}][b${i}]overlay[o${i}]`,
);
const stack = inputs.length > 1 ? `;${inputs.map((_, i) => `[o${i}]`).join('')}vstack=inputs=${inputs.length},scale=1024:-1[out]` : ';[o0]scale=1024:-1[out]';
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs.flatMap((p) => ['-i', p]), '-filter_complex', filters.join(';') + stack, '-map', '[out]', out], {
  stdio: 'inherit',
});
console.log('wrote', out);
