import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  freeDisk,
  MIN_DISK_GB,
  MIN_MEMORY_GB,
  room,
  SETTLE_MS,
  SHARE_MEMORY_GB,
} from './gate-room.mjs';

const GB = 1024 ** 3;
const has = (disk, memory, setting, platform = 'linux') =>
  room('.', { setting, platform, disk: () => disk * GB, memory: () => memory * GB });

test('enough room gives no warning', () => {
  assert.deepEqual(has(MIN_DISK_GB, SHARE_MEMORY_GB), {
    disk: false,
    memory: false,
    crowded: false,
    settle: SETTLE_MS,
    warnings: [],
  });
});

test('memory below the share limit is crowded, with no warning above the low limit', () => {
  const found = has(100, MIN_MEMORY_GB);
  assert.equal(found.crowded, true);
  assert.deepEqual(found.warnings, []);
  assert.equal(has(100, 0, 'off').crowded, false);
  assert.equal(has(100, 0, '', 'darwin').crowded, false);
});

test('with no memory check, there is no settle time', () => {
  assert.equal(has(100, 100, 'off').settle, 0);
  assert.equal(has(100, 100, '', 'darwin').settle, 0);
});

test('low disk and low memory each give one warning with the free amount', () => {
  const disk = has(1.4, 100);
  assert.equal(disk.disk, true);
  assert.equal(disk.memory, false);
  assert.equal(disk.warnings.length, 1);
  assert.match(disk.warnings[0], /1\.4 GB of disk is free/);
  const memory = has(100, 0.5);
  assert.equal(memory.memory, true);
  assert.match(memory.warnings[0], /0\.5 GB of memory is free/);
  assert.equal(has(1, 1).warnings.length, 2);
});

test('macOS has no memory check, and keeps the disk check', () => {
  const found = has(1, 0, '', 'darwin');
  assert.equal(found.memory, false);
  assert.equal(found.disk, true);
  assert.equal(found.warnings.length, 1);
});

test('OT_GATE_ROOM=off turns the check off', () => {
  assert.deepEqual(has(0, 0, 'off').warnings, []);
});

test('a value that cannot be read gives no warning', () => {
  const fail = () => {
    throw new Error('no statfs');
  };
  assert.deepEqual(room('.', { setting: '', disk: fail, memory: fail }).warnings, []);
});

test('the real readers work on this machine', () => {
  const free = freeDisk(process.cwd());
  assert.ok(Number.isFinite(free) && free > 0, String(free));
  assert.ok(Array.isArray(room(process.cwd(), { setting: '' }).warnings));
});
