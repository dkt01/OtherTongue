/**
 * Small synthetic fixtures for the format check, and builders of changed files. The fixtures are
 * the output of the pinned encoders (soundfile 0.14.0, imageio-ffmpeg 0.8.2 in linux/amd64). They
 * are base64, because rule 4.8.7 allows no audio file in the repository. `fixtures/make-audio-formats.py` writes them.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc16, crc8 } from '../src/audio/format/flac.ts';

const fixtures = JSON.parse(
  readFileSync(join(import.meta.dirname, 'fixtures', 'audio-formats.json'), 'utf8'),
) as Record<string, { flac: string; webm: string }>;

export const NAMES = Object.keys(fixtures);
export const flac = (name: string) => Buffer.from(fixtures[name]!.flac, 'base64');
export const webm = (name: string) => Buffer.from(fixtures[name]!.webm, 'base64');

/** A copy with `change` applied to it. */
export function edit(data: Buffer, change: (copy: Buffer) => void): Buffer {
  const copy = Buffer.from(data);
  change(copy);
  return copy;
}

/** A seeded random number generator (mulberry32), so that a failure repeats. */
export function random(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * below);
  };
}

/** One random change: overwrite, insert, delete, copy a part, or put a large number. */
export function mutate(data: Buffer, next: (below: number) => number): Buffer {
  const at = next(data.length);
  const length = 1 + next(8);
  const noise = () => Buffer.from(Array.from({ length }, () => next(256)));
  const cases = [
    () => edit(data, (copy) => void noise().copy(copy, at)),
    () => Buffer.concat([data.subarray(0, at), noise(), data.subarray(at)]),
    () => Buffer.concat([data.subarray(0, at), data.subarray(at + length)]),
    () => Buffer.concat([data.subarray(0, at), data.subarray(next(data.length))]),
    () => edit(data, (copy) => void Buffer.alloc(length, 0xff).copy(copy, at)),
  ];
  return cases[next(cases.length)]!();
}

// ---------------------------------------------------------------- FLAC

export class BitWriter {
  private readonly bits: number[] = [];
  put(value: number, count: number): this {
    for (let i = count - 1; i >= 0; i--) this.bits.push(Math.floor(value / 2 ** i) & 1);
    return this;
  }
  unary(zeros: number): this {
    for (let i = 0; i < zeros; i++) this.bits.push(0);
    this.bits.push(1);
    return this;
  }
  /** The bytes, with `fill` in the padding bits of the last one. */
  bytes(fill = 0): Buffer {
    const out = Buffer.alloc(Math.ceil(this.bits.length / 8));
    for (let i = 0; i < out.length * 8; i++)
      out[i >> 3]! |= (this.bits[i] ?? fill) << (7 - (i & 7));
    return out;
  }
}

export interface FlacOptions {
  /** The samples of the one frame: 1 to 4096. */
  samples?: number[];
  sync?: number;
  rateCode?: number;
  channels?: number;
  depth?: number;
  reserved?: number;
  frameNumber?: number[];
  sizeCode?: number;
  /** Writes the subframe. Default: a verbatim subframe of `samples`. */
  subframe?: (bits: BitWriter) => void;
  fill?: number;
  streamRate?: number;
  streamChannels?: number;
  streamDepth?: number;
  total?: number;
  blockSize?: number;
  frameSizeDelta?: number;
  md5?: Buffer;
  vendor?: string;
  comments?: string[];
  blocks?: Buffer[];
  headerCrc?: number;
  frameCrc?: number;
}

export const SAMPLES = [3, -1, 4, -1, 5, -9, 2, -6, 5, -3, 5, -8, 9, -7, 9, -3];

const le32 = (value: number) => {
  const out = Buffer.alloc(4);
  out.writeUInt32LE(value);
  return out;
};

