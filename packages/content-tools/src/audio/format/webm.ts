/**
 * The strict check of a WebM rendition, profile `webm-opus-32k-v1` (RFC 8794, RFC 9559, the WebM
 * container guidelines, RFC 6716 and RFC 7845).
 *
 * The profile is what `tools/tts` writes: the ffmpeg muxer with `-map_metadata -1` and `bitexact`.
 * In that output, the Opus packets and the discard padding of the last packet determine each other
 * byte. So the check reads the packets, builds the one file that the muxer writes for them, and
 * compares it with the input. Nothing else can differ: no padding, tag, attachment, unknown
 * element, other size form or byte after the end.
 */
import { check, MAX_SECONDS } from './error.ts';

const MAX_BYTES = 1024 * 1024;
/** 20 ms at 48 kHz: the frame duration of libopus. */
const FRAME = 960;
/**
 * The caps of the profile. libopus at 32 kbit/s writes packets of 185 bytes at most, and 169 bytes
 * on average, for the loudest noise.
 */
const MAX_PACKET = 400;
const MAX_AVERAGE_PACKET = 240;
/** The master of MAX_SECONDS and the pre-skip. */
const MAX_PACKETS = MAX_SECONDS * 50 + 1;
/** The longest cluster in ms: the default limit of the muxer. */
const CLUSTER_MS = 5000;
/** RFC 6716 section 3.1: the TOC configurations with a frame of 20 ms. */
const CONFIGS_20_MS = new Set([1, 5, 9, 13, 15, 19, 23, 27, 31]);
/** SeekHead and Void together. The muxer reserves this room. */
const RESERVED = 161;

const ID = {
  segment: '18538067',
  seekHead: '114d9b74',
  seek: '4dbb',
  seekId: '53ab',
  seekPosition: '53ac',
  void: 'ec',
  info: '1549a966',
  tracks: '1654ae6b',
  tags: '1254c367',
  cluster: '1f43b675',
  timestamp: 'e7',
  simpleBlock: 'a3',
  blockGroup: 'a0',
  block: 'a1',
  blockDuration: '9b',
  discardPadding: '75a2',
  cues: '1c53bb6b',
  cuePoint: 'bb',
  cueTime: 'b3',
  cueTrackPositions: 'b7',
  cueTrack: 'f7',
  cueClusterPosition: 'f1',
  cueRelativePosition: 'f0',
} as const;

const hex = (text: string) => Buffer.from(text, 'hex');

/** A size as an EBML variable-size integer: the shortest form, or `length` bytes (RFC 8794 4). */
function vint(value: number, length?: number): Buffer {
  let bytes = length ?? 1;
  if (length === undefined) while (value >= 2 ** (7 * bytes) - 1) bytes++;
  const out = Buffer.alloc(bytes);
  let rest = value;
  for (let i = bytes - 1; i >= 0; i--, rest = Math.floor(rest / 256)) out[i] = rest % 256;
  out[0]! |= 0x80 >> (bytes - 1);
  return out;
}

function element(id: string, data: Buffer, sizeLength?: number): Buffer {
  return Buffer.concat([hex(id), vint(data.length, sizeLength), data]);
}

const group = (id: string, ...children: Buffer[]) => element(id, Buffer.concat(children));

/** The shortest big-endian bytes of an unsigned number. */
function bigEndian(value: number): Buffer {
  const out: number[] = [];
  let rest = value;
  do {
    out.unshift(rest % 256);
    rest = Math.floor(rest / 256);
  } while (rest > 0);
  return Buffer.from(out);
}

/** An unsigned integer element in its shortest form. */
const uint = (id: string, value: number) => element(id, bigEndian(value));

/** A positive signed integer element in its shortest form: a set high bit needs a 0 byte. */
function int(id: string, value: number): Buffer {
  const bytes = bigEndian(value);
  return element(id, bytes[0]! & 0x80 ? Buffer.concat([Buffer.alloc(1), bytes]) : bytes);
}

const HEADER = hex('1a45dfa39f4286810142f7810142f2810442f381084282847765626d42878104' + '42858102');

/** One audio track: Opus, mono, 48 kHz, with the OpusHead of RFC 7845 section 5.1 (pre-skip 312). */
const TRACKS = group(
  ID.tracks,
  element(
    'ae',
    hex(
      'd78101' + // TrackNumber 1
        '73c5880000000000000001' + // TrackUID 1
        '9c8100' + // FlagLacing 0
        '22b59c83756e64' + // Language "und"
        '888100' + // FlagDefault 0
        '8686415f4f505553' + // CodecID "A_OPUS"
        '56aa83632ea0' + // CodecDelay 6.5 ms
        '56bb8404c4b400' + // SeekPreRoll 80 ms
        '838102' + // TrackType audio
        '23e3838401312d00' + // DefaultDuration 20 ms
        'e1919f8101b58840e770000000000062648110' + // 1 channel, 48000 Hz, 16 bits
        '55ee8100' + // MaxBlockAdditionID 0
        '63a2934f707573486561640101380180bb0000000000', // OpusHead
    ),
    8,
  ),
);

