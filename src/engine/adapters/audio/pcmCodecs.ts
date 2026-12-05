export const MAX_AUDIO_DURATION_SEC = 600; // 10 minutes
export const MAX_DECODED_PCM_BYTES = 128 * 1024 * 1024; // 128 MB

export function decodeWavPcm(buffer: ArrayBuffer): {
  channels: Float32Array[];
  sampleRate: number;
} {
  const view = new DataView(buffer);
  if (buffer.byteLength < 44) {
    throw new Error('Invalid WAV file: header too small.');
  }
  const numChannels = view.getUint16(22, true);
  const sampleRate = view.getUint32(24, true);
  const bitsPerSample = view.getUint16(34, true);
  if (numChannels < 1 || numChannels > 2 || bitsPerSample !== 16) {
    throw new Error('Only 16-bit mono/stereo PCM WAV is supported.');
  }

  let offset = 12;
  let dataOffset = -1;
  let dataSize = 0;
  while (offset + 8 <= buffer.byteLength) {
    const id = String.fromCharCode(
      view.getUint8(offset),
      view.getUint8(offset + 1),
      view.getUint8(offset + 2),
      view.getUint8(offset + 3)
    );
    const size = view.getUint32(offset + 4, true);
    if (id === 'data') {
      dataOffset = offset + 8;
      dataSize = Math.min(size, buffer.byteLength - dataOffset);
      break;
    }
    offset += 8 + size;
  }

  if (dataOffset < 0) {
    throw new Error('Invalid WAV file: missing data chunk.');
  }

  const numFrames = Math.floor(dataSize / (numChannels * 2));
  const channels = Array.from(
    { length: numChannels },
    () => new Float32Array(numFrames)
  );
  let pos = dataOffset;
  for (let i = 0; i < numFrames; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      channels[ch][i] = view.getInt16(pos, true) / 32768;
      pos += 2;
    }
  }

  return { channels, sampleRate };
}

function clampSample(sample: number): number {
  if (!Number.isFinite(sample)) return 0;
  return Math.max(-1, Math.min(1, sample));
}

/**
 * Encodes multi-channel Float32Array PCM samples into 16-bit little-endian WAV.
 */
export function encodeWav(
  channels: Float32Array[],
  sampleRate: number
): ArrayBuffer {
  const numChannels = channels.length;
  const numFrames = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const dataSize = numFrames * numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true); // 16-bit
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const s = clampSample(channels[ch][i]);
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return buffer;
}

/**
 * Encodes multi-channel Float32Array PCM samples into 16-bit big-endian AIFF.
 */
export function encodeAiff(
  channels: Float32Array[],
  sampleRate: number
): ArrayBuffer {
  const numChannels = channels.length;
  const numFrames = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const soundDataSize = numFrames * numChannels * bytesPerSample + 8;
  const formSize = 4 + (8 + 18) + (8 + soundDataSize);
  const buffer = new ArrayBuffer(8 + formSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'FORM');
  view.setUint32(4, formSize, false);
  writeStr(8, 'AIFF');

  // COMM chunk
  writeStr(12, 'COMM');
  view.setUint32(16, 18, false);
  view.setInt16(20, numChannels, false);
  view.setUint32(22, numFrames, false);
  view.setInt16(26, 16, false);

  // 80-bit IEEE 754 extended float for sampleRate
  const exp = Math.floor(Math.log2(sampleRate)) + 16383;
  const mantissa = Math.round(
    (sampleRate / Math.pow(2, Math.floor(Math.log2(sampleRate)))) * 0x80000000
  );
  view.setUint16(28, exp, false);
  view.setUint32(30, mantissa >>> 0, false);
  view.setUint32(34, 0, false);

  // SSND chunk
  writeStr(38, 'SSND');
  view.setUint32(42, soundDataSize, false);
  view.setUint32(46, 0, false);
  view.setUint32(50, 0, false);

  let offset = 54;
  for (let i = 0; i < numFrames; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const s = clampSample(channels[ch][i]);
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, false);
      offset += 2;
    }
  }

  return buffer;
}

