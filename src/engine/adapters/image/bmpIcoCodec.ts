import { createEngineError } from '../../errors';

/**
 * Encodes RGBA ImageData into a 32-bit uncompressed BGRA BMP buffer.
 */
export function encodeBmp(
  width: number,
  height: number,
  rgba: Uint8ClampedArray
): ArrayBuffer {
  const rowSize = width * 4;
  const pixelArraySize = rowSize * height;
  const headerSize = 54;
  const fileSize = headerSize + pixelArraySize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  // BITMAPFILEHEADER
  view.setUint8(0, 0x42); // 'B'
  view.setUint8(1, 0x4d); // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true);
  view.setUint32(10, headerSize, true);

  // BITMAPINFOHEADER
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, -height, true); // top-down
  view.setUint16(26, 1, true);
  view.setUint16(28, 32, true); // 32-bit BGRA
  view.setUint32(30, 0, true); // BI_RGB
  view.setUint32(34, pixelArraySize, true);
  view.setInt32(38, 2835, true);
  view.setInt32(42, 2835, true);
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);

  for (let i = 0; i < width * height; i += 1) {
    const src = i * 4;
    const dst = headerSize + src;
    out[dst] = rgba[src + 2]; // B
    out[dst + 1] = rgba[src + 1]; // G
    out[dst + 2] = rgba[src]; // R
    out[dst + 3] = rgba[src + 3]; // A
  }

  return buffer;
}

/**
 * Wraps a PNG buffer into a single-entry ICO container.
 */
export function encodePngAsIco(
  pngBuffer: ArrayBuffer,
  width: number,
  height: number
): ArrayBuffer {
  const headerSize = 6 + 16;
  const totalSize = headerSize + pngBuffer.byteLength;
  const buffer = new ArrayBuffer(totalSize);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  // ICONDIR
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type = 1 (icon)
  view.setUint16(4, 1, true); // count = 1

  // ICONDIRENTRY
  view.setUint8(6, width >= 256 ? 0 : width);
  view.setUint8(7, height >= 256 ? 0 : height);
  view.setUint8(8, 0);
  view.setUint8(9, 0);
  view.setUint16(10, 1, true); // color planes
  view.setUint16(12, 32, true); // bits per pixel
  view.setUint32(14, pngBuffer.byteLength, true);
  view.setUint32(18, headerSize, true);

  out.set(new Uint8Array(pngBuffer), headerSize);
  return buffer;
}

/**
 * Extracts the embedded PNG/BMP payload from a single-image ICO file.
 * Rejects multi-resolution ICOs instead of silently discarding resolutions.
 */
export function extractIcoImage(buffer: ArrayBuffer, itemId?: number): Blob {
  if (buffer.byteLength < 22) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid ICO file: header too small.',
      itemId
    );
  }
  const view = new DataView(buffer);
  const count = view.getUint16(4, true);
  if (count === 0) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid ICO file: contains 0 images.',
      itemId
    );
  }
  if (count > 1) {
    throw createEngineError(
      'UNSUPPORTED_CONVERSION',
      `Multi-resolution ICO (${count} images) is not supported without explicit resolution selection.`,
      itemId
    );
  }

  const size = view.getUint32(14, true);
  const offset = view.getUint32(18, true);
  if (offset + size > buffer.byteLength) {
    throw createEngineError(
      'VALIDATION_FAILED',
      'Invalid ICO file: image data out of bounds.',
      itemId
    );
  }

  return new Blob([buffer.slice(offset, offset + size)]);
}