const INFO_START = hex('2ad7b1830f4240' + '4d80844c617666' + '5741844c617666');

function info(duration: number): Buffer {
  const value = Buffer.alloc(8);
  value.writeDoubleBE(duration);
  return group(ID.info, INFO_START, element('4489', value));
}

/** The two tags that the muxer adds: the encoder name and the duration. */
function tags(duration: number): Buffer {
  const two = (value: number) => String(value).padStart(2, '0');
  const time = `${two(Math.floor(duration / 3_600_000))}:${two(Math.floor(duration / 60_000) % 60)}:${two(Math.floor(duration / 1000) % 60)}.${String(duration % 1000).padStart(3, '0')}000000`;
  const simple = (name: string, value: string) =>
    group('67c8', element('45a3', Buffer.from(name)), element('4487', Buffer.from(value)));
  return group(
    ID.tags,
    group(
      '7373',
      group('63c0', hex('63c5880000000000000001')),
      simple('ENCODER', 'Lavc libopus'),
      simple('DURATION', `${time}\0`),
    ),
  );
}

/** The block time in ms. Block 0 is at 0; the pre-skip moves each later one by 1 ms. */
const timeOf = (index: number) => (index === 0 ? 0 : index * 20 + 1);
const nanoseconds = (samples: number) => Math.round((samples * 1e9) / 48_000);
/**
 * The length in ms of a last block with `discard` samples removed. A length that rounds to 0 ms is
 * the default of 20 ms for the muxer.
 */
const lastLength = (discard: number) => Math.round((FRAME - discard) / 48) || 20;

interface Packets {
  packets: Buffer[];
  /** The samples that the decoder drops at the end of the last packet. */
  discard: number;
}

const durationOf = ({ packets, discard }: Packets) =>
  timeOf(packets.length - 1) + lastLength(discard);

interface Element {
  id: string;
  data: Buffer;
  /** The offset of the next element. */
  end: number;
}

/** One element inside `data`. Its size must be known and must end inside its parent. */
function readElement(data: Buffer, at: number): Element {
  const varLength = (first: number) => Math.clz32(first) - 23;
  check(at < data.length, 'truncated element');
  const idLength = varLength(data[at]!);
  check(idLength >= 1 && idLength <= 4 && at + idLength < data.length, 'bad element ID');
  const id = data.toString('hex', at, at + idLength);
  const sizeAt = at + idLength;
  const sizeLength = varLength(data[sizeAt]!);
  check(sizeLength >= 1 && sizeLength <= 8 && sizeAt + sizeLength <= data.length, 'bad size');
  let size = data[sizeAt]! & (0xff >> sizeLength);
  let unknown = size === 0xff >> sizeLength;
  for (let i = 1; i < sizeLength; i++) {
    size = size * 256 + data[sizeAt + i]!;
    unknown &&= data[sizeAt + i] === 0xff;
  }
  check(!unknown, 'unknown-size elements are not in the profile');
  const start = sizeAt + sizeLength;
  check(size <= data.length - start, 'an element is larger than its parent');
  return { id, data: data.subarray(start, start + size), end: start + size };
}

function opusPacket(packet: Buffer): Buffer {
  // TOC byte and one frame (RFC 6716 sections 3.1 and 3.2.1).
  check(packet.length >= 2 && packet.length <= MAX_PACKET, 'wrong Opus packet length');
  const toc = packet[0]!;
  check((toc & 4) === 0, 'a stereo Opus packet');
  // Code 0 is one frame. So a packet has no padding and no frame length table.
  check((toc & 3) === 0, 'an Opus packet must hold one frame, with no padding');
  check(CONFIGS_20_MS.has(toc >> 3), 'an Opus packet must hold 20 ms');
  return packet;
}

/** The packets of the clusters. It does not check the rest: the comparison does that. */
function readPackets(data: Buffer): Packets {
  const packets: Buffer[] = [];
  let discard = 0;
  const block = (body: Buffer) => {
    check(body.length >= 4 && body[0] === 0x81, 'a block of another track');
    check(packets.length < MAX_PACKETS, 'the audio is too long');
    packets.push(opusPacket(body.subarray(4)));
  };
  for (let at = 0; at < data.length;) {
    const cluster = readElement(data, at);
    if (cluster.id !== ID.cluster) break;
    at = cluster.end;
    for (let inner = 0; inner < cluster.data.length;) {
      const child = readElement(cluster.data, inner);
      inner = child.end;
      if (child.id === ID.timestamp) continue;
      check(discard === 0, 'a block follows the discard padding');
      if (child.id === ID.simpleBlock) block(child.data);
      else {
        check(child.id === ID.blockGroup, `unknown element ${child.id} in a cluster`);
        const first = readElement(child.data, 0);
        check(first.id === ID.block, 'a block group must start with its block');
        block(first.data);
        let padding = readElement(child.data, first.end);
        if (padding.id === ID.blockDuration) padding = readElement(child.data, padding.end);
        check(
          padding.id === ID.discardPadding && padding.data.length >= 1 && padding.data.length <= 4,
          'a block group needs a discard padding',
        );
        const value = padding.data.readUIntBE(0, padding.data.length);
        discard = Math.round((value * 48_000) / 1e9);
        check(discard >= 1 && discard < FRAME, 'discard padding out of range');
      }
    }
  }
  check(packets.length > 0, 'no audio block');
  const total = packets.reduce((sum, packet) => sum + packet.length, 0);
  check(total <= packets.length * MAX_AVERAGE_PACKET, 'the average bitrate is too high');
  return { packets, discard };
}

