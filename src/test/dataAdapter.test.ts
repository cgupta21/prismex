import { describe, expect, it, vi } from 'vitest';
import {
  StructuredDataAdapter,
  parseDelimited,
  parseTomlSafe,
  parseXmlSafe,
  parseYamlSafe,
  sanitizeFormulaCell,
  sanitizeObject,
} from '../engine/adapters/data/structuredDataAdapter';
import type { ConversionRequest } from '../types/conversion';

function makeRequest(
  sourceFormat: string,
  outputFormat: string,
  text: string
): ConversionRequest {
  return {
    itemId: 1,
    sourceFormat,
    outputFormat,
    fileName: `out.${outputFormat.toLowerCase()}`,
    buffer: new TextEncoder().encode(text).buffer,
    settings: { quality: 90, preserveMetadata: false },
    adapterId: 'structured-data-adapter',
  };
}

describe('StructuredDataAdapter', () => {
  it('converts quoted multiline CSV with leading zeros and Unicode to JSON', async () => {
    const adapter = new StructuredDataAdapter();
    const csv = '\uFEFFid,name,notes\n"00123","José","Line 1\nLine 2"';
    const res = await adapter.convert(
      makeRequest('CSV', 'JSON', csv),
      vi.fn(),
      new AbortController().signal
    );
    const parsed = JSON.parse(new TextDecoder().decode(res.outputBuffer));
    expect(parsed).toEqual([
      { id: '00123', name: 'José', notes: 'Line 1\nLine 2' },
    ]);
  });

  it('flattens nested JSON to CSV and neutralizes formula injection', async () => {
    const adapter = new StructuredDataAdapter();
    const json = JSON.stringify([
      { user: { name: 'Alice' }, formula: '=CMD|calc' },
    ]);
    const res = await adapter.convert(
      makeRequest('JSON', 'CSV', json),
      vi.fn(),
      new AbortController().signal
    );
    const csvOut = new TextDecoder().decode(res.outputBuffer);
    expect(csvOut).toContain('user.name,formula');
    expect(csvOut).toContain("Alice,'=CMD|calc");
    expect(sanitizeFormulaCell('+123')).toBe("'+123");
  });

  it('strips prototype pollution keys', () => {
    const dirty = JSON.parse('{"__proto__":{"polluted":true},"ok":"yes"}');
    const clean = sanitizeObject(dirty);
    expect(Object.prototype.hasOwnProperty.call(clean, '__proto__')).toBe(
      false
    );
    expect(clean.ok).toBe('yes');
  });

  it('rejects XML DOCTYPE / ENTITY declarations', () => {
    const xxe =
      '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><root><item><a>&xxe;</a></item></root>';
    expect(() => parseXmlSafe(xxe)).toThrow(/DOCTYPE/);
  });

  it('rejects unsafe YAML tags and aliases', () => {
    expect(() => parseYamlSafe('a: !!js/function "() => {}"')).toThrow();
    expect(() => parseYamlSafe('a: &anchor val\nb: *anchor')).toThrow();
  });

  it('round-trips JSON -> YAML -> JSON and JSON -> TOML -> JSON', async () => {
    const adapter = new StructuredDataAdapter();
    const input = JSON.stringify([{ key: 'val', num: '42' }]);

    const yamlRes = await adapter.convert(
      makeRequest('JSON', 'YAML', input),
      vi.fn(),
      new AbortController().signal
    );
    const yamlText = new TextDecoder().decode(yamlRes.outputBuffer);
    expect(parseYamlSafe(yamlText)).toEqual([{ key: 'val', num: '42' }]);

    const tomlRes = await adapter.convert(
      makeRequest('JSON', 'TOML', input),
      vi.fn(),
      new AbortController().signal
    );
    const tomlText = new TextDecoder().decode(tomlRes.outputBuffer);
    expect(parseTomlSafe(tomlText)).toEqual([{ key: 'val', num: '42' }]);
  });

  it('rejects malformed TOML and handles empty CSV', () => {
    expect(() => parseTomlSafe('not_a_key_value_pair')).toThrow();
    expect(parseDelimited('', ',')).toEqual([]);
  });
});
