import { describe, expect, it, vi } from 'vitest';
import {
  StructuredDataAdapter,
  parseDelimited,
  parseTomlSafe,
  parseXmlSafe,
  parseYamlSafe,
  sanitizeFormulaCell,
  sanitizeObject,
  serializeDelimited,
  serializeToml,
  serializeXml,
  serializeYaml,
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

  it('preserves legitimate object keys such as constructor and prototype', () => {
    const dirty = JSON.parse(
      '{"constructor":"c","prototype":"p","toString":"t","__proto__":{"x":1}}'
    );
    const clean = sanitizeObject(dirty) as Record<string, unknown>;
    expect(clean.constructor).toBe('c');
    expect(clean.prototype).toBe('p');
    expect(clean.toString).toBe('t');
    expect(Object.prototype.hasOwnProperty.call(clean, '__proto__')).toBe(
      false
    );
  });

  it('round-trips nested JSON through YAML without losing structure or types', () => {
    const input = [
      {
        id: 1,
        name: 'José 日本語',
        active: true,
        score: -42.5,
        notes: 'line one\nline two, "quoted"',
        tags: ['alpha', 'beta'],
        meta: { city: 'Zürich', zip: '00123' },
        empty: null,
      },
    ];
    const yaml = serializeYaml(input);
    expect(parseYamlSafe(yaml)).toEqual(input);
  });

  it('round-trips nested JSON through TOML using dotted keys and arrays', () => {
    const input = [
      {
        id: 1,
        name: 'José 日本語',
        active: true,
        score: -42.5,
        tags: ['alpha', 'beta'],
        meta: { city: 'Zürich', zip: '00123' },
      },
    ];
    const toml = serializeToml(input);
    expect(parseTomlSafe(toml)).toEqual(input);
  });

  it('rejects values TOML cannot represent instead of dropping them', () => {
    expect(() => serializeToml([{ empty: null }])).toThrow(/null/i);
    expect(() => serializeToml([{ nested: [{ a: 1 }] }])).toThrow(
      /array of objects/i
    );
  });

  it('round-trips repeated XML elements and nested children as arrays', () => {
    const xml = serializeXml([
      { id: 1, tags: ['alpha', 'beta'], meta: { city: 'Zürich' } },
    ]);
    expect(parseXmlSafe(xml)).toEqual([
      { id: '1', tags: ['alpha', 'beta'], meta: { city: 'Zürich' } },
    ]);
  });

  it('preserves single-item and empty arrays/objects in XML', () => {
    const xml = serializeXml([
      { one: ['only'], none: [], obj: {}, nested: [] },
    ]);
    expect(parseXmlSafe(xml)).toEqual([
      { one: ['only'], none: [], obj: {}, nested: [] },
    ]);
  });

  it('rejects null XML values instead of silently turning them into text', () => {
    expect(() => serializeXml([{ empty: null }])).toThrow(/null/i);
  });

  it('rejects XML attributes and illegal element names clearly', () => {
    expect(() =>
      parseXmlSafe('<root><item id="1"><a>x</a></item></root>')
    ).toThrow(/attributes/i);
    expect(() => serializeXml([{ 'bad name': 'x' }])).toThrow(
      /XML element name/i
    );
  });

  it('keeps leading-zero text and formula-looking text intact in delimited output', () => {
    const csv = serializeDelimited(
      [{ code: '00123', formula: '=1+1', negative: '-2+3' }],
      ','
    );
    expect(csv.split('\n')[1]).toBe("00123,'=1+1,'-2+3");
    expect(parseDelimited(csv, ',')).toEqual([
      { code: '00123', formula: "'=1+1", negative: "'-2+3" },
    ]);
  });
});
