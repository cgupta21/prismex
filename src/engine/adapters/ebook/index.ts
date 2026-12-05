import { registerConversionPair } from '../../compatibilityMatrix';
import type { JobScheduler } from '../../jobScheduler';
import { EBOOK_ADAPTER_ID, EpubEbookAdapter } from './epubAdapter';

const PAIRS: Array<[string, string]> = [
  ['EPUB', 'TXT'],
  ['EPUB', 'HTML'],
  ['TXT', 'EPUB'],
  ['MD', 'EPUB'],
  ['HTML', 'EPUB'],
];

export function registerEbookAdapters(scheduler?: JobScheduler): void {
  const adapter = new EpubEbookAdapter();

  for (const [from, to] of PAIRS) {
    registerConversionPair({
      from,
      to,
      adapterId: EBOOK_ADAPTER_ID,
      availability: 'implemented',
    });
  }

  scheduler?.registerAdapter(adapter);
}

export { EBOOK_ADAPTER_ID, EpubEbookAdapter };
