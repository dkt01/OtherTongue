// Passkey spike client. Plain JS, no build step, no dependencies.
// Converts between base64url JSON (webauthn-rs) and ArrayBuffers (browser).

const $ = (id) => document.getElementById(id);
const logEl = $("log");

function log(msg, obj) {
  const line = `[${new Date().toISOString().slice(11, 19)}] ${msg}` +
    (obj !== undefined ? " " + JSON.stringify(obj) : "");
  logEl.textContent += line + "\n";
  logEl.scrollTop = logEl.scrollHeight;
}

// ---------- base64url ----------
function b64urlToBuf(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}
function bufToB64url(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// ---------- API ----------
async function api(path, body) {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const err = new Error(`${res.status} ${data?.error ?? "error"}${data?.detail ? " (" + data.detail + ")" : ""}`);
    err.code = data?.error;
    throw err;
  }
  return data;
}

// ---------- option decoding ----------
function decodeCreationOptions(opts) {
  const pk = structuredClone(opts.publicKey);
  pk.challenge = b64urlToBuf(pk.challenge);
  pk.user.id = b64urlToBuf(pk.user.id);
  if (pk.excludeCredentials) {
    pk.excludeCredentials = pk.excludeCredentials.map((c) => ({ ...c, id: b64urlToBuf(c.id) }));
  }
  return pk;
}
function decodeRequestOptions(opts) {
  const pk = structuredClone(opts.publicKey);
  pk.challenge = b64urlToBuf(pk.challenge);
  if (pk.allowCredentials) {
    pk.allowCredentials = pk.allowCredentials.map((c) => ({ ...c, id: b64urlToBuf(c.id) }));
  }
  return pk;
}

// ---------- credential encoding ----------
function encodeRegistration(cred) {
  const r = cred.response;
  const ext = cred.getClientExtensionResults();
  return {
    id: cred.id,
    rawId: bufToB64url(cred.rawId),
    type: cred.type,
    response: {
      attestationObject: bufToB64url(r.attestationObject),
      clientDataJSON: bufToB64url(r.clientDataJSON),
      transports: typeof r.getTransports === "function" ? r.getTransports() : undefined,
    },
    // Only send the extension the server understands.
    extensions: ext.credProps ? { credProps: ext.credProps } : {},
  };
}
function encodeAssertion(cred) {
  const r = cred.response;
  return {
    id: cred.id,
    rawId: bufToB64url(cred.rawId),
    type: cred.type,
    response: {
      authenticatorData: bufToB64url(r.authenticatorData),
      clientDataJSON: bufToB64url(r.clientDataJSON),
      signature: bufToB64url(r.signature),
      userHandle: r.userHandle ? bufToB64url(r.userHandle) : undefined,
    },
    extensions: {},
  };
}

// ---------- conditional UI (autofill) ----------
let conditionalAbort = null;

// "?noautofill" turns off conditional UI, so each button flow can be tested alone.
const autofillEnabled = !new URLSearchParams(location.search).has("noautofill");

async function startConditional() {
  if (!autofillEnabled) return;
  if (!window.PublicKeyCredential?.isConditionalMediationAvailable) return;
  if (!(await PublicKeyCredential.isConditionalMediationAvailable())) return;
  stopConditional();
  conditionalAbort = new AbortController();
  try {
    const { ceremony_id, options } = await api("/api/passkey/discoverable/start", {});
    const cred = await navigator.credentials.get({
      publicKey: decodeRequestOptions(options),
      mediation: "conditional",
      signal: conditionalAbort.signal,
    });
    log("autofill: passkey selected");
    const res = await api("/api/passkey/discoverable/finish", { ceremony_id, credential: encodeAssertion(cred) });
    log("autofill login OK", res);
    await refresh();
  } catch (e) {
    if (e.name === "AbortError") return; // another flow took over
    log("autofill login failed: " + describe(e));
  }
}
function stopConditional() {
  if (conditionalAbort) {
    conditionalAbort.abort();
    conditionalAbort = null;
  }
}

function describe(e) {
  // NotAllowedError = user cancelled, timed out, or no matching passkey.
  return `${e.name ?? "Error"}: ${e.message}`;
}

