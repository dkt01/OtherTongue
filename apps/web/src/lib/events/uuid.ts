/**
 * UUIDs made with `crypto.getRandomValues` only. `crypto.randomUUID` is not used: it
 * needs a secure context (ADR-0002, "User event log", rule 2).
 */
let lastMs = -1;
let counter = 0; // the 12-bit rand_a field, used as a monotonic counter

/**
 * UUIDv7 (RFC 9562). IDs from one page are strictly increasing, also inside one
 * millisecond and after the wall clock steps back.
 */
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

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // 48-bit big-endian Unix time in ms.
  let rest = ms;
  for (let i = 5; i >= 0; i--) {
    bytes[i] = rest % 256;
    rest = Math.floor(rest / 256);
  }
  bytes[6] = 0x70 | (counter >>> 8); // version 7
  bytes[7] = counter & 0xff;
  return format(bytes);
}

/** Random UUID (version 4). */
export function uuidv4(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = 0x40 | (bytes[6]! & 0x0f); // version 4
  return format(bytes);
}

function format(bytes: Uint8Array): string {
  bytes[8] = 0x80 | (bytes[8]! & 0x3f); // RFC 9562 variant
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
