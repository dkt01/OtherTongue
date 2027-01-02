import { describe, expect, it } from 'vitest';
import button from './ReportButton.svelte?raw';
import entry from './ReportEntry.svelte?raw';

const style = (source: string) => source.slice(source.indexOf('<style>'));

describe('the report button', () => {
  it('has the same styles in the lesson as on the other screens', () => {
    expect(style(entry)).toContain('.report-entry');
    expect(style(button)).toBe(style(entry));
  });
});