// ---------- flows ----------
async function registerPasskey(username) {
  stopConditional();
  const { ceremony_id, options } = await api("/api/passkey/register/start", { username });
  log("register options", { rp: options.publicKey.rp, authenticatorSelection: options.publicKey.authenticatorSelection });
  const publicKey = decodeCreationOptions(options);
  if ($("rk-preferred").checked) {
    // webauthn-rs start_passkey_registration() sends residentKey "discouraged".
    // Usernameless login needs a discoverable credential. The server does not
    // check this field at finish, so the client can raise it. Spike only:
    // production should set it on the server.
    publicKey.authenticatorSelection = { ...publicKey.authenticatorSelection, residentKey: "preferred", requireResidentKey: false };
  }
  log("residentKey sent", publicKey.authenticatorSelection.residentKey);
  const cred = await navigator.credentials.create({ publicKey });
  const ext = cred.getClientExtensionResults();
  log("authenticator created credential", {
    attachment: cred.authenticatorAttachment ?? "unknown",
    transports: cred.response.getTransports?.() ?? "unknown",
    credProps_rk: ext.credProps?.rk ?? "not reported",
  });
  const res = await api("/api/passkey/register/finish", { ceremony_id, credential: encodeRegistration(cred) });
  log("registration OK", res);
}

async function loginWithUsername(username) {
  stopConditional();
  const { ceremony_id, options } = await api("/api/passkey/login/start", { username });
  const cred = await navigator.credentials.get({ publicKey: decodeRequestOptions(options) });
  log("assertion", { attachment: cred.authenticatorAttachment ?? "unknown" });
  const res = await api("/api/passkey/login/finish", { ceremony_id, credential: encodeAssertion(cred) });
  log("passkey login OK", res);
}

async function loginDiscoverable() {
  stopConditional();
  const { ceremony_id, options } = await api("/api/passkey/discoverable/start", {});
  // Server asks for conditional mediation. Use the modal dialog instead.
  const cred = await navigator.credentials.get({ publicKey: decodeRequestOptions(options) });
  log("assertion", { attachment: cred.authenticatorAttachment ?? "unknown", userHandle: !!cred.response.userHandle });
  const res = await api("/api/passkey/discoverable/finish", { ceremony_id, credential: encodeAssertion(cred) });
  log("discoverable login OK", res);
}

function bind(id, fn) {
  $(id).addEventListener("click", async () => {
    try {
      await fn();
    } catch (e) {
      log(`${id} failed: ${describe(e)}`);
    }
    await refresh();
  });
}

bind("btn-signup-passkey", () => registerPasskey($("signup-username").value));
bind("btn-add-passkey", () => registerPasskey(null));
bind("btn-login-username", () => loginWithUsername($("login-username").value));
bind("btn-login-discoverable", loginDiscoverable);
bind("btn-signup-password", async () => {
  const res = await api("/api/password/signup", { username: $("signup-username").value, password: $("signup-password").value });
  log("password signup OK", res);
});
bind("btn-login-password", async () => {
  stopConditional();
  const res = await api("/api/password/login", { username: $("login-username").value, password: $("login-password").value });
  log("password login OK", res);
});
bind("btn-set-password", async () => {
  await api("/api/password/set", { password: $("set-password").value });
  log("password saved");
});
bind("btn-logout", async () => {
  await api("/api/logout", {});
  log("signed out");
  startConditional();
});

async function refresh() {
  try {
    const me = await api("/api/me");
    $("status").textContent = `signed in as ${me.username} (passkeys: ${me.passkeys}, password: ${me.has_password ? "yes" : "no"})`;
  } catch {
    $("status").textContent = "signed out";
  }
}

async function capabilities() {
  const caps = {
    userAgent: navigator.userAgent,
    origin: location.origin,
    secureContext: window.isSecureContext,
    webauthn: !!window.PublicKeyCredential,
  };
  if (window.PublicKeyCredential) {
    try { caps.platformAuthenticator = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { caps.platformAuthenticator = describe(e); }
    try { caps.conditionalMediation = await PublicKeyCredential.isConditionalMediationAvailable?.(); } catch (e) { caps.conditionalMediation = describe(e); }
    if (PublicKeyCredential.getClientCapabilities) {
      try { caps.clientCapabilities = await PublicKeyCredential.getClientCapabilities(); } catch (e) { caps.clientCapabilities = describe(e); }
    } else {
      caps.clientCapabilities = "API not present";
    }
  }
  $("caps").textContent = JSON.stringify(caps, null, 2);
}

$("btn-copy").addEventListener("click", async () => {
  const text = $("caps").textContent + "\n\n" + logEl.textContent;
  try {
    await navigator.clipboard.writeText(text);
    log("copied to clipboard");
  } catch (e) {
    log("copy failed: " + describe(e));
  }
});

await capabilities();
await refresh();
startConditional();
