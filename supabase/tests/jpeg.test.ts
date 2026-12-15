import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { cleanJpeg, JpegError } from '../functions/_shared/jpeg.ts';

const fixture = new Uint8Array(readFileSync(fileURLToPath(new URL('./fixtures/with-gps.jpg', import.meta.url))));
const has = (buf: Uint8Array, text: string) => Buffer.from(buf).includes(Buffer.from(text));

describe('cleanJpeg', () => {
  it('drops EXIF, GPS, comments and anything after the image', () => {
    expect(has(fixture, 'SecretCam')).toBe(true);
    const { bytes, width, height } = cleanJpeg(fixture);
    expect([width, height]).toEqual([64, 48]);
    expect(has(bytes, 'Exif')).toBe(false);
    expect(has(bytes, 'SecretCam')).toBe(false);
    expect(has(bytes, 'hello from a phone')).toBe(false);
    expect(has(bytes, 'TRAILING')).toBe(false);
    expect([bytes[bytes.length - 2], bytes[bytes.length - 1]]).toEqual([0xff, 0xd9]);
  });

  it('is stable when run twice', () => {
    const once = cleanJpeg(fixture).bytes;
    expect(cleanJpeg(once).bytes).toEqual(once);
  });

  it('refuses things that are not JPEGs', () => {
    expect(() => cleanJpeg(new TextEncoder().encode('<svg onload=alert(1)>'))).toThrow(JpegError);
    expect(() => cleanJpeg(fixture.subarray(0, 200))).toThrow(JpegError);
    expect(() => cleanJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toThrow(JpegError);
  });
});
