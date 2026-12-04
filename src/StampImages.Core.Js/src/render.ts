import { applyEffects } from './effects.js';
import type { Stamp, StampCanvas, StampText, ThreeAreaCircularStamp } from './model.js';

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

interface Layout {
  width: number;
  height: number;
  canvasWidth: number;
  canvasHeight: number;
  angle: number;
  edgeWidth: number;
  inset: number;
  radius: number;
}

const defaultFont = '"MS UI Gothic", "Yu Gothic", Meiryo, sans-serif';
const defaultTextSize = 27;

export function getLayout(stamp: Stamp): Layout {
  const width = stamp.width ?? 244;
  const height = stamp.height ?? 244;
  const marginX = stamp.margin?.horizontal ?? 6;
  const marginY = stamp.margin?.vertical ?? 6;
  const edgeWidth = stamp.edgeWidth ?? 5;
  const rotation = stamp.rotation ?? 0;
  const inset = stamp.edge === 'double' ? stamp.doubleEdgeOffset ?? 10 : 0;
  const diameter = Math.min(width, height);

  if (!Number.isSafeInteger(width) || width <= 0 || !Number.isSafeInteger(height) || height <= 0) {
    throw new RangeError('Stamp width and height must be positive integers.');
  }
  if (![marginX, marginY, edgeWidth, inset].every(isNonnegative) || !Number.isFinite(rotation)) {
    throw new RangeError('Stamp margins, borders and rotation must be finite, with nonnegative margins and borders.');
  }
  if (inset >= diameter / 2) throw new RangeError('The double border must fit inside the stamp.');

  const radius = stamp.kind === 'rectangle' ? stamp.cornerRadius ?? 20 : 0;
  if (!isNonnegative(radius)) throw new RangeError('The corner radius must be finite and nonnegative.');

  const angle = -(rotation % 360) * Math.PI / 180;
  const cosine = Math.abs(Math.cos(angle));
  const sine = Math.abs(Math.sin(angle));
  const paddingX = Math.max(marginX, edgeWidth / 2);
  const paddingY = Math.max(marginY, edgeWidth / 2);
  let imageWidth = width + paddingX * 2;
  let imageHeight = height + paddingY * 2;

  if (stamp.kind === 'rectangle') {
    const paddedWidth = imageWidth;
    imageWidth = paddedWidth * cosine + imageHeight * sine;
    imageHeight = paddedWidth * sine + imageHeight * cosine;
  } else if (stamp.kind === 'circle' && width !== height) {
    imageWidth = Math.hypot(width * cosine, height * sine) + paddingX * 2;
    imageHeight = Math.hypot(width * sine, height * cosine) + paddingY * 2;
  }

  // Avoid an extra pixel from floating point error at right-angle rotations.
  const canvasWidth = Math.ceil(imageWidth - 1e-9);
  const canvasHeight = Math.ceil(imageHeight - 1e-9);
  if (!Number.isSafeInteger(canvasWidth) || !Number.isSafeInteger(canvasHeight)) {
    throw new RangeError('The rendered stamp dimensions are too large.');
  }

  return {
    width: stamp.kind === 'three-area-circle' ? diameter : width,
    height: stamp.kind === 'three-area-circle' ? diameter : height,
    canvasWidth,
    canvasHeight,
    angle,
    edgeWidth,
    inset,
    radius,
  };
}

export function drawStamp(context: Context, canvas: StampCanvas, stamp: Stamp, layout: Layout): void {
  const color = stamp.color ?? '#ef454a';
  const fontFamily = stamp.fontFamily ?? defaultFont;
  const innerWidth = layout.width - 2 * layout.inset;
  const innerHeight = layout.height - 2 * layout.inset;
  const innerRadius = Math.max(0, layout.radius - layout.inset);

  context.save();
  try {
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(layout.angle);
    context.fillStyle = color;
    context.strokeStyle = color;

    outline(context, stamp.kind, innerWidth, innerHeight, innerRadius);
    if (stamp.filled) context.fill();
    context.save();
    context.clip();
    if (stamp.filled) {
      // Cut type and divider lines out of the ink, retaining the transparent background.
      context.globalCompositeOperation = 'destination-out';
      context.fillStyle = '#000';
      context.strokeStyle = '#000';
    }
    try {
      if (stamp.kind === 'three-area-circle') {
        drawDateStamp(context, stamp, innerWidth / 2, fontFamily);
      } else if (stamp.orientation === 'vertical') {
        let textWidth = innerWidth - layout.edgeWidth * 2;
        let textHeight = innerHeight - layout.edgeWidth * 2;
        // Use an inscribed box to keep every line within the outline.
        if (stamp.kind === 'circle') {
          textWidth *= Math.SQRT1_2;
          textHeight *= Math.SQRT1_2;
        } else {
          const cornerInset = Math.min(innerRadius, innerWidth / 2, innerHeight / 2) * (1 - Math.SQRT1_2);
          textWidth -= cornerInset * 2;
          textHeight -= cornerInset * 2;
        }
        drawText(context, stamp.text, 0, fontFamily, textWidth, 'vertical', textHeight);
      } else {
        drawText(context, stamp.text, 0, fontFamily, innerWidth - layout.edgeWidth * 2);
      }
    } finally {
      context.restore();
    }

    if (layout.edgeWidth > 0) {
      context.lineWidth = layout.edgeWidth;
      outline(context, stamp.kind, innerWidth, innerHeight, innerRadius);
      context.stroke();
      if (layout.inset > 0) {
        outline(context, stamp.kind, layout.width, layout.height, layout.radius);
        context.stroke();
      }
    }
  } finally {
    context.restore();
  }

  applyEffects(context, canvas, stamp);
}

