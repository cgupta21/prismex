import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  encodeBmp,
  encodePngAsIco,
  extractIcoImage,
} from '../engine/adapters/image/bmpIcoCodec';
import {
  CanvasImageAdapter,
  MAX_IMAGE_DIMENSION,
  isAnimatedGif,
  isAnimatedWebp,
  sanitizeSvgText,
} from '../engine/adapters/image/canvasImageAdapter';
import type { ConversionRequest } from '../types/conversion';

describe('CanvasImageAdapter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('supports PNG, JPG, WEBP, BMP, GIF, SVG to PNG, JPG, WEBP', () => {
    const adapter = new CanvasImageAdapter();
    expect(adapter.supportsPair('PNG', 'WEBP')).toBe(true);
    expect(adapter.supportsPair('SVG', 'PNG')).toBe(true);
    expect(adapter.supportsPair('PNG', 'PNG')).toBe(false);
    expect(adapter.supportsPair('PNG', 'AVIF')).toBe(false);
  });

  it('sanitizes scripts, event handlers, and external links from SVG', () => {
    const dirty =
      '<svg onload="alert(1)"><script>evil()</script><image href="https://evil.com/a.png"/></svg>';
    const clean = sanitizeSvgText(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onload=');
    expect(clean).not.toContain('https://evil.com');
  });

  it('blocks protocol-relative external references and CSS url() in SVG', () => {
    const dirty =
      '<!DOCTYPE svg [<!ENTITY x "y">]>' +
      '<svg xmlns="http://www.w3.org/2000/svg">' +
      '<image href="//evil.example/a.png"/>' +
      '<use xlink:href="https://evil.example/s"/>' +
      '<rect style="fill:url(https://evil.example/x)" onload="alert(1)"/>' +
      '<rect fill="url(#localGradient)"/>' +
      '</svg>';
    const clean = sanitizeSvgText(dirty);
    expect(clean).not.toContain('evil.example');
    expect(clean).not.toContain('onload=');
    expect(clean).not.toContain('<!DOCTYPE');
    expect(clean).not.toContain('<!ENTITY');
    expect(clean).toContain('url(#localGradient)');
  });

  it('rejects oversized decoded images and closes ImageBitmap', async () => {
    const closeSpy = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({
        width: MAX_IMAGE_DIMENSION + 1,
        height: 100,
        close: closeSpy,
      }))
    );

    const adapter = new CanvasImageAdapter();
    const request: ConversionRequest = {
      itemId: 1,
      sourceFormat: 'PNG',
      outputFormat: 'WEBP',
      fileName: 'huge.webp',
      buffer: new Uint8Array([1, 2, 3]).buffer,
      settings: { quality: 90, preserveMetadata: false },
      adapterId: adapter.id,
    };

    await expect(
      adapter.convert(request, vi.fn(), new AbortController().signal)
    ).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });

    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it('aborts cleanly when signal is already aborted', async () => {
    const adapter = new CanvasImageAdapter();
    const controller = new AbortController();
    controller.abort();

    const request: ConversionRequest = {
      itemId: 2,
      sourceFormat: 'PNG',
      outputFormat: 'JPG',
      fileName: 'out.jpg',
      buffer: new Uint8Array([1, 2, 3]).buffer,
      settings: { quality: 85, preserveMetadata: false },
      adapterId: adapter.id,
    };

    await expect(
      adapter.convert(request, vi.fn(), controller.signal)
    ).rejects.toMatchObject({ code: 'CANCELLED' });
  });

  it('detects animated GIF and animated WebP inputs', () => {
    const animatedGif = new Uint8Array([
      0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x21, 0xf9, 0x04, 0x00, 0x21, 0xf9,
      0x04, 0x00,
    ]);
    expect(isAnimatedGif(animatedGif.buffer)).toBe(true);

    const animatedWebp = new TextEncoder().encode('RIFF....WEBPVP8X....ANIM');
    expect(isAnimatedWebp(animatedWebp.buffer)).toBe(true);
  });

  it('rejects animated GIFs during conversion', async () => {
    const adapter = new CanvasImageAdapter();
    const animatedGif = new Uint8Array([
      0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x21, 0xf9, 0x04, 0x00, 0x21, 0xf9,
      0x04, 0x00,
    ]);
    const request: ConversionRequest = {
      itemId: 3,
      sourceFormat: 'GIF',
      outputFormat: 'PNG',
      fileName: 'anim.png',
      buffer: animatedGif.buffer,
      settings: { quality: 90, preserveMetadata: false },
      adapterId: adapter.id,
    };

    await expect(
      adapter.convert(request, vi.fn(), new AbortController().signal)
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_CONVERSION' });
  });

  it('encodes 32-bit BMP with BM signature, BGRA channel ordering, and alpha', () => {
    // 1x1 pixel: R=10, G=20, B=30, A=128
    const rgba = new Uint8ClampedArray([10, 20, 30, 128]);
    const bmp = encodeBmp(1, 1, rgba);
    const view = new DataView(bmp);
    const bytes = new Uint8Array(bmp);
    expect(bytes[0]).toBe(0x42);
    expect(bytes[1]).toBe(0x4d);
    expect(view.getInt32(18, true)).toBe(1);
    expect(view.getInt32(22, true)).toBe(-1);
    expect(bytes[54]).toBe(30); // B
    expect(bytes[55]).toBe(20); // G
    expect(bytes[56]).toBe(10); // R
    expect(bytes[57]).toBe(128); // A
    expect(bmp.byteLength).toBe(58);
  });

  it('encodes PNG as ICO with valid offset, 256px encoding, and rejects multi-resolution ICOs', () => {
    const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer;
    const ico256 = encodePngAsIco(fakePng, 256, 256);
    const view256 = new DataView(ico256);
    expect(view256.getUint8(6)).toBe(0); // 256 encoded as 0 per ICO spec
    expect(view256.getUint8(7)).toBe(0);
    expect(view256.getUint32(18, true)).toBe(22); // header(6) + entry(16)

    const extracted = extractIcoImage(ico256);
    expect(extracted.size).toBe(4);

    // Multi-resolution ICO (count = 2)
    view256.setUint16(4, 2, true);
    expect(() => extractIcoImage(ico256)).toThrow();
  });
});
