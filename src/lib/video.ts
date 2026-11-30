import WebMWriter from 'webm-writer';
export interface Recording {
  stop: () => void;
  cancel: () => void;
  result: Promise<Blob>;
}
export function recordCanvas(
  source: HTMLCanvasElement,
  durationMs: number,
  dark: boolean,
): Recording {
  const capture = document.createElement('canvas'),
    scale = Math.min(1, 1280 / source.width, 720 / source.height);
  capture.width = Math.max(2, Math.floor((source.width * scale) / 2) * 2);
  capture.height = Math.max(2, Math.floor((source.height * scale) / 2) * 2);
  const ctx = capture.getContext('2d')!;
  ctx.fillStyle = dark ? '#131418' : '#fbfbfe';
  ctx.fillRect(0, 0, capture.width, capture.height);
  if (!capture.toDataURL('image/webp', 0.8).startsWith('data:image/webp'))
    throw new Error('Браузер не поддерживает запись WebP-кадров. Используйте PNG или Chromium.');
  capture.className = 'record-preview';
  document.body.appendChild(capture);
  const writer = new WebMWriter({ quality: 0.85, frameRate: 30 });
  let done = false,
    previous = performance.now();
  let resolve: (blob: Blob) => void = () => {},
    reject: (error: Error) => void = () => {};
  const result = new Promise<Blob>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  const clean = () => {
    clearInterval(frames);
    clearTimeout(timer);
    capture.remove();
  };
  const cancel = () => {
    if (done) return;
    done = true;
    clean();
    reject(new Error('Запись отменена'));
  };
  const stop = () => {
    if (done) return;
    done = true;
    clean();
    void writer.complete().then(resolve).catch(reject);
  };
  const frames = setInterval(() => {
    try {
      const now = performance.now(),
        elapsed = Math.max(1, now - previous);
      previous = now;
      ctx.fillStyle = dark ? '#131418' : '#fbfbfe';
      ctx.fillRect(0, 0, capture.width, capture.height);
      ctx.drawImage(source, 0, 0, capture.width, capture.height);
      writer.addFrame(capture, elapsed);
    } catch (error) {
      done = true;
      clean();
      reject(error instanceof Error ? error : new Error('Не удалось записать кадр'));
    }
  }, 33);
  const timer = setTimeout(stop, durationMs);
  return { stop, cancel, result };
}
