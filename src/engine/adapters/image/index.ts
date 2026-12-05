import { registerConversionPair } from '../../compatibilityMatrix';
import type { JobScheduler } from '../../jobScheduler';
import { CanvasImageAdapter, IMAGE_ADAPTER_ID } from './canvasImageAdapter';

const INPUTS = [
  'PNG',
  'JPG',
  'WEBP',
  'AVIF',
  'BMP',
  'ICO',
  'GIF',
  'SVG',
] as const;
const OUTPUTS = ['PNG', 'JPG', 'WEBP', 'BMP', 'ICO'] as const;

export function registerImageAdapters(scheduler?: JobScheduler): void {
  const adapter = new CanvasImageAdapter();

  for (const from of INPUTS) {
    for (const to of OUTPUTS) {
      if (from === to) continue;
      registerConversionPair({
        from,
        to,
        adapterId: IMAGE_ADAPTER_ID,
        availability: 'implemented',
      });
    }
  }

  scheduler?.registerAdapter(adapter);
}

export { CanvasImageAdapter, IMAGE_ADAPTER_ID };
