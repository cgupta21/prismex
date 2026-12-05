import { registerConversionPair } from '../../compatibilityMatrix';
import type { JobScheduler } from '../../jobScheduler';
import { AUDIO_ADAPTER_ID, AudioConversionAdapter } from './audioAdapter';

const INPUTS = ['WAV', 'MP3', 'FLAC', 'OGG', 'M4A', 'AAC'] as const;
const OUTPUTS = ['WAV', 'AIFF', 'MP3', 'FLAC', 'OGG'] as const;

export function registerAudioAdapters(scheduler?: JobScheduler): void {
  const adapter = new AudioConversionAdapter();

  for (const from of INPUTS) {
    for (const to of OUTPUTS) {
      if (from === to) continue;
      registerConversionPair({
        from,
        to,
        adapterId: AUDIO_ADAPTER_ID,
        availability: 'implemented',
      });
    }
  }

  scheduler?.registerAdapter(adapter);
}

export { AUDIO_ADAPTER_ID, AudioConversionAdapter };
