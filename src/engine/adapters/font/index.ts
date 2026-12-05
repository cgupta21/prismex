import { registerConversionPair } from '../../compatibilityMatrix';
import type { JobScheduler } from '../../jobScheduler';
import { FONT_ADAPTER_ID, FontConversionAdapter } from './fontAdapter';

const PAIRS: Array<[string, string]> = [
  ['TTF', 'WOFF'],
  ['TTF', 'WOFF2'],
  ['OTF', 'WOFF'],
  ['OTF', 'WOFF2'],
  ['WOFF', 'TTF'],
  ['WOFF', 'OTF'],
  ['WOFF', 'WOFF2'],
  ['WOFF2', 'TTF'],
  ['WOFF2', 'OTF'],
  ['WOFF2', 'WOFF'],
];

export function registerFontAdapters(scheduler?: JobScheduler): void {
  const adapter = new FontConversionAdapter();

  for (const [from, to] of PAIRS) {
    registerConversionPair({
      from,
      to,
      adapterId: FONT_ADAPTER_ID,
      availability: 'implemented',
    });
  }

  scheduler?.registerAdapter(adapter);
}

export { FONT_ADAPTER_ID, FontConversionAdapter };