/** A FLAC file with one mono frame, correct in all that `options` does not change. */
export function makeFlac(options: FlacOptions = {}): Buffer {
  const samples = options.samples ?? SAMPLES;
  const header = new BitWriter()
    .put(options.sync ?? 0xfff8, 16)
    .put(options.sizeCode ?? 6, 4)
    .put(options.rateCode ?? 9, 4)
    .put(options.channels ?? 0, 4)
    .put(options.depth ?? 4, 3)
    .put(options.reserved ?? 0, 1);
  for (const byte of options.frameNumber ?? [0]) header.put(byte, 8);
  if ((options.sizeCode ?? 6) === 6) header.put(samples.length - 1, 8);
  const head = header.bytes();
  const body = new BitWriter();
  if (options.subframe) options.subframe(body);
  else {
    body.put(0, 1).put(1, 6).put(0, 1);
    for (const value of samples) body.put(value & 0xffff, 16);
  }
  let frame = Buffer.concat([
    head,
    Buffer.from([options.headerCrc ?? crc8(head)]),
    body.bytes(options.fill),
  ]);
  const crc = options.frameCrc ?? crc16(frame);
  frame = Buffer.concat([frame, Buffer.from([crc >> 8, crc & 0xff])]);

  const pcm = Buffer.alloc(samples.length * 2);
  samples.forEach((value, i) => pcm.writeInt16LE(value, i * 2));
  const info = Buffer.alloc(34);
  info.writeUInt16BE(options.blockSize ?? 4096, 0);
  info.writeUInt16BE(options.blockSize ?? 4096, 2);
  info.writeUIntBE(frame.length + (options.frameSizeDelta ?? 0), 4, 3);
  info.writeUIntBE(frame.length, 7, 3);
  info.writeBigUInt64BE(
    (BigInt(options.streamRate ?? 44100) << 44n) |
      (BigInt(options.streamChannels ?? 0) << 41n) |
      (BigInt(options.streamDepth ?? 15) << 36n) |
      BigInt(options.total ?? samples.length),
    10,
  );
  (options.md5 ?? createHash('md5').update(pcm).digest()).copy(info, 18);
  const vendor = Buffer.from(options.vendor ?? 'reference libFLAC 1.4.3 20230623');
  const comments = options.comments ?? [];
  const comment = Buffer.concat([
    le32(vendor.length),
    vendor,
    le32(comments.length),
    ...comments.flatMap((text) => [le32(Buffer.byteLength(text)), Buffer.from(text)]),
  ]);
  const block = (type: number, data: Buffer, last: boolean) => {
    const head4 = Buffer.alloc(4);
    head4.writeUInt32BE(data.length);
    head4[0] = type | (last ? 0x80 : 0);
    return Buffer.concat([head4, data]);
  };
  const extra = options.blocks ?? [];
  return Buffer.concat([
    Buffer.from('fLaC'),
    block(0, info, false),
    block(4, comment, extra.length === 0),
    ...extra,
    frame,
  ]);
}

// ---------------------------------------------------------------- WebM

export interface Node {
  id: string;
  data: Buffer;
}

function vintAt(data: Buffer, at: number): [number, number] {
  const length = Math.clz32(data[at]!) - 23;
  let value = data[at]! & (0xff >> length);
  for (let i = 1; i < length; i++) value = value * 256 + data[at + i]!;
  return [value, length];
}

/** The elements inside `data`. */
export function elements(data: Buffer): Node[] {
  const out: Node[] = [];
  for (let at = 0; at < data.length;) {
    const idLength = Math.clz32(data[at]!) - 23;
    const id = data.toString('hex', at, at + idLength);
    const [size, sizeLength] = vintAt(data, at + idLength);
    const start = at + idLength + sizeLength;
    out.push({ id, data: data.subarray(start, start + size) });
    at = start + size;
  }
  return out;
}

export function size(value: number, length = 8): Buffer {
  const out = Buffer.alloc(length);
  for (let i = length - 1, rest = value; i >= 0; i--, rest = Math.floor(rest / 256))
    out[i] = rest % 256;
  out[0]! |= 0x80 >> (length - 1);
  return out;
}

const short = (value: number) => {
  let length = 1;
  while (value >= 2 ** (7 * length) - 1) length++;
  return size(value, length);
};

export const node = ({ id, data }: Node, sizeLength?: number): Buffer =>
  Buffer.concat([
    Buffer.from(id, 'hex'),
    sizeLength ? size(data.length, sizeLength) : short(data.length),
    data,
  ]);

export const nodes = (list: Node[]): Buffer => Buffer.concat(list.map((n) => node(n)));

/** The file with another content of the Segment, and the right Segment size. */
export function withSegment(data: Buffer, change: (segment: Buffer) => Buffer): Buffer {
  const [header, segment] = elements(data);
  return Buffer.concat([
    data.subarray(0, header!.data.length + 5),
    node({ id: segment!.id, data: change(Buffer.from(segment!.data)) }, 8),
  ]);
}

/** The file with a change to the children of its first cluster. */
export function withCluster(data: Buffer, change: (children: Node[]) => Node[]): Buffer {
  return withSegment(data, (segment) => {
    const list = elements(segment);
    const cluster = list.find((n) => n.id === '1f43b675')!;
    cluster.data = nodes(change(elements(cluster.data)));
    // The SeekHead, the Void and the TrackEntry keep their 8-byte sizes where they had them.
    return Buffer.concat(list.map((n) => node(n, n.id === 'ec' ? 8 : undefined)));
  });
}

/** The offset of each byte of an Opus packet in the file: the audio data itself. */
export function packetData(data: Buffer): Set<number> {
  const out = new Set<number>();
  const add = (block: Buffer) => {
    const start = block.byteOffset - data.byteOffset;
    for (let i = 4; i < block.length; i++) out.add(start + i);
  };
  const segment = elements(data)[1]!;
  for (const cluster of elements(segment.data).filter((n) => n.id === '1f43b675'))
    for (const child of elements(cluster.data)) {
      if (child.id === 'a3') add(child.data);
      if (child.id === 'a0') add(elements(child.data)[0]!.data);
    }
  return out;
}
