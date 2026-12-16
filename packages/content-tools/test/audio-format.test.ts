import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { crc16, crc8, checkFlac } from '../src/audio/format/flac.ts';
import { checkFormat, extensionOf, FormatError, profileOfName } from '../src/audio/format/index.ts';
import { checkWebm } from '../src/audio/format/webm.ts';
import {
  BitWriter,
  edit,
  elements,
  flac,
  makeFlac,
  mutate,
  NAMES,
  node,
  packetData,
  random,
  SAMPLES,
  size,
  webm,
  withCluster,
  withSegment,
} from './audio-format-helpers.ts';
import type { FlacOptions, Node } from './audio-format-helpers.ts';

const FLAC = 'flac-16-v1';
const WEBM = 'webm-opus-32k-v1';

/** It accepts the file or throws a `FormatError`: never another error. */
function accepts(data: Buffer, profile: string): boolean {
  try {
    checkFormat(data, profile);
    return true;
  } catch (error) {
    assert.ok(error instanceof FormatError, `${(error as Error).stack}`);
    return false;
  }
}

const rejects = (data: Buffer, profile: string, problem: RegExp) =>
  assert.throws(
    () => checkFormat(data, profile),
    (error) => error instanceof FormatError && problem.test(error.message),
    `expected ${problem}`,
  );

describe('the output of the pinned encoders', () => {
  for (const name of NAMES)
    test(name, () => {
      const master = checkFlac(flac(name));
      const rendition = checkWebm(webm(name));
      const masterMs = (master.samples * 1000) / master.sampleRate;
      assert.ok(Math.abs(rendition.durationMs - masterMs) <= 30);
    });

  test('the last block stays in the open cluster, also if it ends after 5 s', () => {
    const clusters = elements(elements(webm('lastOver'))[1]!.data).filter(
      (n) => n.id === '1f43b675',
    );
    assert.equal(clusters.length, 1);
    assert.equal(elements(clusters[0]!.data).length, 251); // The time and 250 blocks of 20 ms.
  });

  test('a cluster lasts 5 s at most, and each form of the last block occurs', () => {
    const segment = (name: string) => elements(elements(webm(name))[1]!.data);
    assert.equal(segment('clusters').filter((n) => n.id === '1f43b675').length, 3);
    const last = (name: string) =>
      elements(segment(name).findLast((n) => n.id === '1f43b675')!.data).at(-1)!;
    assert.equal(last('exactEnd').id, 'a3');
    // A discard that leaves less than 1 ms: no BlockDuration.
    assert.deepEqual(
      elements(last('shortEnd').data).map((n) => n.id),
      ['a1', '75a2'],
    );
    assert.deepEqual(
      elements(last('tone').data).map((n) => n.id),
      ['a1', '9b', '75a2'],
    );
  });

  test('the check does not change the bytes', () => {
    for (const [data, profile] of [
      [flac('tone'), FLAC],
      [webm('tone'), WEBM],
    ] as const) {
      const before = Buffer.from(data);
      checkFormat(data, profile);
      assert.deepEqual(data, before);
    }
  });

  test('a profile is named: the extension and the profile of a name', () => {
    assert.equal(extensionOf(FLAC), 'flac');
    assert.equal(profileOfName(`${'a'.repeat(64)}.webm`), WEBM);
    for (const bad of ['flac-24-v1', 'toString', '__proto__'])
      assert.throws(() => checkFormat(flac('tone'), bad), /no format check for the profile/);
    assert.throws(() => profileOfName('a.ogg'), /no one profile/);
    assert.ok(!accepts(flac('tone'), WEBM));
    assert.ok(!accepts(webm('tone'), FLAC));
  });
});

describe('truncated and longer files', () => {
  for (const [kind, load, profile] of [
    ['FLAC', flac, FLAC],
    ['WebM', webm, WEBM],
  ] as const) {
    test(`${kind}: every truncation fails`, () => {
      for (const name of ['noise', 'quiet', 'tone', 'clusters']) {
        const data = load(name);
        for (let length = 0; length < data.length; length++)
          if (accepts(data.subarray(0, length), profile)) assert.fail(`${name} at ${length}`);
      }
    });

    test(`${kind}: bytes after the end fail`, () => {
      for (const name of NAMES) {
        const data = load(name);
        for (const tail of [Buffer.from([0]), Buffer.from('hidden data'), data])
          assert.ok(!accepts(Buffer.concat([data, tail]), profile), name);
      }
    });
  }
});

