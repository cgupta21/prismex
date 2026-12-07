import {
  AdtsOutputFormat,
  AudioBufferSource,
  BufferTarget,
  Mp4OutputFormat,
  Output,
} from 'mediabunny';
import { encodeWithWasm } from '../src/engine/adapters/audio/audioAdapter';
import { encodeFlac } from '../src/engine/adapters/audio/pcmCodecs';

const SAMPLE_RATE = 48000;
const SECONDS = 2;

function makeChannels(): Float32Array[] {
  const length = SAMPLE_RATE * SECONDS;
  return [0, 1].map((channel) => {
    const data = new Float32Array(length);
    const frequency = channel === 0 ? 440 : 660;
    for (let i = 0; i < length; i += 1) {
      const envelope =
        0.4 + 0.4 * Math.sin((2 * Math.PI * 2 * i) / SAMPLE_RATE);
      data[i] =
        0.25 * envelope * Math.sin((2 * Math.PI * frequency * i) / SAMPLE_RATE);
    }
    return data;
  });
}

function makeWav(channels: Float32Array[]): ArrayBuffer {
  const frames = channels[0].length;
  const buffer = new ArrayBuffer(44 + frames * 2 * 2);
  const view = new DataView(buffer);
  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + frames * 4, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, frames * 4, true);
  let offset = 44;
  for (let i = 0; i < frames; i += 1) {
    for (let ch = 0; ch < 2; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, Math.round(sample * 32767), true);
      offset += 2;
    }
  }
  return buffer;
}

function makeAudioBuffer(channels: Float32Array[]): AudioBuffer {
  const buffer = new OfflineAudioContext(
    2,
    channels[0].length,
    SAMPLE_RATE
  ).createBuffer(2, channels[0].length, SAMPLE_RATE);
  for (let ch = 0; ch < 2; ch += 1) {
    buffer.copyToChannel(channels[ch], ch);
  }
  return buffer;
}

async function encodeWithMediabunny(
  format: Mp4OutputFormat | AdtsOutputFormat,
  codec: 'aac',
  channels: Float32Array[]
): Promise<Uint8Array> {
  const output = new Output({
    format,
    target: new BufferTarget(),
  });
  const source = new AudioBufferSource({ codec, bitrate: 160_000 });
  output.addAudioTrack(source);
  await output.start();
  await source.add(makeAudioBuffer(channels));
  await output.finalize();
  const buffer = output.target.buffer;
  if (!buffer || buffer.byteLength === 0) {
    throw new Error('Empty audio fixture buffer');
  }
  return new Uint8Array(buffer);
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function generateAll(): Promise<
  Record<string, { base64: string; bytes: number }>
> {
  const channels = makeChannels();
  const wav = makeWav(channels);
  const mp3 = await encodeWithWasm('MP3', channels, SAMPLE_RATE, 192);
  const ogg = await encodeWithWasm('OGG', channels, SAMPLE_RATE, 192);
  const flac = encodeFlac(channels, SAMPLE_RATE);
  const m4a = await encodeWithMediabunny(
    new Mp4OutputFormat(),
    'aac',
    channels
  );
  const aac = await encodeWithMediabunny(
    new AdtsOutputFormat(),
    'aac',
    channels
  );

  const fixtures: Record<string, Uint8Array> = {
    wav: new Uint8Array(wav),
    mp3: new Uint8Array(mp3),
    flac: new Uint8Array(flac),
    ogg: new Uint8Array(ogg),
    m4a,
    aac,
  };

  const result: Record<string, { base64: string; bytes: number }> = {};
  for (const [name, bytes] of Object.entries(fixtures)) {
    result[name] = { base64: toBase64(bytes), bytes: bytes.byteLength };
  }
  return result;
}

declare global {
  interface Window {
    Phase13HAudioFixtures: { generateAll: typeof generateAll };
  }
}

window.Phase13HAudioFixtures = { generateAll };
