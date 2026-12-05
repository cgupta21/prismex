import type {
  ConversionPair,
  FormatAvailability,
  SupportedFormat,
} from '../types/conversion';
import { getFormatDefinition } from './formatRegistry';

const REGISTERED_PAIRS: ConversionPair[] = [];

export function registerConversionPair(pair: ConversionPair): void {
  const existingIndex = REGISTERED_PAIRS.findIndex(
    (p) => p.from === pair.from && p.to === pair.to
  );
  if (existingIndex >= 0) {
    REGISTERED_PAIRS[existingIndex] = pair;
  } else {
    REGISTERED_PAIRS.push(pair);
  }
}

export function unregisterConversionAdapter(adapterId: string): void {
  for (let i = REGISTERED_PAIRS.length - 1; i >= 0; i -= 1) {
    if (REGISTERED_PAIRS[i].adapterId === adapterId) {
      REGISTERED_PAIRS.splice(i, 1);
    }
  }
}

export function getConversionPair(
  from: SupportedFormat,
  to: SupportedFormat
): ConversionPair | undefined {
  const src = from.toUpperCase();
  const dst = to.toUpperCase();
  return REGISTERED_PAIRS.find((pair) => pair.from === src && pair.to === dst);
}

export function getPairAvailability(
  from: SupportedFormat,
  to: SupportedFormat
): FormatAvailability {
  const pair = getConversionPair(from, to);
  if (pair) return pair.availability;

  const srcDef = getFormatDefinition(from);
  const dstDef = getFormatDefinition(to);
  if (!srcDef || !dstDef) return 'planned';
  return 'planned';
}

export function isConversionImplemented(
  from: SupportedFormat,
  to: SupportedFormat
): boolean {
  const pair = getConversionPair(from, to);
  return pair !== undefined && pair.availability === 'implemented';
}
