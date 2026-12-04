import type { Stamp, StampCanvas } from './model.js';

export function applyEffects(context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  { width, height }: StampCanvas, { effects, seed }: Stamp): void {
  const grunge = effects?.includes('grunge');
  const noise = effects?.includes('noise');
  if (!grunge && !noise) return;

  const image = context.getImageData(0, 0, width, height);
  const pixels = image.data;
  const pattern = seed ?? Math.floor(Math.random() * 0x100000000);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = (y * width + x) * 4 + 3;
      if (pixels[alpha] === 0) continue;

      let opacity = 1;
      if (grunge) {
        const texture = smoothNoise(x / 5, y / 5, pattern) * 0.65
          + smoothNoise(x / 17, y / 17, pattern + 1) * 0.35;
        opacity = Math.max(0.12, Math.min(1, (texture - 0.18) * 2.4));
      }
      if (noise && randomAt(x, y, pattern + 2) < 0.2) {
        opacity *= randomAt(x, y, pattern + 3) * 0.25;
      }
      pixels[alpha] *= opacity;
    }
  }
  context.putImageData(image, 0, 0);
}

function smoothNoise(x: number, y: number, seed: number): number {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const dx = x - left;
  const dy = y - top;
  const upper = randomAt(left, top, seed) * (1 - dx) + randomAt(left + 1, top, seed) * dx;
  const lower = randomAt(left, top + 1, seed) * (1 - dx) + randomAt(left + 1, top + 1, seed) * dx;
  return upper * (1 - dy) + lower * dy;
}

function randomAt(x: number, y: number, seed: number): number {
  let value = Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x5f356495) ^ Math.imul(seed, 0x2c1b3c6d);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 0x100000000;
}