describe('bit flips and random changes', () => {
  test('FLAC: each flip of each bit fails', () => {
    for (const name of ['noise', 'quiet'])
      for (let bit = 0; bit < flac(name).length * 8; bit++)
        if (
          accepts(
            edit(flac(name), (c) => void (c[bit >> 3]! ^= 1 << (bit & 7))),
            FLAC,
          )
        )
          assert.fail(`${name} bit ${bit}`);
  });

  test('WebM: a flip passes only inside an Opus packet', () => {
    for (const name of ['noise', 'tone', 'shortEnd']) {
      const data = webm(name);
      const audio = packetData(data);
      for (let bit = 0; bit < data.length * 8; bit++)
        if (
          accepts(
            edit(data, (c) => void (c[bit >> 3]! ^= 1 << (bit & 7))),
            WEBM,
          )
        )
          assert.ok(audio.has(bit >> 3), `${name} byte ${bit >> 3}`);
    }
  });

  for (const [kind, load, profile] of [
    ['FLAC', flac, FLAC],
    ['WebM', webm, WEBM],
  ] as const)
    test(`${kind}: seeded changes end in a pass or a FormatError`, () => {
      const next = random(20261216);
      for (const name of NAMES.filter((n) => n !== 'clusters'))
        for (let i = 0; i < 1500; i++) accepts(mutate(load(name), next), profile);
    });

  test('FLAC: seeded changes inside a frame with right CRCs end in a pass or a FormatError', () => {
    const next = random(7);
    const data = flac('noise');
    const start = 86; // 42 bytes of fLaC and STREAMINFO, and the 44 of the comment block.
    assert.equal(data.readUInt16BE(start), 0xfff8);
    const headerCrc = start + 7; // A 16-bit block size follows the frame number.
    assert.equal(data[headerCrc], crc8(data.subarray(start, headerCrc)));
    for (let i = 0; i < 20000; i++) {
      const copy = Buffer.from(data);
      for (let changes = 1 + next(4); changes > 0; changes--)
        copy[headerCrc + 1 + next(copy.length - headerCrc - 3)] = next(256);
      copy.writeUInt16BE(crc16(copy.subarray(start, copy.length - 2)), copy.length - 2);
      accepts(copy, FLAC);
    }
  });
});

