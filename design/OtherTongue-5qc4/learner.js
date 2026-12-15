/* The learner app: sign-in, welcome, home, progress, settings and help. */
(function () {
  'use strict';

  const OT = window.OT;
  const { data, esc, te, latn, icon } = OT;
  const L = () => OT.state.learner;

  /* ---------- content records ---------- */
  const items = new Map();
  for (const lexeme of data.lexemes) {
    items.set(lexeme.id, { ...lexeme, lexeme });
    for (const form of lexeme.forms ?? []) {
      items.set(form.id, { ...form, state: lexeme.state, lexeme, isForm: true });
    }
  }
  for (const example of data.examples) items.set(example.id, { ...example, isExample: true });
  const notes = new Map(data.notes.map((n) => [n.id, n]));
  const lessons = data.lessons;
  const lessonById = new Map(lessons.map((l) => [l.id, l]));
  OT.content = { items, notes, lessons, lessonById };

  /* ---------- progress ---------- */
  const isDone = (lesson) => !!L().progress[lesson.id]?.done;
  const stateOf = (lesson) =>
    isDone(lesson) ? 'done' : L().progress[lesson.id]?.started ? 'started' : 'new';

  /** The "Next" rule of design 6l7.32: one offer for each strand, the earliest of them wins. */
  function mainNext() {
    const ever = (l) => !!L().everDone[l.id];
    const furthestAny = lessons.reduce((max, l, i) => (ever(l) ? i : max), -1);
    const offers = ['speech', 'script'].map((strand) => {
      const own = lessons.reduce((max, l, i) => (l.strand === strand && ever(l) ? i : max), -1);
      const after = own > -1 ? own : strand === 'script' ? furthestAny : -1;
      return lessons.findIndex((l, i) => i > after && l.strand === strand && !isDone(l));
    });
    const best = offers.filter((i) => i > -1).sort((a, b) => a - b)[0];
    return best === undefined ? null : lessons[best];
  }
  const scriptNext = () =>
    lessons.find((l) => l.strand === 'script' && !L().everDone[l.id]) ?? null;

  /** The lexemes that the learner has learned: the new items of the finished lessons. */
  OT.learned = () => {
    const set = new Set();
    for (const lesson of lessons) {
      if (!L().everDone[lesson.id]) continue;
      for (const ref of lesson.newItems ?? []) {
        const item = items.get(ref);
        if (item?.lexeme) set.add(item.lexeme.id);
      }
    }
    return set;
  };

  /* ---------- shared pieces ---------- */
  const logo =
    '<svg class="logo" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11h-8l-5 4v-4H4z"/></svg>';

  OT.masthead = ({ current, searchLink = true } = {}) => `
    <header class="masthead">
      <span class="brand">${logo}Other Tongue</span>
      ${searchLink && window.innerWidth >= 832 ? searchButton() : ''}
      <button type="button" class="btn spacer" data-action="learner.help" ${current === 'help' ? 'aria-current="page"' : ''}>${icon('help')}Help</button>
      <button type="button" class="btn" data-action="learner.settings" ${current === 'settings' ? 'aria-current="page"' : ''}>${icon('user')}Settings</button>
      ${searchLink && window.innerWidth < 832 ? searchButton() : ''}
    </header>`;
  const searchButton = () =>
    `<button type="button" class="searchlink" data-action="dict.open">${icon('search')}Search the dictionary</button>`;

  const wide = () => window.matchMedia('(min-width: 52rem)').matches;
  OT.wide = wide;

  OT.tabs = (current, position) => {
    if (position === 'bottom' && wide()) return '';
    if (position === 'top' && !wide()) return '';
    return `<nav class="tabs ${position}" aria-label="Learning">
      ${[
        ['lessons', 'Lessons'],
        ['script', 'Script'],
        ['progress', 'Progress'],
      ]
        .map(
          ([id, label]) =>
            `<button type="button" data-action="learner.tab" data-value="${id}" ${current === id ? 'aria-current="page"' : ''}>${label}</button>`,
        )
        .join('')}
    </nav>`;
  };

  /** A page of the learner app with the masthead and the three tabs. */
  OT.frame = (body, { current, tab, searchLink } = {}) =>
    `${OT.masthead({ current, searchLink })}${OT.tabs(tab, 'top')}<main>${body}</main>${OT.tabs(tab, 'bottom')}`;

  const chip = (name, label) =>
    `<button type="button" class="chip" aria-pressed="${L()[name]}" data-action="learner.toggle" data-id="${name}">${L()[name] ? icon('check') : ''}${label}</button>`;
  OT.chip = chip;
  const switches = () =>
    `<div class="row" role="group" aria-label="Helpers">${chip('romanization', 'Romanization')}${chip('english', 'English')}</div>`;
  const banner = () =>
    `<p class="banner">${icon('help')}Draft lesson, not yet checked by a native speaker</p>`;
  OT.banner = banner;

  /** A Telugu item with its helpers, as a list row. */
  const word = (item) => `<li>${te(item.script, 'mid')}
    ${L().romanization && !item.akshara ? latn(item.roman[0]) : ''}
    ${item.akshara && L().romanization ? `${latn(item.roman[0])} <span class="muted">${esc(item.iso)}</span>` : ''}
    ${L().english ? `<span class="muted">${esc(item.gloss[0])}</span>` : ''}</li>`;

  const newWords = (lesson) =>
    `<ul class="words">${(lesson.newItems ?? [])
      .map((ref) => items.get(ref))
      .filter(Boolean)
      .map(word)
      .join('')}</ul>`;

  /* ---------- sign-in ---------- */
  OT.views['learner/signin'] = () => ({
    screen: 'signin',
    label: 'Sign in',
    html: `<header class="masthead"><span class="brand">${logo}Other Tongue</span></header>
      <main class="page">
        <p class="center">${te('నమస్కారం', 'huge')}${latn('namaskaaram')} · hello</p>
        <h1>Sign in</h1>
        <div class="aid"><strong>Mockup</strong>The name and password are made up and already filled in. Do not type a real password. Just press “Sign in”.</div>
        <label class="field">Username<input type="text" value="Asha" readonly /></label>
        <label class="field">Password<input type="password" value="mockup-only" readonly autocomplete="off" /></label>
        <button type="button" class="btn primary wide" data-action="learner.signin">Sign in</button>
        <p><button type="button" class="btn ghost" data-action="out" data-message="Recovery codes are not in the mockup.">Forgot password? Use a recovery code</button></p>
        <p><button type="button" class="btn ghost" data-action="out" data-message="Password emails are not in the mockup.">Get a password reset email</button></p>
        <p>Have an invite code? <button type="button" class="btn ghost" data-action="out" data-message="New accounts are not in the mockup. The app is by invitation.">Create an account</button></p>
      </main>`,
  });
  OT.actions['learner.signin'] = () => {
    L().signedIn = true;
    OT.save();
    OT.go({ app: 'learner', name: L().tourSeen ? 'home' : 'welcome', tab: 'lessons' });
  };

  /* ---------- first-run welcome page (design 6l7.36, option C) ---------- */
  OT.views['learner/welcome'] = (route) => ({
    screen: 'welcome',
    label: 'Welcome page: Before you start',
    html: `<header class="masthead"><span class="brand">${logo}Other Tongue</span></header>
      <main class="page">
        <h1>Before you start</h1>
        <h2>Lessons are short</h2>
        <p>Every lesson is open. “Next” marks the lesson that we suggest. Words you answer come back later, inside new lessons.</p>
        <h2>English letters are fine</h2>
        <p>Type how you would text it. The app accepts the spellings on its list, not only one.</p>
        <p>${te('నమస్కారం', 'mid')}</p>
        <p>${latn('namaskaaram')} or ${latn('namaskaram')}: both are right.</p>
        <h2>Help is always here</h2>
        <p>Press Help at the top of any main page. It works offline, and you can see this tour again there.</p>
        ${
          route.again
            ? '<button type="button" class="btn primary wide" data-action="learner.help">Close</button>'
            : `<button type="button" class="btn primary wide" data-action="lesson.open" data-id="${lessons[0].id}">Start lesson 1</button>
               <button type="button" class="btn wide" data-action="learner.skip-tour">Skip to lessons</button>`
        }
      </main>`,
  });
  OT.actions['learner.skip-tour'] = () => {
    L().tourSeen = true;
    OT.save();
    OT.go({ app: 'learner', name: 'home', tab: 'lessons' });
  };

  /* ---------- home (design 6l7.32, option B) ---------- */
  const unitOpen = {};

  function card(lesson, next, firstRun) {
    const isNext = lesson.id === next?.id;
    const progress = L().progress[lesson.id];
    const strand = lesson.strand === 'script' ? 'Script' : 'Speech';
    const where = `Unit ${lesson.unit} · Lesson ${lesson.number} · ${strand}`;
    return `
      <p class="kicker">${isNext ? (firstRun ? 'First lesson · ' : 'Next lesson · ') : ''}${where}</p>
      <h2 data-focus="lesson-heading" tabindex="-1">${esc(lesson.title)}</h2>
      ${banner()}
      ${isDone(lesson) ? `<p>${icon('check')} Done · ${OT.plural(progress.count, 'time', 'times')} · last activity ${esc(progress.date)}</p>` : isNext ? '' : `<p>${stateOf(lesson) === 'started' ? 'Started, not finished' : 'Not started'}</p>`}
      ${newWords(lesson)}
      ${
        isDone(lesson)
          ? `<button type="button" class="btn primary wide" data-action="lesson.open" data-id="${lesson.id}">Practice again</button>
             <p class="sm muted">Runs it again. <strong>Keeps</strong> your done mark, answers and review schedule.</p>
             <button type="button" class="btn wide" data-action="learner.ask-reset" data-id="${lesson.id}">Start again from scratch</button>
             <p class="sm muted">Marks it not done. <strong>Keeps</strong> your answers and review schedule.</p>`
          : `<button type="button" class="btn primary wide" data-focus="open" data-action="lesson.open" data-id="${lesson.id}">${
              firstRun && isNext
                ? 'Start lesson 1'
                : isNext
                  ? lesson.strand === 'script'
                    ? 'Open script lesson'
                    : 'Open next lesson'
                  : 'Open lesson'
            }</button>`
      }`;
  }

  function unitList(tab, next, selected) {
    return data.units
      .map((unit) => {
        const own = lessons.filter(
          (l) => l.unit === unit.number && (tab === 'lessons' || l.strand === 'script'),
        );
        if (own.length === 0) return '';
        const key = `${tab}-${unit.id}`;
        const open =
          unitOpen[key] ?? (unit.number === next?.unit || unit.number === selected?.unit);
        return `<h3>
            <button type="button" class="urow" aria-expanded="${open}" data-action="learner.unit" data-id="${key}" data-value="${open}">
              <span>Unit ${unit.number}. ${esc(unit.title)}</span>
              <span>${own.filter(isDone).length} of ${own.length} done</span>
            </button>
          </h3>
          ${
            open
              ? `<ul class="plainlist">${own
                  .map((l) => {
                    const state = stateOf(l);
                    const showing = wide() && (selected ?? next)?.id === l.id;
                    return `<li><button type="button" class="lrow" data-action="learner.lesson" data-id="${l.id}" ${showing ? 'aria-current="true"' : ''}>
                      <span class="t">${l.number}. ${esc(l.title)}</span>
                      <span class="meta">
                        <span>${l.strand === 'script' ? 'Script' : 'Speech'}</span>
                        <span>${next?.id === l.id ? '<strong>Next</strong>' : state === 'done' ? `${icon('check')} Done` : state === 'started' ? 'Started, not finished' : 'Not started'}</span>
                        <span class="tag">Draft</span>
                        ${state === 'done' ? '<span class="redo">Redo options</span>' : ''}
                      </span>
                    </button></li>`;
                  })
                  .join('')}</ul>`
              : ''
          }`;
      })
      .join('');
  }

  function letterGrid() {
    const letters = lessons
      .filter((l) => l.strand === 'script')
      .flatMap((l) => l.newItems ?? [])
      .map((ref) => items.get(ref))
      .filter((item) => item?.akshara);
    return `<h2>Vowel letters</h2><ul class="letters">${letters
      .map((item) => {
        const on = !!L().reviewItems[item.id];
        return `<li class="${on ? 'on' : ''}">${te(item.script, 'mid')}
          <strong>${esc(item.gloss[0].replace('the letter ', ''))}</strong>
          ${L().romanization ? latn(item.roman[0]) : ''}
          <span>${on ? 'In review' : 'Not yet'}</span></li>`;
      })
      .join('')}</ul>`;
  }

  function progressPage() {
    const done = lessons.filter(isDone).length;
    const skills = [
      ['listening', 'Listening'],
      ['script', 'Reading script'],
      ['recall', 'Typed recall'],
    ];
    return `<div class="page">
      <h1>Progress</h1>
      <p><span class="stat">${done}</span> lessons done of ${lessons.length} in the app now</p>
      <p><span class="stat">${Object.keys(L().reviewItems).length}</span> items in review</p>
      <h2>Answers by skill</h2>
      <ul class="plainlist">${skills
        .map(([key, label]) => {
          const s = L().skills[key] ?? {};
          return `<li><p><strong>${label}</strong><br />${s.correct ?? 0} right, ${s.hint ?? 0} with a hint, ${s.wrong ?? 0} wrong</p></li>`;
        })
        .join('')}</ul>
      <p class="sm">One answer can count in two rows. Typed recall also accepts English letters.</p>
      <p class="sm">Speaking and tracing are practice. The app does not count them.</p>
      <h2>Lessons by unit</h2>
      <table><tbody>${data.units
        .map((unit) => {
          const own = lessons.filter((l) => l.unit === unit.number);
          return `<tr><td>Unit ${unit.number}. ${esc(unit.title)}</td><td>${own.filter(isDone).length} of ${own.length} done</td></tr>`;
        })
        .join('')}</tbody></table>
    </div>`;
  }

  OT.views['learner/home'] = (route) => {
    const tab = route.tab ?? 'lessons';
    if (tab === 'progress') {
      return {
        screen: 'home/progress',
        label: 'Progress page',
        html: OT.frame(progressPage(), { tab }),
      };
    }
    const script = tab === 'script';
    const next = script ? scriptNext() : mainNext();
    const selected = route.selected ? lessonById.get(route.selected) : null;
    const firstRun = !script && Object.keys(L().progress).length === 0;
    const heading = script ? 'Script' : firstRun ? 'Welcome' : 'Lessons';
    const shown = selected ?? next;
    const summary = `
      ${
        shown
          ? card(shown, next, firstRun)
          : `<h2 data-focus="lesson-heading">All ${script ? 'script ' : ''}lessons done</h2>
             <p>You did all ${script ? 'script ' : ''}lessons that are in the app now.</p>`
      }
      ${
        firstRun && !L().homeTipSeen && !selected
          ? `<div class="box"><p>Start with lesson 1. What you answer comes back later for review, inside new lessons. Your progress is saved on this device only.</p>
             <button type="button" class="btn ghost" data-action="learner.tip">Got it</button></div>`
          : ''
      }
      ${script ? letterGrid() : ''}`;
    const list = `
      <p class="sm muted"><span class="tag">Draft</span> means: not yet checked by a native speaker.</p>
      ${unitList(tab, next, selected)}`;
    const head = `<h1>${heading}</h1>
      ${script ? '<p>Letters and reading. You do not need the speaking lessons first.</p>' : ''}
      ${switches()}`;
    const notice =
      route.notice === 'reset'
        ? `<p class="box" role="status">“${esc(selected.title)}” now shows as not done. Your review schedule and your next lesson did not change.</p>`
        : '';

    let body;
    if (wide()) {
      body = `<div class="panes"><div class="page">${head}${list}</div><div class="page">${notice}${summary}</div></div>`;
    } else if (selected) {
      body = `<div class="page">${notice}
        <button type="button" class="back" data-action="learner.back">${icon('left')}Back to list</button>
        ${switches()}${card(selected, next, false)}</div>`;
    } else {
      body = `<div class="page">${head}${summary}${list}</div>`;
    }
    return {
      screen: `home/${tab}${selected ? `/lesson-${selected.id}` : ''}`,
      label: selected
        ? `Lesson page: ${selected.title}`
        : script
          ? 'Home: Script tab'
          : 'Home: Lessons',
      html: OT.frame(body, { tab }),
    };
  };

  OT.actions['learner.tab'] = (el) =>
    OT.go({ app: 'learner', name: 'home', tab: el.dataset.value });
  OT.actions['learner.unit'] = (el) => {
    unitOpen[el.dataset.id] = el.dataset.value !== 'true';
    OT.render();
  };
  OT.actions['learner.lesson'] = (el) => {
    const route = { ...OT.route, selected: el.dataset.id, notice: null };
    if (wide()) {
      OT.route = route;
      OT.render({ focus: 'lesson-heading' });
    } else OT.go(route);
  };
  OT.actions['learner.back'] = () => OT.go({ app: 'learner', name: 'home', tab: OT.route.tab });
  OT.actions['learner.tip'] = () => {
    L().homeTipSeen = true;
    OT.save();
    OT.render({ focus: 'open' });
  };
  OT.actions['learner.toggle'] = (el) => {
    const name = el.dataset.id;
    L()[name] = !L()[name];
    OT.save();
    OT.render();
  };

  OT.overlays['reset-lesson'] = ({ id }) => ({
    screen: 'reset-lesson-dialog',
    label: 'Dialog: start this lesson again from scratch',
    html: `<h2 id="dlg-title" tabindex="-1">Start this lesson again from scratch?</h2>
      <p>“${esc(lessonById.get(id).title)}” will show as <strong>not done</strong>, and its count of times done goes back to 0.</p>
      <p><strong>You keep</strong> your answer history, your review schedule, your skill counts and all other lessons.</p>
      <button type="button" class="btn" data-action="overlay.close">Cancel</button>
      <button type="button" class="btn primary" data-action="learner.reset" data-id="${id}">Start again from scratch</button>`,
  });
  OT.actions['learner.ask-reset'] = (el) => OT.open({ name: 'reset-lesson', id: el.dataset.id });
  OT.actions['learner.reset'] = (el) => {
    delete L().progress[el.dataset.id];
    L().progress[el.dataset.id] = { done: false, count: 0 };
    OT.save();
    OT.overlay = null;
    OT.route = { ...OT.route, selected: el.dataset.id, notice: 'reset' };
    OT.render({ focus: 'lesson-heading' });
  };

  /* ---------- help (design 6l7.36, option C) ---------- */
  OT.actions['learner.help'] = () => OT.go({ app: 'learner', name: 'help' });

  const installText =
    'Installing helps this device keep your progress. It is not a guarantee: the browser can still delete app data. Progress that synced is saved in your account.';
  OT.installSteps = () => `
    <p>Have your username and password ready.</p>
    <ol>
      <li><strong>Open the Share menu.</strong> In Safari, it is in the toolbar or under the More button (…).</li>
      <li><strong>Choose “Add to Home Screen”.</strong> Scroll down in the menu if you do not see it.</li>
      <li><strong>Press “Add”</strong>, then open Other Tongue from the new icon.</li>
    </ol>`;
  const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
  OT.installText = installText;
  OT.isIos = isIos;

  OT.views['learner/help'] = () => {
    const topic = (title, body) =>
      `<details class="topic"><summary>${title}</summary>${body}</details>`;
    return {
      screen: 'help',
      label: 'Help page',
      html: OT.frame(
        `<div class="page"><h1>Help</h1>
        ${L().messages.dictionary ? '<div class="box"><strong>New in the app</strong><br /><button type="button" class="btn ghost" data-action="dict.open">Look up words in the dictionary</button></div>' : ''}
        ${topic('Lessons', '<p>Every lesson is open. “Next” marks the lesson that we suggest. If you leave a lesson, it starts again from the first step.</p><p>If you press Back before you answer, it counts as a hint.</p>')}
        ${topic('Reviews', '<p>Words that you answered come back later, at the start of new lessons. There is nothing to do for this.</p>')}
        ${topic('Answers in English letters', `<p>Type the way you would text it. You do not need special marks.</p><p>${te('నమస్కారం', 'mid')}</p><p>${latn('namaskaaram')} or ${latn('namaskaram')}: both are right.</p><p>If you type a listed spelling that is not the main one, it is right, and the app shows the others.</p>`)}
        ${topic('Telugu keyboard', '<p>You can answer with your phone’s own Telugu keyboard, or with English letters. The app’s own Telugu keyboard is not in this mockup.</p>')}
        ${topic('Dictionary', '<p>Search in Telugu letters, English letters or English. “Only learned words” shows the words from your lessons.</p>')}
        ${topic('Install the app', `<p>${installText}</p>${isIos() ? OT.installSteps() : '<p>Look in your browser menu for “Install app” or “Add to Home screen”. In this mockup there is nothing to install.</p>'}`)}
        <button type="button" class="btn wide" data-action="learner.tour-again">Show the welcome page again</button>
        </div>`,
        { current: 'help' },
      ),
    };
  };
  OT.actions['learner.tour-again'] = () => OT.go({ app: 'learner', name: 'welcome', again: true });

  /* ---------- settings (design uei.42) ---------- */
  OT.actions['learner.settings'] = () => OT.go({ app: 'learner', name: 'settings' });

  OT.views['learner/settings'] = () => {
    const row = (title, text, control) =>
      `<div class="setting"><div><strong>${title}</strong><br /><span class="sm muted">${text}</span></div>${control}</div>`;
    const out = (label, message) =>
      `<button type="button" class="btn" data-action="out" data-message="${message}">${label}</button>`;
    const theme = (value, label) =>
      `<label><input type="radio" name="theme" value="${value}" data-change="learner.theme" ${L().theme === value ? 'checked' : ''} />${label}</label>`;
    const voice =
      OT.speech.status === 'ready'
        ? 'This device has a Telugu voice.'
        : OT.speech.status === 'none'
          ? 'This device has no Telugu voice. Sound steps show as reading steps.'
          : 'Checking…';
    return {
      screen: 'settings',
      label: 'Settings page',
      html: OT.frame(
        `<div class="page"><h1>Settings</h1>
          <h2>Sync</h2>
          <div class="box"><strong>${icon('check')} All synced</strong><br /><span class="sm">Your progress is saved to your account.</span></div>
          <h2>Account</h2>
          ${row('Signed in as Asha', 'No verified email address.', out('Add email', 'Email is not in the mockup.'))}
          ${row('Recovery codes', '10 unused', out('Make new codes', 'Recovery codes are not in the mockup.'))}
          ${row('Sign out', 'Removes your data from this device.', '<button type="button" class="btn" data-action="learner.signout">Sign out</button>')}
          <h2>Learning</h2>
          ${row('Romanization', 'Telugu words in English letters.', chip('romanization', 'Romanization'))}
          ${row('English', 'Meanings under words. Quiz questions always show.', chip('english', 'English'))}
          ${row('Sound steps', 'Saved on this device only.', chip('sound', 'Sound steps'))}
          ${row('Device voice', voice, '<button type="button" class="btn" data-action="learner.test-voice">Check voice</button>')}
          <h2>This device</h2>
          ${row('Not installed', 'Installing helps this device keep your progress. It is not a guarantee.', out('Install', 'In the real app, this opens your phone’s install box. Nothing is installed from this mockup.'))}
          <fieldset class="plain"><legend>Colors</legend><p class="sm muted">System follows your device.</p>
            <div class="themes">${theme('system', 'System')}${theme('light', 'Light')}${theme('dark', 'Dark')}</div>
          </fieldset>
          <h2>About</h2>
          ${row('Version', 'Mockup. Not a real release.', '')}
          ${row('Licenses and credits', 'Telugu font: Noto Sans Telugu, SIL Open Font License.', out('Open', 'The full license list is not in the mockup.'))}
          <div class="aid"><strong>Mockup tools</strong>Forget what you did in the learner app and start as a new user.
            <p><button type="button" class="btn" data-action="learner.start-over">Start over</button></p></div>
        </div>`,
        { current: 'settings' },
      ),
    };
  };
  OT.actions['learner.theme'] = (el) => {
    L().theme = el.value;
    OT.save();
    OT.applyTheme();
  };
  OT.actions['learner.test-voice'] = () => {
    if (OT.speech.speak('నమస్కారం')) OT.toast('Playing a test word (placeholder voice).');
  };
  OT.actions['learner.signout'] = () => {
    L().signedIn = false;
    OT.save();
    OT.go({ app: 'learner', name: 'signin' });
  };
  OT.actions['learner.start-over'] = () => {
    OT.reset('learner');
    OT.applyTheme();
    OT.go({ app: 'learner', name: 'signin' });
  };
  OT.actions['overlay.close'] = () => OT.close();
})();
