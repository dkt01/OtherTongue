// The color choice of Settings: System, Light or Dark (design/OtherTongue-uei.42). index.html
// loads this file in <head>, so the page has the chosen colors at its first paint. It is a file
// and not an inline script, because the Content-Security-Policy is `script-src 'self'`.
//
// The source of truth is `setting:theme` in `ot-settings`, which the app reads later (IndexedDB
// is asynchronous). This file also keeps a copy in `localStorage`.
// Deviation from ADR-0002, "Local databases", which does not list that copy: without it, the
// page would show the wrong colors until the database answers. The copy holds only "light" or
// "dark" ("system" removes it), so it has no personal data. Like `ot-settings`, it stays after
// sign-out and every user of the device shares it.
(() => {
  const KEY = 'otTheme';
  /** The page colors: `--bg` of each theme in src/app.css. */
  const PAGE = { light: '#ffffff', dark: '#111827' };

  function read() {
    try {
      const value = localStorage.getItem(KEY);
      return value === 'light' || value === 'dark' ? value : 'system';
    } catch {
      return 'system';
    }
  }

  function keep(choice) {
    try {
      if (choice === 'system') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, choice);
    } catch {
      // No storage: the next start shows the colors of the device until the app reads the setting.
    }
  }

  /** `data-theme` selects the colors in src/app.css. The meta tags are for the browser. */
  function show(choice) {
    const root = document.documentElement;
    if (choice === 'system') delete root.dataset.theme;
    else root.dataset.theme = choice;
    const scheme = document.querySelector('meta[name="color-scheme"]');
    if (scheme) scheme.content = choice === 'system' ? 'light dark' : choice;
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      const device = meta.getAttribute('media')?.includes('dark') ? 'dark' : 'light';
      meta.content = PAGE[choice === 'system' ? device : choice];
    }
  }

  window.otTheme = {
    read,
    apply(choice) {
      show(choice);
      keep(choice);
    },
  };
  show(read());
})();