/** The clusters and the cues that the muxer writes, from `base` bytes into the segment. */
function clusters({ packets, discard }: Packets, base: number) {
  const out: Buffer[] = [];
  const points: Buffer[] = [];
  let at = base;
  // A block starts a new cluster if it ends more than 5 s after the start of this one. The last
  // block never does: the muxer keeps it in the open cluster.
  const fits = (index: number, start: number) =>
    index === packets.length - 1 || timeOf(index) + 20 - start <= CLUSTER_MS;
  for (let first = 0; first < packets.length;) {
    let next = first + 1;
    while (next < packets.length && fits(next, timeOf(first))) next++;
    const time = timeOf(first);
    const stamp = uint(ID.timestamp, time);
    const blocks = packets.slice(first, next).map((packet, i) => {
      const index = first + i;
      const last = index === packets.length - 1 && discard > 0;
      const head = Buffer.from([0x81, 0, 0, last ? 0 : 0x80]);
      head.writeInt16BE(timeOf(index) - time, 1);
      const body = Buffer.concat([head, packet]);
      if (!last) return element(ID.simpleBlock, body);
      const length = lastLength(discard);
      return group(
        ID.blockGroup,
        element(ID.block, body),
        // The muxer writes no duration if it is the default of the track.
        length === 20 ? Buffer.alloc(0) : uint(ID.blockDuration, length),
        int(ID.discardPadding, nanoseconds(discard)),
      );
    });
    const cluster = group(ID.cluster, stamp, ...blocks);
    points.push(
      group(
        ID.cuePoint,
        uint(ID.cueTime, time),
        group(
          ID.cueTrackPositions,
          uint(ID.cueTrack, 1),
          uint(ID.cueClusterPosition, at),
          uint(ID.cueRelativePosition, stamp.length),
        ),
      ),
    );
    out.push(cluster);
    at += cluster.length;
    first = next;
  }
  return { clusters: Buffer.concat(out), cues: group(ID.cues, ...points), at };
}

/** The sections of the only file that the profile allows for these packets. */
function canonical(audio: Packets): [string, Buffer][] {
  const duration = durationOf(audio);
  const information = info(duration);
  const tagSection = tags(duration);
  const tracksAt = RESERVED + information.length;
  const tagsAt = tracksAt + TRACKS.length;
  const clustersAt = tagsAt + tagSection.length;
  const body = clusters(audio, clustersAt);
  const seek = (id: string, position: number) =>
    group(ID.seek, element(ID.seekId, hex(id)), uint(ID.seekPosition, position));
  const seekHead = group(
    ID.seekHead,
    seek(ID.info, RESERVED),
    seek(ID.tracks, tracksAt),
    seek(ID.tags, tagsAt),
    seek(ID.cues, body.at),
  );
  // A Void element with an 8-byte size has 9 bytes of header.
  const voidElement = element(ID.void, Buffer.alloc(RESERVED - seekHead.length - 9), 8);
  const sections: [string, Buffer][] = [
    ['seek head', seekHead],
    ['void', voidElement],
    ['segment information', information],
    ['tracks', TRACKS],
    ['tags', tagSection],
    ['clusters', body.clusters],
    ['cues', body.cues],
  ];
  const size = sections.reduce((sum, [, bytes]) => sum + bytes.length, 0);
  const segment = Buffer.concat([hex(ID.segment), vint(size, 8)]);
  return [['EBML header', HEADER], ['segment header', segment], ...sections];
}

export interface WebmInfo {
  /** The duration that the file states, in ms. */
  durationMs: number;
  packets: number;
}

export function checkWebm(data: Buffer): WebmInfo {
  check(data.length <= MAX_BYTES, 'the file is too large');
  check(data.subarray(0, HEADER.length).equals(HEADER), 'the EBML header differs from the profile');
  const segment = readElement(data, HEADER.length);
  check(segment.id === ID.segment, 'the Segment element is missing');
  check(segment.end === data.length, 'bytes follow the Segment element');
  let at = 0;
  let found = readElement(segment.data, at);
  // Skip to the first cluster. Each step goes forward, so the loop ends.
  while (found.id !== ID.cluster) {
    at = found.end;
    check(at < segment.data.length, 'no audio block');
    found = readElement(segment.data, at);
  }
  const audio = readPackets(segment.data.subarray(at));
  let offset = 0;
  for (const [name, bytes] of canonical(audio)) {
    check(
      data.subarray(offset, offset + bytes.length).equals(bytes),
      `the ${name} differs from the profile`,
    );
    offset += bytes.length;
  }
  check(offset === data.length, 'bytes follow the cues');
  return { durationMs: durationOf(audio), packets: audio.packets.length };
}
