// How much Android code a build holds, against the size over which Google Play asks more of an app: from 2027-02-15, one
// with more has to show that a quarter of it is optimized, shrunk and obfuscated, or its updates may be held. The
// release stops there, so that whoever makes it finds what grew before Play Console does.
// https://support.google.com/googleplay/android-developer/answer/18852573

/** Google's size for an app, in bytes of DEX as it runs, unpacked. */
export const LIMIT = 10_000_000;

/** The bytes of DEX in a bundle or an APK, unpacked, as its own list of files has them. */
export function dexIn(zip) {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip');
  let bytes = 0;
  let at = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
    const [size, name, extra, comment] = [zip.readUInt32LE(at + 24), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32)];
    if (zip.toString('utf8', at + 46, at + 46 + name).endsWith('.dex')) bytes += size;
    at += 46 + name + extra + comment;
  }
  // Every Android app has some, so none is a list read wrong.
  if (!bytes) throw new Error('no DEX in it');
  return bytes;
}

/** What stops the release, or null. */
export const tooMuch = (bytes) =>
  bytes > LIMIT ? `it holds ${(bytes / 1e6).toFixed(1)} MB of DEX, and over ${LIMIT / 1e6} MB Google Play asks for proof that it is optimized (scripts/dex.mjs)` : null;
