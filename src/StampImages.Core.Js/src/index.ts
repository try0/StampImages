import { drawStamp, getLayout } from './render.js';
import type { Stamp, StampCanvas } from './model.js';

export type {
  CircularStamp,
  RectangleStamp,
  Stamp,
  StampCanvas,
  StampEffect,
  StampText,
  ThreeAreaCircularStamp,
} from './model.js';

/** Renders a stamp to a new canvas or replaces the contents of a supplied canvas. */
export function renderStamp<T extends StampCanvas>(stamp: Stamp, canvas: T): T;
export function renderStamp(stamp: Stamp): StampCanvas;
export function renderStamp(stamp: Stamp, canvas?: StampCanvas): StampCanvas {
  const layout = getLayout(stamp);
  const target = canvas ?? createCanvas();
  target.width = layout.canvasWidth;
  target.height = layout.canvasHeight;
  const context = target.getContext('2d');
  if (!context || !('fillText' in context)) throw new Error('Could not create a 2D Canvas context.');

  drawStamp(context, target, stamp, layout);
  return target;
}

/** Encodes a stamp as a transparent PNG, for download or upload. */
export async function createStampPng(stamp: Stamp): Promise<Blob> {
  const canvas = renderStamp(stamp);
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/png' });

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode the stamp as a PNG.'));
    }, 'image/png');
  });
}

/** Returns the PNG as raw Base64, for APIs such as Excel's shapes.addImage(). */
export async function createStampPngBase64(stamp: Stamp): Promise<string> {
  const blob = await createStampPng(stamp);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

function createCanvas(): StampCanvas {
  if (typeof document !== 'undefined') return document.createElement('canvas');
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(1, 1);
  throw new Error('Stamp rendering needs Canvas 2D in a browser or OffscreenCanvas in a web worker.');
}
