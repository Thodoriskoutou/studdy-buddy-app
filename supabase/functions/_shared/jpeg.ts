/**
 * JPEG clean-up without decoding (pure, unit-tested).
 *
 * Edge Functions have little CPU time, so instead of re-encoding the photo
 * (the app already does that) we walk the JPEG's segments and drop every
 * metadata block: EXIF and GPS (APP1), XMP, maker notes, Photoshop data,
 * comments, and anything after the end-of-image marker. Only the blocks a
 * decoder needs are kept: JFIF (APP0), the colour profile (APP2 ICC) and
 * Adobe colour info (APP14).
 */

export class JpegError extends Error {}

export type CleanJpeg = { bytes: Uint8Array; width: number; height: number };

const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
const ICC = [0x49, 0x43, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x49, 0x4c, 0x45, 0x00]; // "ICC_PROFILE\0"

function startsWith(buf: Uint8Array, at: number, prefix: number[]) {
  return prefix.every((b, i) => buf[at + i] === b);
}

/** Keeps a segment only if a decoder needs it. */
function keep(marker: number, buf: Uint8Array, dataAt: number): boolean {
  if (marker === 0xe0 || marker === 0xee) return true; // JFIF, Adobe
  if (marker === 0xe2) return startsWith(buf, dataAt, ICC);
  if (marker >= 0xe1 && marker <= 0xef) return false; // EXIF, XMP, maker notes, Photoshop…
  if (marker === 0xfe) return false; // comments
  return true; // tables, frame and scan headers
}

export function cleanJpeg(input: Uint8Array): CleanJpeg {
  const buf = input;
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new JpegError('Not a JPEG');
  const out: Uint8Array[] = [buf.subarray(0, 2)];
  let width = 0;
  let height = 0;
  let i = 2;

  while (i < buf.length) {
    if (buf[i] !== 0xff) throw new JpegError('Broken JPEG');
    // Fill bytes (0xFF 0xFF …) are allowed before a marker.
    while (buf[i + 1] === 0xff) i++;
    const marker = buf[i + 1];
    if (marker === undefined) throw new JpegError('Truncated JPEG');
    if (marker === 0xd9) {
      out.push(new Uint8Array([0xff, 0xd9]));
      if (width === 0 || height === 0) throw new JpegError('No image size');
      return { bytes: concat(out), width, height };
    }
    if (marker === 0xd8 || marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      throw new JpegError('Unexpected marker');
    }
    if (i + 4 > buf.length) throw new JpegError('Truncated JPEG');
    const len = (buf[i + 2] << 8) | buf[i + 3];
    const end = i + 2 + len;
    if (len < 2 || end > buf.length) throw new JpegError('Truncated JPEG');

    if (SOF.has(marker)) {
      if (len < 8) throw new JpegError('Broken frame header');
      height = (buf[i + 5] << 8) | buf[i + 6];
      width = (buf[i + 7] << 8) | buf[i + 8];
    }
    if (keep(marker, buf, i + 4)) out.push(buf.subarray(i, end));
    i = end;

    if (marker === 0xda) {
      // Entropy-coded scan data runs until the next real marker.
      let j = i;
      while (j + 1 < buf.length) {
        if (buf[j] === 0xff) {
          const next = buf[j + 1];
          if (next !== 0x00 && !(next >= 0xd0 && next <= 0xd7) && next !== 0xff) break;
        }
        j++;
      }
      if (j + 1 >= buf.length) throw new JpegError('Truncated JPEG');
      out.push(buf.subarray(i, j));
      i = j;
    }
  }
  throw new JpegError('Truncated JPEG');
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const res = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    res.set(p, at);
    at += p.length;
  }
  return res;
}
