// The ports of the end-to-end test servers. OT_E2E_PORT moves all three, so that two worktrees
// can run the tests at the same time (docs/building.md, "Run in two worktrees at the same time").

export function portsFrom(value: string | undefined) {
  const first = value ? Number(value) : 4174;
  // Digits only, because Number() also takes ' 5200', '5e3' and '0x1450'.
  if ((value && !/^\d+$/.test(value)) || first < 1024 || first > 65533) {
    throw new Error(`OT_E2E_PORT must be a whole number from 1024 to 65533, not "${value}".`);
  }
  return { app: first, api: first + 1, voiceCheck: first + 2 };
}

export const ports = portsFrom(process.env.OT_E2E_PORT);
