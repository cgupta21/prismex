import { registerConversionPair } from '../../compatibilityMatrix';
import type { JobScheduler } from '../../jobScheduler';
import {
  DOCUMENT_ADAPTER_ID,
  DocumentConversionAdapter,
} from './documentAdapter';

const PAIRS: Array<[string, string]> = [
  ['TXT', 'MD'],
  ['TXT', 'HTML'],
  ['TXT', 'PDF'],
  ['TXT', 'DOCX'],
  ['MD', 'TXT'],
  ['MD', 'HTML'],
  ['MD', 'PDF'],
  ['MD', 'DOCX'],
  ['HTML', 'TXT'],
  ['HTML', 'MD'],
  ['DOCX', 'TXT'],
  ['DOCX', 'HTML'],
  ['DOCX', 'PDF'],
  ['PDF', 'TXT'],
];

export function registerDocumentAdapters(scheduler?: JobScheduler): void {
  const adapter = new DocumentConversionAdapter();

  for (const [from, to] of PAIRS) {
    registerConversionPair({
      from,
      to,
      adapterId: DOCUMENT_ADAPTER_ID,
      availability: 'implemented',
    });
  }

  scheduler?.registerAdapter(adapter);
}

export { DOCUMENT_ADAPTER_ID, DocumentConversionAdapter };
