// The settings of a test run against the real API (playwright.api.config.ts, docs/building.md).
// The server script and the tests compute the same values from the same variables, so they need
// no file between them. Node imports this file, so its imports have the `.ts` extension.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { portsFrom } from './ports.ts';

type Env = Record<string, string | undefined>;

export function realApiSettings(env: Env = process.env) {
  const need = (name: string) => {
    const value = env[name];
    if (!value) {
      throw new Error(
        `${name} is not set. The tests against the real API need PostgreSQL and Mailpit ` +
          '(docs/building.md, "Tests against the real API").',
      );
    }
    return value;
  };
  // The same 3-port block as the stub tests, which do not run at the same time.
  const { app, api } = portsFrom(env.OT_E2E_PORT);
  // Each run gets an empty database of its own on the server of DATABASE_URL.
  const database = new URL(need('DATABASE_URL'));
  database.pathname = `/ot_e2e_${api}`;
  const smtpHost = need('OT_TEST_SMTP_HOST');
  const origin = `http://localhost:${app}`;
  const databaseUrlFile = join(tmpdir(), `othertongue-e2e-${api}`, 'database-url');

  // No setting of the developer's shell reaches the API.
  const clean = Object.fromEntries(Object.entries(env).filter(([name]) => !/^OT_/i.test(name)));
  /** The environment of the API binary and of the test data commands. */
  const apiEnv: Env = {
    ...clean,
    OT_API_ADDR: `127.0.0.1:${api}`,
    OT_DATABASE_URL_FILE: databaseUrlFile,
    // The origin of the web app in the browser (docs/specs/auth.md section 5.11).
    OT_PUBLIC_ORIGIN: origin,
    OT_SMTP_HOST: smtpHost,
    OT_SMTP_PORT: env.OT_TEST_SMTP_PORT || '1025',
    OT_SMTP_TLS: 'none',
    OT_MAIL_FROM: 'noreply@mail.example.test',
    // `reviewer grant` refuses to run without a contact address (docs/specs/review-portal.md section 9.2).
    OT_CONTACT_EMAIL: 'reviews@example.test',
  };
  return {
    origin,
    apiUrl: `http://127.0.0.1:${api}`,
    mailUrl: `http://${smtpHost}:${env.OT_TEST_MAILPIT_HTTP_PORT || '8025'}`,
    databaseUrl: database.href,
    databaseUrlFile,
    apiEnv,
  };
}
