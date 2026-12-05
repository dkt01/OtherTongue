// End-to-end smoke test of the spike page with a Chrome DevTools virtual
// authenticator. This proves the JS <-> webauthn-rs wiring. It does NOT
// replace the real-device protocol in docs/spikes/0005-passkeys.md.
//
// Usage (server must run on http://localhost:8080, Chrome must be installed):
//   npm i playwright-core@1   (in a scratch directory, not in the repo)
//   node virtual-authenticator.mjs
// Set PLAYWRIGHT_CORE to the playwright-core path if it is not resolvable.

import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? "playwright-core");

const BASE = process.env.OT_BASE ?? "http://localhost:8080";
const results = [];
function check(name, ok, extra = "") {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
}

const browser = await chromium.launch({ channel: "chrome", headless: true });

async function freshPage(authenticator, query = "?noautofill") {
  const context = await browser.newContext();
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
      ...authenticator,
    },
  });
  await page.goto(BASE + query);
  await page.waitForFunction(() => document.getElementById("status").textContent !== "checking...");
  return { context, page, cdp, authenticatorId };
}

const status = (page) => page.locator("#status").textContent();
async function waitStatus(page, prefix) {
  try {
    await page.waitForFunction(
      (p) => document.getElementById("status").textContent.startsWith(p),
      prefix,
      { timeout: 15000 },
    );
    return true;
  } catch {
    return false;
  }
}
async function waitLog(page, text) {
  try {
    await page.waitForFunction((t) => document.getElementById("log").textContent.includes(t), text, { timeout: 15000 });
    return true;
  } catch {
    return false;
  }
}

// ---- Run 1: discoverable-capable platform authenticator ----
{
  const { context, page, cdp, authenticatorId } = await freshPage({ hasResidentKey: true });
  const user = `Lakshmi${Date.now() % 100000}`;
  await page.fill("#signup-username", user);
  await page.click("#btn-signup-passkey");
  check("register passkey (new account)", await waitStatus(page, "signed in as"), await status(page));

  const { credentials } = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
  check("credential is discoverable (residentKey preferred)", credentials.length === 1 && credentials[0].isResidentCredential === true);

  await page.click("#btn-add-passkey");
  check("same authenticator is excluded on second registration", await waitLog(page, "btn-add-passkey failed: InvalidStateError"));

  await page.click("#btn-logout");
  check("logout", await waitStatus(page, "signed out"));

  await page.click("#btn-login-discoverable");
  check("usernameless (discoverable) login", await waitStatus(page, "signed in as"));
  await page.click("#btn-logout");
  await waitStatus(page, "signed out");

  await page.fill("#login-username", user.toUpperCase());
  await page.click("#btn-login-username");
  check("username login, different case", await waitStatus(page, "signed in as"));

  await page.fill("#set-password", "spike password 123");
  await page.click("#btn-set-password");
  check("add password fallback while signed in", await waitLog(page, "password saved"));
  await page.click("#btn-logout");
  await waitStatus(page, "signed out");

  await page.fill("#login-username", user);
  await page.fill("#login-password", "spike password 123");
  await page.click("#btn-login-password");
  check("password fallback login", await waitStatus(page, "signed in as"));

  // Simulate "user lost the passkey": remove it from the authenticator.
  await page.click("#btn-logout");
  await waitStatus(page, "signed out");
  await cdp.send("WebAuthn.clearCredentials", { authenticatorId });
  await page.click("#btn-login-discoverable");
  check("lost passkey: discoverable login fails", await waitLog(page, "btn-login-discoverable failed"));
  await context.close();
}

// ---- Run 2: authenticator without resident-key support, library default ----
{
  const { context, page } = await freshPage({ hasResidentKey: false });
  await page.uncheck("#rk-preferred");
  const user = `nork${Date.now() % 100000}`;
  await page.fill("#signup-username", user);
  await page.click("#btn-signup-passkey");
  check("register non-discoverable credential", await waitStatus(page, "signed in as"));
  await page.click("#btn-logout");
  await waitStatus(page, "signed out");
  await page.click("#btn-login-discoverable");
  check("non-discoverable: usernameless login fails", await waitLog(page, "btn-login-discoverable failed"));
  await page.fill("#login-username", user);
  await page.click("#btn-login-username");
  check("non-discoverable: username login works", await waitStatus(page, "signed in as"));
  console.log("\n--- page log (run 2) ---\n" + (await page.locator("#log").textContent()));
  await context.close();
}

// ---- Run 3: conditional UI (autofill). The virtual authenticator answers
// the pending conditional request at once; a real browser waits until the
// user picks the passkey in the autofill list. ----
{
  const { context, page } = await freshPage({ hasResidentKey: true });
  const user = `auto${Date.now() % 100000}`;
  await page.fill("#signup-username", user);
  await page.click("#btn-signup-passkey");
  await waitStatus(page, "signed in as");
  await page.goto(BASE); // autofill on
  await page.click("#btn-logout");
  check("conditional UI (autofill) login after logout", await waitLog(page, "autofill login OK"));
  await context.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
