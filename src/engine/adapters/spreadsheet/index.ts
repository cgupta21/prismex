import { registerConversionPair } from '../../compatibilityMatrix';
import type { JobScheduler } from '../../jobScheduler';
import { SPREADSHEET_ADAPTER_ID, XlsxSpreadsheetAdapter } from './xlsxAdapter';

const TABULAR_FORMATS = ['CSV', 'TSV', 'JSON'] as const;

export function registerSpreadsheetAdapters(scheduler?: JobScheduler): void {
  const adapter = new XlsxSpreadsheetAdapter();

  for (const fmt of TABULAR_FORMATS) {
    registerConversionPair({
      from: 'XLSX',
      to: fmt,
      adapterId: SPREADSHEET_ADAPTER_ID,
      availability: 'implemented',
    });
    registerConversionPair({
      from: fmt,
      to: 'XLSX',
      adapterId: SPREADSHEET_ADAPTER_ID,
      availability: 'implemented',
    });
  }

  scheduler?.registerAdapter(adapter);
}

export { SPREADSHEET_ADAPTER_ID, XlsxSpreadsheetAdapter };
