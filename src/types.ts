export type Mode = '2d' | '3d';
export type Vec2 = [number, number];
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
}
export interface Project {
  version: 1;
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
}
export interface PlotData {
  id: string;
  segments: Vec2[][];
  fill?: Vec2[][];
  points?: Vec2[];
  error?: string;
}
export interface MeshData {
  id: string;
  positions: number[];
  error?: string;
}
