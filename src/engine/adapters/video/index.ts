import { registerConversionPair } from '../../compatibilityMatrix';
import type { JobScheduler } from '../../jobScheduler';
import { VIDEO_ADAPTER_ID, VideoConversionAdapter } from './videoAdapter';

const INPUTS = ['MP4', 'MOV', 'WEBM', 'MKV'] as const;
const OUTPUTS = [
  'MP4',
  'WEBM',
  'MOV',
  'MKV',
  'WAV',
  'AIFF',
  'MP3',
  'FLAC',
  'OGG',
] as const;

export function registerVideoAdapters(scheduler?: JobScheduler): void {
  const adapter = new VideoConversionAdapter();

  for (const from of INPUTS) {
    for (const to of OUTPUTS) {
      if (from === to) continue;
      registerConversionPair({
        from,
        to,
        adapterId: VIDEO_ADAPTER_ID,
        availability: 'implemented',
      });
    }
  }

  scheduler?.registerAdapter(adapter);
}

export { VIDEO_ADAPTER_ID, VideoConversionAdapter };
