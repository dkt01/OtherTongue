/**
 * UUIDv7 (RFC 9562) generator.
 *
 * Uses crypto.getRandomValues, NOT crypto.randomUUID or crypto.subtle:
 * getRandomValues works in insecure contexts too (plain HTTP on a LAN NAS).
 * IDs from one generator are strictly increasing, also inside one millisecond
 * and if the wall clock steps back (we keep the last timestamp).
 */
let lastMs = -1;
let counter = 0; // 12-bit rand_a used as a monotonic counter

export function uuidv7(now: number = Date.now()): string {
  let ms = Math.max(now, lastMs);
  if (ms === lastMs) {
    counter++;
    if (counter > 0xfff) {
      ms = lastMs + 1; // counter overflow: borrow the next millisecond
      counter = 0;
    }
  } else {
    counter = 0;
  }
  lastMs = ms;

  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  // 48-bit big-endian Unix ms timestamp
  const hi = Math.floor(ms / 2 ** 16);
  bytes[0] = (hi >>> 24) & 0xff;
  bytes[1] = (hi >>> 16) & 0xff;
  bytes[2] = (hi >>> 8) & 0xff;
  bytes[3] = hi & 0xff;
  bytes[4] = (ms >>> 8) & 0xff;
  bytes[5] = ms & 0xff;
  // version 7 + 12-bit counter
  bytes[6] = 0x70 | ((counter >>> 8) & 0x0f);
  bytes[7] = counter & 0xff;
  // variant 10xx
  bytes[8] = 0x80 | (bytes[8]! & 0x3f);

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const UUIDV7_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
