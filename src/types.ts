export type Mode = '2d' | '3d';
export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
export type TransitionMode = 'smart' | 'morph' | 'collapse' | 'split' | 'trace' | 'crossfade';
export interface MotionSettings {
  enabled: boolean;
  appearanceSpeed: number;
  transformSpeed: number;
  parameterSpeed: number;
  easeIn: number;
  easeOut: number;
  transition: TransitionMode;
  preset: 'fast' | 'standard' | 'smooth' | 'cinematic' | 'custom';
  order: 'simultaneous' | 'layers' | 'added' | 'center' | 'edges' | 'left' | 'top' | 'custom';
}
export interface SpatialTransform {
  operation: 'place' | 'extrude' | 'revolve' | 'surface';
  sourceId?: string;
  sourceExpression?: string;
  plane: 'xy' | 'xz' | 'yz' | 'custom';
  origin: Vec3;
  normal: Vec3;
  depth: number;
  axis: 'x' | 'y' | 'z';
  angle: number;
  rule?: string;
  solid?: boolean;
}
export interface ObjectTransform {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}
export interface MathObject {
  id: string;
  name: string;
  expression: string;
  color: string;
  visible: boolean;
  opacity: number;
  width: number;
  folder?: string;
  kind?: 'ink' | 'label';
  strokes?: Vec2[][];
  position?: Vec2;
  animation?: Partial<MotionSettings>;
  spatial?: SpatialTransform;
  domain?: string;
  fill?: boolean;
  gradient?: string;
  transform?: ObjectTransform;
  layer?: number;
  dimension?: '2d' | '3d';
  display2d?: 'projection' | 'section' | 'hidden';
  artOrder?: number;
}
export interface Parameter {
  name: string;
  value: number;
  min: number;
  max: number;
  step: number;
  animate: boolean;
  speed?: number;
  animationMode?: 'bounce' | 'loop' | 'once';
}
export interface Viewport {
  x: number;
  y: number;
  scale: number;
  ratio: number;
}
export interface Settings {
  theme: 'dark' | 'light';
  language: 'ru' | 'en';
  grid: boolean;
  labels: boolean;
  glow: boolean;
  snap: boolean;
  animations: boolean;
  quality: 'auto' | 'low' | 'high';
  radians: boolean;
  motion?: MotionSettings;
}
export interface Project {
  version: 1 | 2;
  id: string;
  name: string;
  mode: Mode;
  objects: MathObject[];
  scenes?: Partial<Record<Mode, MathObject[]>>;
  sceneParameters?: Partial<Record<Mode, Parameter[]>>;
  parameters: Parameter[];
  viewport: Viewport;
  settings: Settings;
  updatedAt: number;
  workspace?: 'graph' | 'art';
  camera?: {
    position: Vec3;
    target: Vec3;
    projection: 'perspective' | 'orthographic';
    zoom: number;
  };
}
export interface PlotData {
  id: string;
  segments: Vec2[][];
  fill?: Vec2[][];
  points?: Vec2[];
  error?: string;
  notice?: string;
  closed?: boolean;
  structure?:
    | 'line'
    | 'parabola'
    | 'periodic'
    | 'closed'
    | 'branches'
    | 'curve'
    | 'point'
    | 'field'
    | 'fractal'
    | 'definition';
  anchor?: Vec2;
  expression?: string;
  raster?: { width: number; height: number; pixels: Uint8ClampedArray };
  pending?: boolean;
  visualOpacity?: number;
  style?: MathObject;
}
export interface MeshData {
  id: string;
  positions: number[];
  error?: string;
  lines?: number[][];
  points?: number[];
  notice?: string;
}
