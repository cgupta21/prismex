import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  MkvOutputFormat,
  MovOutputFormat,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
} from 'mediabunny';

type VideoCodec = 'avc' | 'vp8' | 'vp9';
type AudioCodec = 'aac' | 'opus';

interface FixtureSpec {
  ext: string;
  videoCodec: VideoCodec;
  audioCodec: AudioCodec;
  createFormat: () =>
    Mp4OutputFormat | MovOutputFormat | WebMOutputFormat | MkvOutputFormat;
}

const WIDTH = 320;
const HEIGHT = 240;
const FPS = 15;
const SECONDS = 2;
const FRAMES = FPS * SECONDS;

function drawFrame(
  ctx: OffscreenCanvasRenderingContext2D,
  index: number
): void {
  const p = index / Math.max(1, FRAMES - 1);
  ctx.fillStyle = `hsl(${Math.round(p * 300)}, 75%, 45%)`;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Moving marker so decoded frames are visibly non-uniform.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(10 + p * (WIDTH - 60), 100, 40, 40);
  ctx.fillStyle = '#000000';
  ctx.fillRect(16 + p * (WIDTH - 60), 106, 28, 28);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`FRAME ${index}`, 12, 36);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, HEIGHT - 12, WIDTH, 12);
}

function makeAudioBuffer(): AudioBuffer {
  const sampleRate = 48000;
  const length = sampleRate * SECONDS;
  const buffer = new OfflineAudioContext(2, length, sampleRate).createBuffer(
    2,
    length,
    sampleRate
  );
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    const frequency = channel === 0 ? 440 : 660;
    for (let i = 0; i < length; i += 1) {
      const envelope = 0.4 + 0.4 * Math.sin((2 * Math.PI * 2 * i) / sampleRate);
      data[i] =
        0.25 * envelope * Math.sin((2 * Math.PI * frequency * i) / sampleRate);
    }
  }
  return buffer;
}

const SPECS: Record<string, FixtureSpec> = {
  mp4: {
    ext: 'mp4',
    videoCodec: 'avc',
    audioCodec: 'aac',
    createFormat: () => new Mp4OutputFormat(),
  },
  mov: {
    ext: 'mov',
    videoCodec: 'avc',
    audioCodec: 'aac',
    createFormat: () => new MovOutputFormat(),
  },
  webm: {
    ext: 'webm',
    videoCodec: 'vp8',
    audioCodec: 'opus',
    createFormat: () => new WebMOutputFormat(),
  },
  mkv: {
    ext: 'mkv',
    videoCodec: 'avc',
    audioCodec: 'aac',
    createFormat: () => new MkvOutputFormat(),
  },
};

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function generateOne(spec: FixtureSpec): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D context');

  const output = new Output({
    format: spec.createFormat(),
    target: new BufferTarget(),
  });
  const videoSource = new CanvasSource(canvas, {
    codec: spec.videoCodec,
    bitrate: 700_000,
    keyFrameInterval: 1,
  });
  const audioSource = new AudioBufferSource({
    codec: spec.audioCodec,
    bitrate: 128_000,
  });

  output.addVideoTrack(videoSource);
  output.addAudioTrack(audioSource);
  await output.start();
  await audioSource.add(makeAudioBuffer());

  for (let frame = 0; frame < FRAMES; frame += 1) {
    drawFrame(ctx, frame);
    await videoSource.add(frame / FPS, 1 / FPS);
  }

  await output.finalize();
  const buffer = output.target.buffer;
  if (!buffer || buffer.byteLength === 0) {
    throw new Error(`Empty ${spec.ext} fixture buffer`);
  }
  return new Uint8Array(buffer);
}

async function generateAll(): Promise<
  Record<string, { base64: string; bytes: number }>
> {
  const result: Record<string, { base64: string; bytes: number }> = {};
  for (const [name, spec] of Object.entries(SPECS)) {
    const bytes = await generateOne(spec);
    result[name] = { base64: toBase64(bytes), bytes: bytes.byteLength };
  }
  return result;
}

declare global {
  interface Window {
    Phase13GFixtures: { generateAll: typeof generateAll };
  }
}

window.Phase13GFixtures = { generateAll };
