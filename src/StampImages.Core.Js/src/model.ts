export interface StampText {
  value: string;
  size?: number;
  /** CSS font-family value, including fallback families if needed. */
  fontFamily?: string;
}

export type StampEffect = 'noise' | 'grunge';

interface StampOptions {
  /** Stamp body dimensions, in pixels before margins and rotation. */
  width?: number;
  height?: number;
  margin?: { horizontal?: number; vertical?: number };
  color?: string;
  filled?: boolean;
  edge?: 'single' | 'double';
  edgeWidth?: number;
  doubleEdgeOffset?: number;
  /** Counterclockwise degrees, as in the .NET library. */
  rotation?: number;
  fontFamily?: string;
  effects?: readonly StampEffect[];
  /** Set to render the same effect pattern on successive calls. */
  seed?: number;
}

interface SingleTextStamp extends StampOptions {
  text?: string | StampText;
  orientation?: 'horizontal' | 'vertical';
}

export interface CircularStamp extends SingleTextStamp {
  kind: 'circle';
}

export interface RectangleStamp extends SingleTextStamp {
  kind: 'rectangle';
  cornerRadius?: number;
}

export interface ThreeAreaCircularStamp extends StampOptions {
  kind: 'three-area-circle';
  topText?: string | StampText;
  middleText?: string | StampText;
  bottomText?: string | StampText;
  dividerWidth?: number;
  topBottomTextOffset?: number;
}

export type Stamp = CircularStamp | RectangleStamp | ThreeAreaCircularStamp;
export type StampCanvas = HTMLCanvasElement | OffscreenCanvas;
