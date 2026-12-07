/**
 * Runtime capability detection.
 *
 * The UI must only offer conversions the current browser can actually perform.
 * These checks use feature/API probing, never the browser name.
 */

export interface RuntimeCapabilities {
  /** Browser can decode AVIF images (needed for AVIF inputs). */
  avifDecode: boolean;
  /** Browser exposes Web Audio decoding for MP3/FLAC/OGG/M4A/AAC inputs. */
  compressedAudioDecode: boolean;
  /** Browser can encode H.264 video (needed for MP4/MOV transcodes). */
  avcEncode: boolean;
  /** Browser can encode VP9 video (needed for WEBM transcodes). */
  vp9Encode: boolean;
  /** Browser can encode Opus audio (needed for WEBM output). */
  opusEncode: boolean;
  /** Browser can encode AAC audio (optional; MP4/MOV fall back to Opus). */
  aacEncode: boolean;
}

// Optimistic until detection finishes so first paint and jsdom unit tests are
// not left with an empty UI. Real browsers resolve this during startup, and
// file intake awaits the result before options are computed.
const OPTIMISTIC: RuntimeCapabilities = {
  avifDecode: true,
  compressedAudioDecode: true,
  avcEncode: true,
  vp9Encode: true,
  opusEncode: true,
  aacEncode: true,
};

let current: RuntimeCapabilities = { ...OPTIMISTIC };
let detection: Promise<RuntimeCapabilities> | null = null;

// 1x1 white AVIF, used only to probe decoder support.
const AVIF_PROBE_BASE64 =
  'AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUEAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAABcAAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgSAAAAAAABNjb2xybmNseAABAA0ABoAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAAB9tZGF0EgAKBzgABhAQ0GkyCh/wP///xAAAr3A=';

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) => {
      setTimeout(() => reject(new Error('Capability probe timed out')), ms);
    }),
  ]);
}

async function detectAvifDecode(): Promise<boolean> {
  if (typeof createImageBitmap === 'undefined') return false;
  try {
    const binary = atob(AVIF_PROBE_BASE64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const bitmap = await withTimeout(
      createImageBitmap(new Blob([bytes], { type: 'image/avif' })),
      4_000
    );
    bitmap.close?.();
    return true;
  } catch {
    return false;
  }
}

async function probeVideoEncode(codec: string): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false;
  try {
    const result = await withTimeout(
      VideoEncoder.isConfigSupported({
        codec,
        width: 320,
        height: 240,
        bitrate: 500_000,
        framerate: 15,
      }),
      4_000
    );
    return Boolean(result.supported);
  } catch {
    return false;
  }
}

async function probeAudioEncode(codec: string): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined') return false;
  try {
    const result = await withTimeout(
      AudioEncoder.isConfigSupported({
        codec,
        sampleRate: 48_000,
        numberOfChannels: 2,
        bitrate: 128_000,
      }),
      4_000
    );
    return Boolean(result.supported);
  } catch {
    return false;
  }
}

async function detect(): Promise<RuntimeCapabilities> {
  const [avifDecode, avcEncode, vp9Encode, opusEncode, aacEncode] =
    await Promise.all([
      detectAvifDecode(),
      probeVideoEncode('avc1.42001f'),
      probeVideoEncode('vp09.00.10.08'),
      probeAudioEncode('opus'),
      probeAudioEncode('mp4a.40.2'),
    ]);

  current = {
    avifDecode,
    compressedAudioDecode:
      typeof AudioContext !== 'undefined' &&
      typeof AudioContext.prototype.decodeAudioData === 'function',
    avcEncode,
    vp9Encode,
    opusEncode,
    aacEncode,
  };
  return current;
}

export function getRuntimeCapabilities(): RuntimeCapabilities {
  return current;
}

export function ensureRuntimeCapabilities(): Promise<RuntimeCapabilities> {
  if (!detection) detection = detect();
  return detection;
}

/** Test-only hook so unit tests can exercise capability gating deterministically. */
export function setRuntimeCapabilitiesForTests(
  overrides: Partial<RuntimeCapabilities>
): void {
  current = { ...OPTIMISTIC, ...overrides };
  detection = Promise.resolve(current);
}