function crc8(bytes: Uint8Array, start: number, end: number): number {
  let crc = 0;
  for (let i = start; i < end; i += 1) {
    crc ^= bytes[i];
    for (let b = 0; b < 8; b += 1) {
      crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
    }
  }
  return crc;
}

function crc16(bytes: Uint8Array, start: number, end: number): number {
  let crc = 0;
  for (let i = start; i < end; i += 1) {
    crc ^= bytes[i] << 8;
    for (let b = 0; b < 8; b += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x8005) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

function writeUtf8Varint(out: number[], value: number): void {
  if (value < 0x80) {
    out.push(value);
    return;
  }
  const bytes: number[] = [];
  let v = value;
  let mask = 0x3f;
  while (v > mask) {
    bytes.unshift(0x80 | (v & 0x3f));
    v = Math.floor(v / 64);
    mask >>= 1;
  }
  const prefix = (0xff << (7 - bytes.length)) & 0xff;
  bytes.unshift(prefix | v);
  out.push(...bytes);
}

/**
 * Encodes 16-bit PCM Float32Array channels into a valid lossless FLAC stream
 * using VERBATIM subframes.
 */
export function encodeFlac(
  channels: Float32Array[],
  sampleRate: number
): ArrayBuffer {
  const numChannels = Math.min(2, Math.max(1, channels.length));
  const numFrames = channels[0]?.length ?? 0;
  const blockSize = Math.min(4096, Math.max(1, numFrames));
  const out: number[] = [0x66, 0x4c, 0x61, 0x43]; // 'fLaC'

  // METADATA_BLOCK_HEADER (last=1, type=0 STREAMINFO, length=34)
  out.push(0x80, 0x00, 0x00, 34);

  // STREAMINFO (34 bytes)
  out.push((blockSize >> 8) & 0xff, blockSize & 0xff);
  out.push((blockSize >> 8) & 0xff, blockSize & 0xff);
  out.push(0, 0, 0, 0, 0, 0);

  const sr = sampleRate & 0xfffff;
  const chMinus1 = (numChannels - 1) & 0x7;
  const bpsMinus1 = 15; // 16-bit
  const totalHigh = Math.floor(numFrames / 0x100000000) & 0xf;
  const totalLow = numFrames >>> 0;

  out.push((sr >> 12) & 0xff);
  out.push((sr >> 4) & 0xff);
  out.push(((sr & 0xf) << 4) | (chMinus1 << 1) | ((bpsMinus1 >> 4) & 0x1));
  out.push(((bpsMinus1 & 0xf) << 4) | totalHigh);
  out.push(
    (totalLow >>> 24) & 0xff,
    (totalLow >>> 16) & 0xff,
    (totalLow >>> 8) & 0xff,
    totalLow & 0xff
  );
  for (let i = 0; i < 16; i += 1) out.push(0);

  let frameIndex = 0;
  let samplePos = 0;
  while (samplePos < numFrames) {
    const count = Math.min(blockSize, numFrames - samplePos);
    const frameStart = out.length;

    const bsCode = count === 4096 ? 0xc : 0x7;
    const chAssign = numChannels === 1 ? 0x0 : 0x1;
    out.push(0xff, 0xf8);
    out.push((bsCode << 4) | 0x0);
    out.push((chAssign << 4) | (0x4 << 1) | 0x0);
    writeUtf8Varint(out, frameIndex);
    if (bsCode === 0x7) {
      out.push(((count - 1) >> 8) & 0xff, (count - 1) & 0xff);
    }

    const headerBytes = new Uint8Array(out.slice(frameStart));
    out.push(crc8(headerBytes, 0, headerBytes.length));

    for (let ch = 0; ch < numChannels; ch += 1) {
      out.push(0x02);
      const data = channels[ch];
      for (let i = 0; i < count; i += 1) {
        const s = clampSample(data[samplePos + i]);
        const pcm = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
        out.push((pcm >> 8) & 0xff, pcm & 0xff);
      }
    }

    const frameBytes = new Uint8Array(out.slice(frameStart));
    const frameCrc = crc16(frameBytes, 0, frameBytes.length);
    out.push((frameCrc >> 8) & 0xff, frameCrc & 0xff);

    samplePos += count;
    frameIndex += 1;
  }

  return new Uint8Array(out).buffer;
}
