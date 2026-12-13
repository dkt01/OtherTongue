// The pages of the mailed links send no referrer (docs/specs/auth.md section 5.11, rule 4).
// Caddy sets that header, but the service worker answers with the cached app page, which has the
// header of another path. index.html loads this file first, so the policy is there before the
// page asks for more. It is a file because the Content-Security-Policy is `script-src 'self'`.
if (['/reset-password', '/verify-email'].includes(location.pathname)) {
  const meta = document.createElement('meta');
  meta.name = 'referrer';
  meta.content = 'no-referrer';
  document.head.append(meta);
}