function outline(context: Context, kind: Stamp['kind'], width: number, height: number, radius: number): void {
  context.beginPath();
  if (kind === 'rectangle') {
    context.roundRect(-width / 2, -height / 2, width, height, Math.min(radius, width / 2, height / 2));
  } else {
    context.ellipse(0, 0, width / 2, height / 2, 0, 0, 2 * Math.PI);
  }
}

function drawDateStamp(context: Context, stamp: ThreeAreaCircularStamp, radius: number, fontFamily: string): void {
  const dividerWidth = stamp.dividerWidth ?? 5;
  const offset = stamp.topBottomTextOffset ?? 10;
  if (!isNonnegative(dividerWidth) || !isNonnegative(offset)) {
    throw new RangeError('The divider width and text offset must be finite and nonnegative.');
  }

  const dividerY = radius * Math.sin(Math.PI / 12);
  if (dividerWidth > 0) {
    context.lineWidth = dividerWidth;
    context.beginPath();
    context.moveTo(-radius, -dividerY);
    context.lineTo(radius, -dividerY);
    context.moveTo(-radius, dividerY);
    context.lineTo(radius, dividerY);
    context.stroke();
  }

  const topY = -dividerY - offset - textSize(stamp.topText) / 2;
  const bottomY = dividerY + offset + textSize(stamp.bottomText) / 2;
  const availableWidth = (y: number) => 2 * Math.sqrt(Math.max(0, radius ** 2 - y ** 2)) - 8;
  drawText(context, stamp.topText, topY, fontFamily, availableWidth(topY));
  drawText(context, stamp.middleText, 0, fontFamily, availableWidth(dividerY));
  drawText(context, stamp.bottomText, bottomY, fontFamily, availableWidth(bottomY));
}

function drawText(context: Context, text: string | StampText | undefined, centerY: number,
  fontFamily: string, maxWidth: number, orientation: 'horizontal' | 'vertical' = 'horizontal',
  maxHeight = Infinity): void {
  const value = typeof text === 'string' ? text : text?.value;
  if (!value || maxWidth <= 0 || maxHeight <= 0) return;

  const size = textSize(text);
  if (!Number.isFinite(size) || size <= 0) throw new RangeError('The text size must be finite and positive.');
  const family = typeof text === 'object' ? text.fontFamily ?? fontFamily : fontFamily;
  const lines = orientation === 'vertical' ? verticalLines(value) : value.split(/\r\n|\r|\n/);
  const lineSpacing = 1.15;
  const fittedSize = Math.min(size, maxHeight / (lines.length * lineSpacing));
  const lineHeight = fittedSize * lineSpacing;

  context.font = `${fittedSize}px ${family}`;
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  for (const [index, line] of lines.entries()) {
    const metrics = context.measureText(line);
    const lineY = centerY + (index - (lines.length - 1) / 2) * lineHeight;
    const baseline = lineY + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    context.fillText(line, 0, baseline, maxWidth);
  }
}

function verticalLines(value: string): string[] {
  const text = value.replace(/\r\n|\r|\n/g, '');
  if (typeof Intl.Segmenter === 'undefined') return Array.from(text);
  return Array.from(new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(text), (item) => item.segment);
}

function textSize(text: string | StampText | undefined): number {
  return typeof text === 'object' ? text.size ?? defaultTextSize : defaultTextSize;
}

function isNonnegative(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}
