/* Shared parts of the mockup: rendering, navigation, stored state and the device voice. */
/* The page runs over plain http, so nothing here needs a secure context. */
(function () {
  'use strict';

  const OT = (window.OT = {
    data: window.OT_DATA,
    views: {},
    overlays: {},
    actions: {},
    overlay: null,
    route: { app: 'mockup', name: 'start' },
    last: {},
    screen: { id: 'start', label: 'Start screen' },
  });

  /* ---------- storage: works also when the browser blocks it ---------- */
  const memory = {};
  OT.store = {
    get(key, fallback) {
      try {
        const raw = window.localStorage.getItem(key);
        return raw === null ? (memory[key] ?? fallback) : JSON.parse(raw);
      } catch {
        return memory[key] ?? fallback;
      }
    },
    set(key, value) {
      memory[key] = value;
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* Private mode or a full store: the value stays in memory. */
      }
    },
  };

  const STATE_KEY = 'ot-mockup-state-1';
  const fresh = () => ({
    learner: {
      signedIn: false,
      tourSeen: false,
      romanization: true,
      english: true,
      sound: true,
      slow: false,
      theme: 'system',
      voiceCheck: null,
      onlyLearned: true,
      drafts: true,
      progress: {},
      everDone: {},
      skills: {},
      reviewItems: {},
      messages: { install: false, dictionary: false },
      startTipSeen: false,
      homeTipSeen: false,
    },
    portal: null,
  });
  const stored = OT.store.get(STATE_KEY, null);
  OT.state = stored && stored.learner ? { ...fresh(), ...stored } : fresh();
  OT.save = () => OT.store.set(STATE_KEY, OT.state);
  OT.reset = (part) => {
    OT.state[part] = fresh()[part];
    OT.save();
  };

  /* ---------- text ---------- */
  const esc = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  OT.esc = esc;
  OT.te = (text, cls) => `<span lang="te"${cls ? ` class="${cls}"` : ''}>${esc(text)}</span>`;
  OT.latn = (text) => `<span lang="te-Latn">${esc(text)}</span>`;
  /** English text that can hold Telugu words: each Telugu run gets `lang="te"`. */
  OT.mixed = (text) => esc(text).replace(/[ఀ-౿‌‍]+(?: +[ఀ-౿‌‍]+)*/g, '<span lang="te">$&</span>');

  const PATHS = {
    check: 'M4 12l5 5L20 6',
    cross: 'M6 6l12 12M18 6L6 18',
    info: 'M12 8h.01M12 11v6M12 3a9 9 0 100 18 9 9 0 000-18z',
    play: 'M7 5l12 7-12 7z',
    stop: 'M6 6h12v12H6z',
    right: 'M9 5l7 7-7 7',
    left: 'M19 12H5M11 6l-6 6 6 6',
    help: 'M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17h.01',
    user: 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-4 4-6 8-6s7 2 8 6',
    search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5',
    warn: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  };
  OT.icon = (name) =>
    `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

  OT.shuffle = (list) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  /** An ID that does not need a secure context (crypto.randomUUID does). */
  OT.id = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  OT.plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  OT.today = () => new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' });

  /* ---------- rendering and navigation ---------- */
  const $ = (selector) => document.querySelector(selector);
  OT.$ = $;

  const keyOf = (el) =>
    el &&
    (el.dataset.focus ||
      el.id ||
      (el.dataset.action
        ? `${el.dataset.action}|${el.dataset.id ?? ''}|${el.dataset.value ?? ''}`
        : el.dataset.change
          ? `${el.dataset.change}|${el.dataset.id ?? ''}|${el.value}`
          : ''));

  const focusKey = (root, key) => {
    if (!key) return false;
    const found = [...root.querySelectorAll('[data-focus],[data-action],[data-change],[id]')].find(
      (el) => keyOf(el) === key,
    );
    if (!found) return false;
    found.focus({ preventScroll: true });
    return true;
  };

  const view = () => OT.views[`${OT.route.app}/${OT.route.name}`];

  /**
   * Draws the page and the dialog. `focus` is a key, or "h1". With none, the control that had the
   * focus keeps it. `top` scrolls to the top, for a new page.
   */
  OT.render = function ({ focus, top } = {}) {
    const active = document.activeElement;
    const keep = active && active !== document.body ? keyOf(active) : '';
    const y = window.scrollY;
    const page = view()(OT.route);
    OT.screen = { id: `${OT.route.app}/${page.screen}`, label: page.label };
    const app = $('#app');
    app.className = OT.route.app === 'portal' ? 'portal' : OT.route.app;
    app.innerHTML = page.html;

    const layer = $('#overlay');
    if (OT.overlay) {
      const dialog = OT.overlays[OT.overlay.name](OT.overlay);
      layer.innerHTML = `<div class="scrim"><div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-title">${dialog.html}</div></div>`;
      OT.screen = { id: `${OT.route.app}/${dialog.screen}`, label: dialog.label };
    } else layer.innerHTML = '';
    app.inert = !!OT.overlay;

    for (const el of document.querySelectorAll('[data-w]')) el.style.width = `${el.dataset.w}%`;
    if (page.after) page.after();

    window.scrollTo(0, top ? 0 : y);
    const root = OT.overlay ? layer : app;
    if (focus === 'h1' || (top && !focus)) {
      const heading = root.querySelector('h1, h2');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    } else if (!focusKey(root, focus || keep) && OT.overlay) {
      layer.querySelector('h2')?.focus();
    }

    for (const button of document.querySelectorAll('.mbar [data-app]')) {
      button.setAttribute('aria-pressed', String(button.dataset.app === OT.route.app));
    }
    document.title = `${page.label} - Try Other Tongue`;
  };

  OT.go = function (route, { replace } = {}) {
    OT.overlay = null;
    OT.speech.stop();
    OT.route = route;
    if (route.app !== 'mockup') OT.last[route.app] = route;
    try {
      history[replace ? 'replaceState' : 'pushState']({ route }, '');
    } catch {
      /* No history: the page still works. */
    }
    OT.render({ top: true });
  };

  OT.open = function (overlay) {
    OT.overlay = { ...overlay, from: keyOf(document.activeElement) };
    OT.render({ focus: 'h1' });
  };
  OT.close = function (options = {}) {
    const from = OT.overlay?.from;
    OT.overlay = null;
    OT.render({ focus: options.focus || from });
  };

  let toastTimer;
  OT.toast = function (message) {
    const toast = $('#toast');
    toast.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.textContent = ''), 4000);
  };
  /** Says a change to a screen reader. The region is emptied first, so it says the same text again. */
  OT.say = function (message) {
    const live = $('#live');
    live.textContent = '';
    setTimeout(() => (live.textContent = message), 60);
  };
  OT.actions['out'] = (el) => OT.toast(el.dataset.message || 'This part is not in the mockup.');

  OT.applyTheme = () => {
    const theme = OT.state.learner.theme;
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  };

  /* ---------- the device voice (there are no audio clips yet) ---------- */
  const synth = window.speechSynthesis;
  const speech = (OT.speech = {
    status: synth && window.SpeechSynthesisUtterance ? 'checking' : 'none',
    playing: null,
    token: 0,
    voice() {
      return (synth?.getVoices() ?? [])
        .filter((v) => v.lang.split(/[-_]/)[0].toLowerCase() === 'te')
        .sort((a, b) => Number(b.localService) - Number(a.localService))[0];
    },
    stop() {
      speech.token += 1;
      speech.playing = null;
      if (synth) synth.cancel();
    },
    /** `done(true)` after the voice reached the end, `done(false)` if it failed. */
    speak(text, { rate = 1, id = null, done } = {}) {
      const voice = speech.voice();
      if (!voice) {
        OT.toast('This device has no Telugu voice.');
        return false;
      }
      speech.stop();
      const token = speech.token;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = rate;
      let timer;
      const finish = (ok) => {
        clearTimeout(timer);
        if (speech.token !== token) return;
        speech.token += 1;
        speech.playing = null;
        if (!ok) OT.toast('Audio did not play on this device.');
        if (done) done(ok);
      };
      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false);
      // Some browsers send no event at all.
      timer = setTimeout(() => finish(true), 4000 + text.length * 200);
      speech.playing = id;
      speech.utterance = utterance;
      synth.speak(utterance);
      return true;
    },
  });

  OT.voiceReady = new Promise((resolve) => {
    if (speech.status === 'none') return resolve();
    const finish = () => {
      clearTimeout(timer);
      clearInterval(poll);
      synth.removeEventListener?.('voiceschanged', check);
      speech.status = speech.voice() ? 'ready' : 'none';
      resolve();
    };
    const check = () => synth.getVoices().length && finish();
    const timer = setTimeout(finish, 2500);
    const poll = setInterval(check, 250);
    synth.addEventListener?.('voiceschanged', check);
    check();
  });

  // A phone can take longer than that to list its voices the first time. Keep looking for a while,
  // and draw the page again when a Telugu voice arrives.
  if (synth) {
    let tries = 0;
    const late = setInterval(() => {
      if (++tries > 60) clearInterval(late);
      if (speech.status !== 'none' || !speech.voice()) return;
      clearInterval(late);
      speech.status = 'ready';
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');
      if (!typing && !OT.overlay) OT.render();
    }, 500);
  }

  /** The note beside each play button: there is no real clip yet. */
  OT.voiceNote = () =>
    speech.status === 'none'
      ? '<p class="sm"><span class="tag">No Telugu voice</span> This device has no Telugu voice, so nothing can play.</p>'
      : '<p class="sm"><span class="tag">Placeholder voice</span> Your device’s own Telugu voice, not a real recording.</p>';
})();
