import { describe, expect, it } from 'vitest';
import { portsFrom } from './ports';

describe('portsFrom', () => {
  it('uses 4174, 4175 and 4176 when the variable is not set or is empty', () => {
    const defaults = { app: 4174, api: 4175, voiceCheck: 4176 };
    expect(portsFrom(undefined)).toEqual(defaults);
    expect(portsFrom('')).toEqual(defaults);
  });

  it('takes three ports in a row from the given first port', () => {
    expect(portsFrom('5200')).toEqual({ app: 5200, api: 5201, voiceCheck: 5202 });
  });

  it('accepts the lowest and the highest first port', () => {
    expect(portsFrom('1024').app).toBe(1024);
    expect(portsFrom('65533').voiceCheck).toBe(65535);
  });

  it.each(['abc', '5200.5', '-5200', ' 5200', '5e3', '0x1450', '0', '1023', '65534'])(
    'refuses %j and names the variable',
    (value) => {
      expect(() => portsFrom(value)).toThrow('OT_E2E_PORT');
    },
  );
});
