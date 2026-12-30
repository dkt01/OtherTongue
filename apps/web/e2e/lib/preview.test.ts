import { describe, expect, it } from 'vitest';
import { previewServer } from './preview';

describe('previewServer', () => {
  const [build, preview] = previewServer(5200, 'http://127.0.0.1:5201').command.split(' && ');

  it('starts the preview while another preview runs', () => {
    expect(preview).toContain('--bypass-lock');
  });

  it('keeps the lock of the build, which writes dist-e2e', () => {
    expect(build).not.toContain('--bypass-lock');
  });
});
