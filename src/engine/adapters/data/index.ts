import { registerConversionPair } from '../../compatibilityMatrix';
import type { JobScheduler } from '../../jobScheduler';
import {
  DATA_ADAPTER_ID,
  StructuredDataAdapter,
} from './structuredDataAdapter';

const DATA_FORMATS = ['JSON', 'CSV', 'TSV', 'XML', 'YAML', 'TOML'] as const;

export function registerDataAdapters(scheduler?: JobScheduler): void {
  const adapter = new StructuredDataAdapter();

  for (const from of DATA_FORMATS) {
    for (const to of DATA_FORMATS) {
      if (from === to) continue;
      registerConversionPair({
        from,
        to,
        adapterId: DATA_ADAPTER_ID,
        availability: 'implemented',
      });
    }
  }

  scheduler?.registerAdapter(adapter);
}

export { DATA_ADAPTER_ID, StructuredDataAdapter };
