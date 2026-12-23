// The global setup of the NVDA tests. The portable NVDA starts a remote control server on port 6837
// of all network interfaces, with a key that is public. The tests use it from this computer, so it
// cannot be off. A firewall rule must block it from the network: without the rule, no test starts.
// The rule does not apply to connections from this computer.
import { execFileSync } from 'node:child_process';
import { nvdaPath, RULE, ruleCommand } from './paths.ts';

export default function requireFirewallRule(): void {
  // One line for each rule that blocks NVDA, then one for each profile with the firewall off.
  const script = `
    # Node reads UTF-8. Without this, a path with a letter outside ASCII does not match.
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    Get-NetFirewallRule -DisplayName '${RULE}' -ErrorAction SilentlyContinue |
      Where-Object { "$($_.Enabled) $($_.Direction) $($_.Action) $($_.Profile)" -eq 'True Inbound Block Any' } |
      Get-NetFirewallApplicationFilter | ForEach-Object { "rule $($_.Program)" }
    Get-NetFirewallProfile -PolicyStore ActiveStore | Where-Object { "$($_.Enabled)" -ne 'True' } |
      ForEach-Object { "off $($_.Name)" }`;
  const env = { ...process.env };
  // The module path of PowerShell 7 breaks Windows PowerShell.
  delete env.PSModulePath;
  const lines = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8',
    env,
  })
    .split(/\r?\n/)
    .map((line) => line.trim().toLowerCase());
  if (!lines.includes(`rule ${nvdaPath()}`.toLowerCase())) {
    throw new Error(
      'No firewall rule blocks the remote control server of NVDA from the network. ' +
        'The rule must be on, inbound, block, and cover every profile (Domain, Private and Public). ' +
        `Run this in PowerShell as administrator:\n${ruleCommand()}`,
    );
  }
  // A CI runner is deleted after the job, and it is not on the network of a person.
  if (!process.env.CI && lines.some((line) => line.startsWith('off '))) {
    throw new Error('The Windows firewall is off, so the rule blocks nothing. Turn it on.');
  }
}
