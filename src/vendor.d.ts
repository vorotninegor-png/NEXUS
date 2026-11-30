/// <reference types="vite/client" />
declare module 'webm-writer' {
  export default class WebMWriter {
    constructor(options: { quality: number; frameRate: number });
    addFrame(canvas: HTMLCanvasElement, duration?: number): void;
    complete(): Promise<Blob>;
  }
}
declare module 'nerdamer/all' {
  interface Expression {
    toString: () => string;
    toTeX: () => string;
    evaluate: () => Expression;
  }
  interface Nerdamer {
    (expression: string, subs?: Record<string, string | number>): Expression;
  }
  const nerdamer: Nerdamer;
  export default nerdamer;
}
