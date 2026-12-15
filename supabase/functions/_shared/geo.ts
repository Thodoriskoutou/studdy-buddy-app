import { createHash } from 'node:crypto';

/**
 * Privacy-preserving location (security plan, "Location and distance").
 * Readings are snapped to a 6-character geohash cell (about 1.2 × 0.6 km) and
 * only the cell is stored. Other people only ever see a rounded distance.
 */

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';
export const CELL_PRECISION = 6;

export function encodeGeohash(lat: number, lng: number, precision = CELL_PRECISION): string {
  let latMin = -90;
  let latMax = 90;
  let lngMin = -180;
  let lngMax = 180;
  let hash = '';
  let bit = 0;
  let ch = 0;
  let even = true;
  while (hash.length < precision) {
    if (even) {
      const mid = (lngMin + lngMax) / 2;
      if (lng >= mid) {
        ch = (ch << 1) | 1;
        lngMin = mid;
      } else {
        ch <<= 1;
        lngMax = mid;
      }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) {
        ch = (ch << 1) | 1;
        latMin = mid;
      } else {
        ch <<= 1;
        latMax = mid;
      }
    }
    even = !even;
    if (++bit === 5) {
      hash += BASE32[ch];
      bit = 0;
      ch = 0;
    }
  }
  return hash;
}

/** Centre of a geohash cell. */
export function decodeGeohash(hash: string): { lat: number; lng: number } {
  let latMin = -90;
  let latMax = 90;
  let lngMin = -180;
  let lngMax = 180;
  let even = true;
  for (const c of hash) {
    const v = BASE32.indexOf(c);
    if (v < 0) throw new Error('Invalid geohash');
    for (let i = 4; i >= 0; i--) {
      const b = (v >> i) & 1;
      if (even) {
        const mid = (lngMin + lngMax) / 2;
        if (b) lngMin = mid;
        else lngMax = mid;
      } else {
        const mid = (latMin + latMax) / 2;
        if (b) latMin = mid;
        else latMax = mid;
      }
      even = !even;
    }
  }
  return { lat: (latMin + latMax) / 2, lng: (lngMin + lngMax) / 2 };
}

export function isValidCell(hash: unknown): hash is string {
  return typeof hash === 'string' && hash.length === CELL_PRECISION && [...hash].every((c) => BASE32.includes(c));
}

/** Great-circle distance in kilometres. */
export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Distance between two stored cells (centre to centre). */
export function cellDistanceKm(a: string, b: string): number {
  return haversineKm(decodeGeohash(a), decodeGeohash(b));
}

/**
 * A fixed offset in [-0.6, 0.6] km per pair of users, so someone can't narrow
 * a person down by walking around and watching the rounded distance flip.
 */
export function pairOffsetKm(uidA: string, uidB: string): number {
  const pair = uidA < uidB ? `${uidA}_${uidB}` : `${uidB}_${uidA}`;
  const n = createHash('sha256').update(`distance:${pair}`).digest().readUInt16BE(0);
  return (n / 0xffff - 0.5) * 1.2;
}

/**
 * The only distance anyone sees: "Under 1 km", whole km up to 10, then steps of 5.
 * Returns the label and the rounded value used for filtering.
 */
export function roundDistance(km: number): { km: number; label: string } {
  const d = Math.max(0, km);
  if (d < 1) return { km: 1, label: 'Under 1 km' };
  if (d < 10) {
    const r = Math.round(d);
    return { km: r, label: `${r} km away` };
  }
  const r = Math.round(d / 5) * 5;
  return { km: r, label: `${r} km away` };
}