describe('each rule of the FLAC profile', () => {
  test('the builder of the tests makes a good file', () => {
    checkFormat(makeFlac(), FLAC);
  });

  const lpc =
    (precision: number, shift: number, method = 0, partitionOrder = 0, parameter = 4) =>
    (bits: BitWriter) => {
      bits.put(0, 1).put(32, 6).put(0, 1).put(SAMPLES[0]!, 16);
      bits
        .put(precision - 1, 4)
        .put(shift, 5)
        .put(0, precision);
      bits
        .put(method, 2)
        .put(partitionOrder, 4)
        .put(parameter, 4 + method);
    };
  const fixed0 =
    (method: number, parameter: number, partitionOrder = 0) =>
    (bits: BitWriter) => {
      bits.put(0, 1).put(8, 6).put(0, 1);
      bits.put(method, 2).put(partitionOrder, 4);
      const partitions = 1 << partitionOrder;
      for (let p = 0; p < partitions; p++) {
        bits.put(parameter, 4 + method);
        const from = (SAMPLES.length / partitions) * p;
        for (const value of SAMPLES.slice(from, from + SAMPLES.length / partitions)) {
          const folded = value >= 0 ? value * 2 : -value * 2 - 1;
          bits.unary(folded >> parameter).put(folded % 2 ** parameter, parameter);
        }
      }
    };

  test('a predicted subframe and two partitions pass', () => {
    checkFormat(makeFlac({ subframe: fixed0(0, 3) }), FLAC);
    checkFormat(makeFlac({ subframe: fixed0(0, 3, 2) }), FLAC);
  });

  const padding = Buffer.from([0x81, 0, 0, 4, 1, 2, 3, 4]);
  const cases: [string, FlacOptions, RegExp][] = [
    ['block size of the stream', { blockSize: 4608 }, /wrong block size/],
    ['sample rate not listed', { streamRate: 96000 }, /sample rate not in the profile/],
    ['two channels', { streamChannels: 1 }, /must be mono/],
    ['24 bits', { streamDepth: 23 }, /16 bits per sample/],
    ['unknown total', { total: 0 }, /wrong total sample count/],
    ['huge total', { total: 2 ** 36 - 1 }, /wrong total sample count/],
    ['another vendor string', { vendor: 'x'.repeat(32) }, /VORBIS_COMMENT/],
    ['a longer vendor string', { vendor: 'x'.repeat(40) }, /VORBIS_COMMENT/],
    ['a comment', { comments: ['TITLE=hidden text'] }, /VORBIS_COMMENT/],
    ['a padding block', { blocks: [padding] }, /VORBIS_COMMENT/],
    ['variable block size', { sync: 0xfff9 }, /blocking strategy/],
    ['another frame rate', { rateCode: 10 }, /wrong sample rate in a frame/],
    ['a stereo frame', { channels: 1 }, /frame must be mono/],
    ['another frame depth', { depth: 6 }, /frame must have 16 bits/],
    ['the reserved header bit', { reserved: 1 }, /reserved header bit/],
    ['a wrong frame number', { frameNumber: [1] }, /wrong frame number/],
    ['a long frame number', { frameNumber: [0xc0, 0x80] }, /shortest form/],
    ['a bad frame number', { frameNumber: [0xff] }, /bad frame number/],
    ['another block size code', { sizeCode: 7 }, /wrong block size code/],
    ['a wrong header CRC', { headerCrc: 0 }, /frame header CRC/],
    ['a wrong frame CRC', { frameCrc: 0 }, /wrong frame CRC/],
    ['wrong frame sizes', { frameSizeDelta: -1 }, /wrong frame sizes/],
    ['a wrong MD5', { md5: Buffer.alloc(16) }, /wrong MD5/],
    ['the subframe pad bit', { subframe: (b) => b.put(1, 1).put(1, 6).put(0, 1) }, /padding bit/],
    ['a reserved subframe', { subframe: (b) => b.put(0, 1).put(2, 6).put(0, 1) }, /reserved sub/],
    ['a high LPC order', { subframe: (b) => b.put(0, 1).put(40, 6).put(0, 1) }, /LPC order/],
    ['precision 1111', { subframe: lpc(16, 0) }, /forbidden coefficient precision/],
    ['a negative shift', { subframe: lpc(5, 0b11111) }, /shift is negative/],
    ['reserved residual coding', { subframe: fixed0(2, 3) }, /reserved residual/],
    ['an unneeded 5-bit parameter', { subframe: fixed0(1, 3) }, /larger than needed/],
    ['an escaped partition', { subframe: lpc(5, 0, 0, 0, 15) }, /escaped partitions/],
    ['a high partition order', { subframe: lpc(5, 0, 0, 7) }, /partition order is too high/],
    ['a partition that does not fit', { subframe: lpc(5, 0, 0, 4) }, /does not fit the block/],
    [
      'a block shorter than the order',
      { samples: [1], subframe: (b) => b.put(0, 1).put(10, 6).put(0, 1) },
      /predictor order does not fit/,
    ],
    [
      'an endless unary code',
      { subframe: (b) => b.put(0, 1).put(8, 6).put(0, 1).put(0, 2).put(0, 4).put(0, 4) },
      /truncated frame|unary/,
    ],
    [
      'a sample out of range',
      {
        samples: [32767, 32767],
        subframe: (b) => {
          // Fixed order 1: the second sample is 32767 + 1.
          b.put(0, 1).put(9, 6).put(0, 1).put(32767, 16).put(0, 2).put(0, 4).put(0, 4).unary(2);
        },
      },
      /sample is out of range/,
    ],
    [
      'unstated wasted bits',
      { samples: [2, 4], subframe: (b) => b.put(0, 1).put(1, 6).put(0, 1).put(2, 16).put(4, 16) },
      /wasted bits/,
    ],
    ['non-zero alignment bits', { fill: 1, subframe: fixed0(0, 4) }, /non-zero padding bits/],
  ];
  for (const [name, options, problem] of cases)
    test(name, () => rejects(makeFlac(options), FLAC, problem));

  test('the caps: the duration, the size of a frame and of the file', () => {
    // The total of STREAMINFO is one sample over 35 s. The padding lets that many frames fit.
    const long = Buffer.concat([flac('tone'), Buffer.alloc(4000)]);
    const packed = long.readBigUInt64BE(18);
    long.writeBigUInt64BE((packed & ~0xfffffffffn) | BigInt(35 * 44100 + 1), 18);
    rejects(long, FLAC, /too long/);
    // A Rice parameter of 0 for large values: a frame far over 16 bits for each sample.
    const large = (bits: BitWriter) => {
      bits.put(0, 1).put(8, 6).put(0, 1).put(0, 2).put(0, 4).put(0, 4);
      for (let i = 0; i < SAMPLES.length; i++) bits.unary(4001);
    };
    const samples = SAMPLES.map(() => -2001);
    rejects(makeFlac({ samples, subframe: large }), FLAC, /a frame is too large/);
    rejects(Buffer.alloc(4 * 1024 * 1024 + 1), FLAC, /too large/);
  });

  test('a file that is not FLAC, and a second STREAMINFO length', () => {
    rejects(
      edit(makeFlac(), (c) => void (c[0] = 0)),
      FLAC,
      /not a FLAC file/,
    );
    rejects(
      edit(makeFlac(), (c) => void (c[7] = 35)),
      FLAC,
      /STREAMINFO block of 34/,
    );
  });
});

