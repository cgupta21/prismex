import { registerConversionPair } from '../../compatibilityMatrix';
import type { JobScheduler } from '../../jobScheduler';
import { ARCHIVE_ADAPTER_ID, ArchiveConversionAdapter } from './archiveAdapter';

const ARCHIVE_FORMATS = ['ZIP', 'TAR', 'GZIP'] as const;

export function registerArchiveAdapters(scheduler?: JobScheduler): void {
  const adapter = new ArchiveConversionAdapter();

  for (const from of ARCHIVE_FORMATS) {
    for (const to of ARCHIVE_FORMATS) {
      if (from === to) continue;
      registerConversionPair({
        from,
        to,
        adapterId: ARCHIVE_ADAPTER_ID,
        availability: 'implemented',
      });
    }
  }

  scheduler?.registerAdapter(adapter);
}

export { ARCHIVE_ADAPTER_ID, ArchiveConversionAdapter };
