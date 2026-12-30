import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

import { dexIn, LIMIT, tooMuch } from './dex.mjs';

/** A zip of the files given, each compressed, as a bundle has them. */
function zipOf(files) {
  const bodies = [];
  const list = [];
  let at = 0;
  for (const [path, data] of Object.entries(files)) {
    const name = Buffer.from(path);
    const packed = deflateRawSync(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(at, 42);
    bodies.push(local, name, packed);
    list.push(entry, name);
    at += 30 + name.length + packed.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...bodies, ...list, end]);
}

describe('the DEX in a build', () => {
  it('is every DEX file, unpacked, and nothing else', () => {
    const zip = zipOf({ 'base/dex/classes.dex': Buffer.alloc(5000), 'base/assets/public/index.js': Buffer.alloc(9000), 'base/dex/classes2.dex': Buffer.alloc(700) });
    expect(zip.length).toBeLessThan(5000);
    expect(dexIn(zip)).toBe(5700);
  });

  it('is never taken as none', () => {
    expect(() => dexIn(zipOf({ 'base/manifest/AndroidManifest.xml': Buffer.alloc(10) }))).toThrow('no DEX');
    expect(() => dexIn(Buffer.alloc(100))).toThrow('not a zip');
  });

  it('stops the release over the limit alone', () => {
    expect(tooMuch(LIMIT)).toBeNull();
    expect(tooMuch(LIMIT + 100_000)).toContain('10.1 MB of DEX');
  });
});
