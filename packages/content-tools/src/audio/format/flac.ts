/**
 * The strict check of a FLAC master, profile `flac-16-v1` (RFC 9639).
 *
 * The profile is what `tools/tts` writes: libFLAC 1.4.3 through libsndfile, 16-bit mono, one
 * STREAMINFO block, one VORBIS_COMMENT block with that vendor string and no comment, then frames of
 * 4096 samples. It decodes each frame, so it reads each bit of the file and checks the CRCs, the
 * frame sizes, the sample count and the MD5 of STREAMINFO.
 */
import { createHash } from 'node:crypto';
import { check, MAX_SECONDS } from './error.ts';

const BLOCK = 4096;
/** MAX_SECONDS at 48 kHz and 16 bits, with room for the headers. */
const MAX_BYTES = 4 * 1024 * 1024;
/**
 * The cap of a frame over its samples in 16 bits: its headers, and what a coded frame of libFLAC
 * can take over a verbatim one (25 bytes for full noise). So it also caps the average bitrate.
 */
const FRAME_SLACK = 256;
const MAX_LPC_ORDER = 8;
const MAX_PARTITION_ORDER = 6;
const VENDOR = Buffer.from('reference libFLAC 1.4.3 20230623', 'ascii');

/** The last block flag, type 4, the length, the vendor string and a count of 0 comments. */
const COMMENT = Buffer.concat([
  Buffer.from([0x84, 0, 0, VENDOR.length + 8, VENDOR.length, 0, 0, 0]),
  VENDOR,
  Buffer.alloc(4),
]);

/** The sample rate bits of the frame header (section 9.1.2). */
const RATES = new Map([
  [8000, 4],
  [16000, 5],
  [22050, 6],
  [24000, 7],
  [32000, 8],
  [44100, 9],
  [48000, 10],
]);

/** The block size bits of the frame header for a size with its own code (section 9.1.1). */
const SIZE_CODES = new Map([
  [192, 1],
  [576, 2],
  [1152, 3],
  [2304, 4],
  [256, 8],
  [512, 9],
  [1024, 10],
  [2048, 11],
  [4096, 12],
]);

function crcTable(width: 8 | 16, polynomial: number): number[] {
  const top = 1 << (width - 1);
  const mask = (1 << width) - 1;
  return Array.from({ length: 256 }, (_, byte) => {
    let crc = byte << (width - 8);
    for (let i = 0; i < 8; i++) crc = (crc & top ? (crc << 1) ^ polynomial : crc << 1) & mask;
    return crc;
  });
}
const CRC8 = crcTable(8, 0x07);
const CRC16 = crcTable(16, 0x8005);

export function crc8(bytes: Uint8Array): number {
  let crc = 0;
  for (const byte of bytes) crc = CRC8[crc ^ byte]!;
  return crc;
}

export function crc16(bytes: Uint8Array): number {
  let crc = 0;
  for (const byte of bytes) crc = ((crc << 8) & 0xffff) ^ CRC16[(crc >> 8) ^ byte]!;
  return crc;
}

/** Reads bits from the most significant end. A read past the end is an error. */
class Bits {
  /** The position in bits. */
  at: number;
  private readonly data: Buffer;
  constructor(data: Buffer, byte: number) {
    this.data = data;
    this.at = byte * 8;
  }

  /** An unsigned number of 0 to 32 bits. */
  read(count: number): number {
    check(this.at + count <= this.data.length * 8, 'truncated frame');
    let value = 0;
    for (let left = count; left > 0;) {
      const offset = this.at & 7;
      const take = Math.min(8 - offset, left);
      const byte = this.data[this.at >> 3]!;
      value = value * (1 << take) + ((byte >> (8 - offset - take)) & ((1 << take) - 1));
      this.at += take;
      left -= take;
    }
    return value;
  }

  signed(count: number): number {
    const value = this.read(count);
    return count > 0 && value >= 2 ** (count - 1) ? value - 2 ** count : value;
  }

  /** The number of 0 bits before the next 1 bit. */
  unary(limit: number): number {
    let zeros = 0;
    while (this.read(1) === 0) check(++zeros <= limit, 'a unary code is too long');
    return zeros;
  }
}

