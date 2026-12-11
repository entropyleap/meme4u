export type FontId = 'anton' | 'noto-black' | 'zcool';
export type TextAlign = 'left' | 'center' | 'right';

export interface LayerBase {
  id: string;
  /** Center X in document pixels. */
  x: number;
  /** Center Y in document pixels. */
  y: number;
  /** Clockwise rotation in degrees. */
  rotation: number;
  hidden: boolean;
  locked: boolean;
}

export interface TextLayer extends LayerBase {
  type: 'text';
  text: string;
  font: FontId;
  fontSize: number;
  /** Wrap width in document pixels. */
  width: number;
  lineHeight: number;
  align: TextAlign;
  uppercase: boolean;
  fill: string;
  stroke: string;
  /** Visible outline thickness in document pixels; 0 disables the outline. */
  strokeWidth: number;
}

export interface ImageLayer extends LayerBase {
  type: 'image';
  assetId: string;
  width: number;
  height: number;
  label?: string;
}

export type Layer = TextLayer | ImageLayer;

export type Background =
  | { kind: 'image'; assetId: string; width: number; height: number }
  | { kind: 'blank'; color: string; width: number; height: number };

export interface Padding {
  top: number;
  bottom: number;
  color: string;
}

export interface MemeDoc {
  background: Background;
  padding: Padding;
  /** Bottom-most first. */
  layers: Layer[];
}

export interface Size {
  width: number;
  height: number;
}
