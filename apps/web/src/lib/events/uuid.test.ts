import { describe, expect, it } from 'vitest';
import { createUuidv7, uuidv4 } from './uuid';

const V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('uuidv7', () => {
  it('has the RFC 9562 format and starts with the time in ms', () => {
    const ms = Date.UTC(2026, 0, 1);
    const id = createUuidv7()(ms);
    expect(id).toMatch(V7);
    expect(parseInt(id.replaceAll('-', '').slice(0, 12), 16)).toBe(ms);
  });

  it('increases inside one ms, after a clock step back and past a counter overflow', () => {
    const uuidv7 = createUuidv7();
    const t = Date.UTC(2026, 0, 1);
    const ids = [uuidv7(t), uuidv7(t), uuidv7(t - 5000), uuidv7(t + 1)];
    for (let i = 0; i < 5000; i++) ids.push(uuidv7(t + 1));
    expect(ids).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(V7);
  });
});

describe('uuidv4', () => {
  it('has the version 4 format and does not repeat', () => {
    const ids = Array.from({ length: 1000 }, uuidv4);
    for (const id of ids) expect(id).toMatch(V4);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