/** The frame number in the extended UTF-8 code (section 9.1.5), in its shortest form. */
function frameNumber(bits: Bits): number {
  const first = bits.read(8);
  if (first < 0x80) return first;
  let length = 0;
  while (length < 8 && first & (0x80 >> length)) length++;
  check(length >= 2 && length <= 6, 'bad frame number');
  let value = first & (0x7f >> length);
  for (let i = 1; i < length; i++) {
    const next = bits.read(8);
    check((next & 0xc0) === 0x80, 'bad frame number');
    value = value * 64 + (next & 0x3f);
  }
  const lowest = length === 2 ? 0x80 : 2 ** (5 * length - 4);
  check(value >= lowest, 'the frame number is not in its shortest form');
  return value;
}

/** The residual of one subframe (section 9.2.7), added to `samples` after the warm-up samples. */
function residual(bits: Bits, samples: Int32Array, order: number): void {
  const method = bits.read(2);
  check(method <= 1, 'reserved residual coding method');
  const partitionOrder = bits.read(4);
  check(partitionOrder <= MAX_PARTITION_ORDER, 'the partition order is too high');
  const perPartition = samples.length >> partitionOrder;
  check(
    perPartition << partitionOrder === samples.length && perPartition > order,
    'the partition order does not fit the block',
  );
  const parameterBits = 4 + method;
  const escape = (1 << parameterBits) - 1;
  let at = order;
  let highest = 0;
  for (let partition = 0; partition < 1 << partitionOrder; partition++) {
    const parameter = bits.read(parameterBits);
    check(parameter !== escape, 'escaped partitions are not in the profile');
    highest = Math.max(highest, parameter);
    for (const end = perPartition * (partition + 1); at < end; at++) {
      const folded = bits.unary(1 << 20) * 2 ** parameter + bits.read(parameter);
      check(folded < 2 ** 31, 'a residual is out of range');
      samples[at] = folded % 2 === 0 ? folded / 2 : -(folded + 1) / 2;
    }
  }
  // libFLAC uses 5-bit parameters only if one of them needs it.
  check(method === 0 || highest >= 15, 'the residual coding method is larger than needed');
}

function predict(samples: Int32Array, order: number, coefficients: number[], shift: number): void {
  const divisor = 2 ** shift;
  for (let n = order; n < samples.length; n++) {
    let sum = 0;
    for (let i = 0; i < order; i++) sum += coefficients[i]! * samples[n - 1 - i]!;
    const value = Math.floor(sum / divisor) + samples[n]!;
    check(value >= -32768 && value <= 32767, 'a sample is out of range');
    samples[n] = value;
  }
}

const FIXED = [[], [1], [2, -1], [3, -3, 1], [4, -6, 4, -1]];

/** One mono subframe (section 9.2). */
function subframe(bits: Bits, samples: Int32Array): void {
  check(bits.read(1) === 0, 'the subframe padding bit is set');
  const type = bits.read(6);
  const wasted = bits.read(1) ? bits.unary(14) + 1 : 0;
  const depth = 16 - wasted;
  const lowest = -(2 ** (depth - 1));
  const warmUp = (order: number) => {
    check(order < samples.length, 'the predictor order does not fit the block');
    for (let i = 0; i < order; i++) samples[i] = bits.signed(depth);
  };
  if (type === 0) {
    samples.fill(bits.signed(depth));
  } else if (type === 1) {
    for (let i = 0; i < samples.length; i++) samples[i] = bits.signed(depth);
  } else if (type >= 8 && type <= 12) {
    const order = type - 8;
    warmUp(order);
    residual(bits, samples, order);
    predict(samples, order, FIXED[order]!, 0);
  } else {
    check(type >= 32, 'reserved subframe type');
    const order = type - 31;
    check(order <= MAX_LPC_ORDER, 'the LPC order is too high');
    warmUp(order);
    const precision = bits.read(4) + 1;
    check(precision <= 15, 'forbidden coefficient precision');
    const shift = bits.signed(5);
    check(shift >= 0, 'the prediction shift is negative');
    const coefficients = Array.from({ length: order }, () => bits.signed(precision));
    residual(bits, samples, order);
    predict(samples, order, coefficients, shift);
  }
  let used = 0;
  for (let i = 0; i < samples.length; i++) {
    const value = samples[i]!;
    check(value >= lowest && value < -lowest, 'a sample is out of range');
    used |= value;
    samples[i] = value << wasted;
  }
  // The wasted bits are exactly the low 0 bits of the block, as libFLAC writes them.
  check(used === 0 ? wasted === 0 : (used & 1) === 1, 'wrong number of wasted bits');
}

