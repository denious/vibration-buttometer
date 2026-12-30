import { describe, expect, it } from 'vitest';

import { keepLine, keepOn, setKeep } from './sending.ts';
import type { KeyStore } from './vehicles.ts';

const store = (): KeyStore => {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
};

describe('the switch that keeps a drive (B39)', () => {
  it('is on until turned off', () => {
    const s = store();
    expect(keepOn(s)).toBe(true);
    setKeep(s, false);
    expect(keepOn(s)).toBe(false);
    setKeep(s, true);
    expect(keepOn(s)).toBe(true);
  });

  it('says what happens to a drive either way, and never that nothing is sent', () => {
    expect(keepLine(true)).toBe('On: each drive is kept on the server as diagnostics, to improve how drives are read.');
    expect(keepLine(false)).toBe('Off: each recording is deleted from the server once it is read, and each result once this device has it.');
  });
});
