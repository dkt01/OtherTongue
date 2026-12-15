// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { realApiSettings } from './real-api-env';

const env = {
  DATABASE_URL: 'postgres://postgres:dev-only@127.0.0.1:5432/postgres',
  OT_TEST_SMTP_HOST: '127.0.0.1',
  PATH: '/bin',
};

describe('realApiSettings', () => {
  it('names a database of its own for the run, on the same server', () => {
    const settings = realApiSettings({ ...env, OT_E2E_PORT: '5200' });
    expect(settings.databaseUrl).toBe('postgres://postgres:dev-only@127.0.0.1:5432/ot_e2e_5201');
    expect(settings.origin).toBe('http://localhost:5200');
    expect(settings.apiUrl).toBe('http://127.0.0.1:5201');
    expect(settings.apiEnv.OT_PUBLIC_ORIGIN).toBe(settings.origin);
    expect(settings.apiEnv.OT_DATABASE_URL_FILE).toBe(settings.databaseUrlFile);
  });

  it('keeps the settings of the shell away from the API', () => {
    const { apiEnv } = realApiSettings({
      ...env,
      OT_MIN_APP_BUILD: '999999',
      OT_SMTP_USER: 'someone',
    });
    expect(apiEnv).not.toHaveProperty('OT_MIN_APP_BUILD');
    expect(apiEnv).not.toHaveProperty('OT_SMTP_USER');
    expect(apiEnv.PATH).toBe('/bin');
  });

  it('gives the API a contact address, which `reviewer grant` needs', () => {
    expect(realApiSettings(env).apiEnv.OT_CONTACT_EMAIL).toBe('reviews@example.test');
  });

  it('takes the ports of Mailpit, with its defaults', () => {
    expect(realApiSettings(env).mailUrl).toBe('http://127.0.0.1:8025');
    expect(realApiSettings(env).apiEnv.OT_SMTP_PORT).toBe('1025');
    const moved = realApiSettings({
      ...env,
      OT_TEST_SMTP_PORT: '2025',
      OT_TEST_MAILPIT_HTTP_PORT: '9025',
    });
    expect(moved.mailUrl).toBe('http://127.0.0.1:9025');
    expect(moved.apiEnv.OT_SMTP_PORT).toBe('2025');
  });

  it.each(['DATABASE_URL', 'OT_TEST_SMTP_HOST'])('says that %s is missing', (name) => {
    expect(() => realApiSettings({ ...env, [name]: '' })).toThrow(`${name} is not set`);
  });
});