export interface FlacInfo {
  sampleRate: number;
  samples: number;
}

export function checkFlac(data: Buffer): FlacInfo {
  check(data.length <= MAX_BYTES, 'the file is too large');
  check(data.length >= 42 + COMMENT.length, 'truncated file');
  check(data.toString('latin1', 0, 4) === 'fLaC', 'not a FLAC file');
  check(data.readUInt32BE(4) === 34, 'the first block must be a STREAMINFO block of 34 bytes');
  check(data.readUInt16BE(8) === BLOCK && data.readUInt16BE(10) === BLOCK, 'wrong block size');
  const minFrame = data.readUIntBE(12, 3);
  const maxFrame = data.readUIntBE(15, 3);
  const packed = data.readBigUInt64BE(18);
  const sampleRate = Number(packed >> 44n);
  const rateCode = RATES.get(sampleRate);
  check(rateCode !== undefined, 'sample rate not in the profile');
  check(((packed >> 41n) & 7n) === 0n, 'the file must be mono');
  check(((packed >> 36n) & 31n) === 15n, 'the file must have 16 bits per sample');
  const total = Number(packed & 0xfffffffffn);
  // Each frame holds 4096 samples at most and has 9 bytes at least.
  check(total > 0 && total <= (data.length / 9) * BLOCK, 'wrong total sample count');
  check(total <= MAX_SECONDS * sampleRate, 'the audio is too long');
  const md5 = data.subarray(26, 42);
  let at = 42 + COMMENT.length;
  check(
    data.subarray(42, at).equals(COMMENT),
    'the metadata must be exactly one VORBIS_COMMENT block of the profile',
  );

  const hash = createHash('md5');
  const samples = new Int32Array(BLOCK);
  let done = 0;
  let smallest = Infinity;
  let largest = 0;
  for (let index = 0; done < total; index++) {
    const start = at;
    const bits = new Bits(data, at);
    check(bits.read(16) === 0xfff8, 'bad frame sync or blocking strategy');
    const sizeCode = bits.read(4);
    check(bits.read(4) === rateCode, 'wrong sample rate in a frame');
    check(bits.read(4) === 0, 'a frame must be mono');
    check(bits.read(3) === 4, 'a frame must have 16 bits per sample');
    check(bits.read(1) === 0, 'the reserved header bit is set');
    check(frameNumber(bits) === index, 'wrong frame number');
    const size = Math.min(BLOCK, total - done);
    const code = SIZE_CODES.get(size) ?? (size <= 256 ? 6 : 7);
    check(sizeCode === code, 'wrong block size code');
    if (code === 6 || code === 7) {
      check(bits.read(code === 6 ? 8 : 16) === size - 1, 'wrong block size');
    }
    const headerEnd = bits.at / 8;
    check(bits.read(8) === crc8(data.subarray(start, headerEnd)), 'wrong frame header CRC');
    const block = samples.subarray(0, size);
    subframe(bits, block);
    check(bits.read((8 - (bits.at % 8)) % 8) === 0, 'non-zero padding bits');
    const end = bits.at / 8;
    check(bits.read(16) === crc16(data.subarray(start, end)), 'wrong frame CRC');
    at = end + 2;
    check(at - start <= size * 2 + FRAME_SLACK, 'a frame is too large');
    smallest = Math.min(smallest, at - start);
    largest = Math.max(largest, at - start);
    const pcm = Buffer.allocUnsafe(size * 2);
    for (let i = 0; i < size; i++) pcm.writeInt16LE(block[i]!, i * 2);
    hash.update(pcm);
    done += size;
  }
  check(at === data.length, 'bytes follow the last frame');
  check(minFrame === smallest && maxFrame === largest, 'wrong frame sizes in STREAMINFO');
  check(hash.digest().equals(md5), 'wrong MD5 in STREAMINFO');
  return { sampleRate, samples: total };
}