describe('each rule of the WebM profile', () => {
  const tone = webm('tone');
  const bad = (change: (segment: Buffer) => Buffer, problem: RegExp) =>
    rejects(withSegment(tone, change), WEBM, problem);
  /** Change the data of one element of the segment. Its size stays. */
  const inside = (id: string, from: string, to: string, problem: RegExp) =>
    bad((segment) => {
      const found = elements(segment).find((n) => n.id === id)!;
      const start = found.data.byteOffset - segment.byteOffset;
      const at = segment.indexOf(Buffer.from(from, 'hex'), start);
      assert.ok(at >= start && at < start + found.data.length, `${from} is not in ${id}`);
      Buffer.from(to, 'hex').copy(segment, at);
      return segment;
    }, problem);
  const append = (extra: Node) => (segment: Buffer) => Buffer.concat([segment, node(extra)]);

  test('the builders of the tests keep a good file', () => {
    checkFormat(
      withSegment(tone, (s) => s),
      WEBM,
    );
    checkFormat(
      withCluster(tone, (c) => c),
      WEBM,
    );
  });

  test('the EBML header and the Segment', () => {
    rejects(
      edit(tone, (c) => void (c[24] = 0x6d)),
      WEBM,
      /EBML header/,
    );
    rejects(Buffer.concat([tone.subarray(0, 36), Buffer.from([0xec, 0x80])]), WEBM, /Segment/);
    const unknown = edit(tone, (c) => void Buffer.from('01ffffffffffffff', 'hex').copy(c, 40));
    rejects(unknown, WEBM, /unknown-size/);
    const huge = edit(tone, (c) => void size(2 ** 52).copy(c, 40));
    rejects(huge, WEBM, /larger than its parent/);
    rejects(Buffer.alloc(1024 * 1024 + 1), WEBM, /too large/);
  });

  test('no attachment, extra tag, Void or other element', () => {
    for (const id of ['1941a469', 'ec', '1254c367', '1043a770', '1c53bb6b'])
      bad(append({ id, data: Buffer.from('hidden') }), /bytes follow the cues|differs/);
  });

  test('the seek head, the void, the information, the track and the tags', () => {
    inside('114d9b74', '53ac81a1', '53ac81a2', /seek head differs/);
    inside('ec', '0000000000000000', '68696464656e2121', /void differs/);
    inside('1549a966', '4d80844c617666', '4d80844c617667', /segment information differs/);
    inside('1549a966', '2ad7b1830f4240', '2ad7b1830f4241', /segment information differs/);
    inside('1654ae6b', '415f4f505553', '415f464c4143', /tracks differs/); // Another codec.
    inside('1654ae6b', '9f8101', '9f8102', /tracks differs/); // Two channels.
    inside('1654ae6b', '4f7075734865616401013801', '4f7075734865616401010000', /tracks/);
    inside('1254c367', '4c617663206c69626f707573', '736563726574206d65737361', /tags differs/);
    inside('1c53bb6b', 'f78101', 'f78102', /cues differs/);
  });

  test('a second track entry fails', () => {
    bad((segment) => {
      const list = elements(segment);
      const tracks = list.find((n) => n.id === '1654ae6b')!;
      tracks.data = Buffer.concat([tracks.data, tracks.data]);
      return Buffer.concat(list.map((n) => node(n, n.id === 'ec' ? 8 : undefined)));
    }, /differs/);
  });

  const block = (edit4: (data: Buffer) => Buffer, problem: RegExp) =>
    rejects(
      withCluster(tone, (children) =>
        children.map((n, i) => (i === 1 ? { id: n.id, data: edit4(Buffer.from(n.data)) } : n)),
      ),
      WEBM,
      problem,
    );
  const byte = (at: number, value: number) => (data: Buffer) => {
    data[at] = value;
    return data;
  };

  test('each Opus packet holds one mono frame of 20 ms, with no padding', () => {
    const toc = webm('tone')[tone.indexOf(Buffer.from('81000080', 'hex')) + 4]!;
    block(byte(4, toc | 4), /stereo/);
    for (const code of [1, 2, 3]) block(byte(4, toc | code), /one frame, with no padding/);
    block(byte(4, 0x00), /must hold 20 ms/);
    block((data) => data.subarray(0, 5), /packet length/);
    block((data) => Buffer.concat([data, Buffer.alloc(400)]), /packet length/);
  });

  test('the caps: the average bitrate and the duration', () => {
    const grow = (n: Node) => {
      const data = Buffer.alloc(4 + 300);
      n.data.copy(data);
      return n.id === 'a3' ? { id: n.id, data } : n;
    };
    rejects(
      withCluster(tone, (c) => c.map(grow)),
      WEBM,
      /average bitrate/,
    );
    const many = (c: Node[]) => [c[0]!, ...Array<Node>(1752).fill(c[1]!)];
    rejects(withCluster(tone, many), WEBM, /too long/);
  });

  test('each block belongs to the one track, with no lacing', () => {
    block(byte(0, 0x82), /another track/);
    block(byte(3, 0x86), /clusters differs/);
    block(byte(2, 9), /clusters differs/);
  });

  test('a cluster holds only the elements of the profile', () => {
    const cluster = (change: (c: Node[]) => Node[], problem: RegExp) =>
      rejects(withCluster(tone, change), WEBM, problem);
    cluster((c) => [...c, { id: 'ec', data: Buffer.alloc(4) }], /unknown element ec|follows/);
    cluster((c) => [c[0]!, { id: 'ec', data: Buffer.alloc(4) }, ...c.slice(1)], /unknown element/);
    cluster((c) => [c[0]!], /no audio block/);
    cluster((c) => [...c, c[1]!], /follows the discard padding/);
    cluster((c) => c.slice(1), /clusters differs|differs/);
    const last = (change: (parts: Node[]) => Node[], problem: RegExp) =>
      cluster(
        (c) => [
          ...c.slice(0, -1),
          { id: 'a0', data: Buffer.concat(change(elements(c.at(-1)!.data)).map((n) => node(n))) },
        ],
        problem,
      );
    last((p) => [p[1]!, p[0]!, p[2]!], /must start with its block/);
    last((p) => [p[0]!], /truncated element/);
    last((p) => [p[0]!, p[1]!, { id: '9b', data: Buffer.from([1]) }], /needs a discard padding/);
    last((p) => [p[0]!, p[1]!, { id: '75a2', data: Buffer.from([1]) }], /out of range/);
    last((p) => [p[0]!, p[1]!, { id: '75a2', data: Buffer.from('7fffffff', 'hex') }], /range/);
    last((p) => [...p, { id: 'ec', data: Buffer.alloc(2) }], /differs/);
  });

  test('a size in another form fails', () => {
    // The Info size in 2 bytes: the same elements, other bytes.
    bad(
      (segment) =>
        Buffer.concat(
          elements(segment).map((n) =>
            node(n, n.id === 'ec' ? 8 : n.id === '1549a966' ? 2 : undefined),
          ),
        ),
      /the segment header differs/,
    );
  });

  test('deep nesting and very many elements end with a FormatError', () => {
    let deep: Node = { id: 'a0', data: Buffer.alloc(0) };
    for (let i = 0; i < 10000; i++) deep = { id: 'a0', data: node(deep) };
    rejects(
      withCluster(tone, (c) => [c[0]!, deep]),
      WEBM,
      /a block group must start with its block/,
    );
    const many = Buffer.alloc(512 * 1024);
    for (let i = 0; i < many.length; i += 2) many.set([0xec, 0x80], i);
    bad(() => many, /no audio block/);
  });
});
