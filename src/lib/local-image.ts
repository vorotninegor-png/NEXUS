export function imageDimensions(bytes: Uint8Array) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    ascii = (start: number, n: number) => String.fromCharCode(...bytes.slice(start, start + n));
  let width = 0,
    height = 0;
  if (bytes.length >= 24 && d.getUint32(0) === 0x89504e47 && ascii(12, 4) === 'IHDR') {
    width = d.getUint32(16);
    height = d.getUint32(20);
  } else if (bytes[0] === 255 && bytes[1] === 216) {
    let i = 2;
    while (i + 8 < bytes.length) {
      if (bytes[i] !== 255) {
        i++;
        continue;
      }
      const marker = bytes[i + 1];
      if (marker === 217 || marker === 218) break;
      if (marker === 0 || marker === 255) {
        i++;
        continue;
      }
      const length = d.getUint16(i + 2);
      if (length < 2) break;
      if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) {
        height = d.getUint16(i + 5);
        width = d.getUint16(i + 7);
        break;
      }
      i += 2 + length;
    }
  } else if (bytes.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
    if (ascii(12, 4) === 'VP8X') {
      width = 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16);
      height = 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16);
    } else if (
      ascii(12, 4) === 'VP8 ' &&
      bytes[23] === 157 &&
      bytes[24] === 1 &&
      bytes[25] === 42
    ) {
      width = d.getUint16(26, true) & 16383;
      height = d.getUint16(28, true) & 16383;
    } else if (ascii(12, 4) === 'VP8L' && bytes[20] === 47) {
      width = 1 + bytes[21] + ((bytes[22] & 63) << 8);
      height = 1 + ((bytes[22] >> 6) | (bytes[23] << 2) | ((bytes[24] & 15) << 10));
    }
  }
  if (!width || !height)
    throw new Error('Не удалось прочитать PNG, JPEG или WebP. Проверьте формат файла.');
  if (width > 16000 || height > 16000 || width * height > 25_000_000)
    throw new Error('Изображение слишком большое: до 25 мегапикселей и 16000 px по стороне.');
  return { width, height };
}
export async function decodeLocalImage(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw new Error('Поддерживаются PNG, JPEG и WebP.');
  if (file.size > 12_000_000) throw new Error('Максимальный размер изображения — 12 МБ');
  const size = imageDimensions(new Uint8Array(await file.arrayBuffer())),
    scale = Math.min(1, 512 / Math.max(size.width, size.height));
  const bitmap = await createImageBitmap(file, {
    resizeWidth: Math.max(1, Math.round(size.width * scale)),
    resizeHeight: Math.max(1, Math.round(size.height * scale)),
    resizeQuality: 'high',
  });
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  return {
    pixels: image.data,
    width: canvas.width,
    height: canvas.height,
    preview: canvas.toDataURL('image/png'),
  };
}
