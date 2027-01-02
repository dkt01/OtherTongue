/**
 * The screens of the guest-mode mockups (bead OtherTongue-oacy.4). Each screen is drawn one time
 * for each option, with the same sample data. `build.mjs` puts the screens in the HTML files.
 *
 * The sample text of the language comes from `content/te/`: the lexemes te-namaskaram,
 * te-ela-unnaru, te-namaste and te-dhanyavadalu, the unit te-unit-hello-name and its 4 lessons.
 * No native speaker has verified it. The account name "ravi" is sample data.
 *
 * In a frame, h3 is the h1 of the app, h4 is its h2 and h5 is its h3.
 */

export const OPTIONS = [
  {
    key: 'a',
    letter: 'A',
    name: 'Same places',
    idea: 'A guest finds each part where a person with an account finds it. Each answer is a part that the app has today.',
  },
  {
    key: 'b',
    letter: 'B',
    name: 'Explain first',
    idea: 'Cards with short lists of facts say what each choice does, before the person makes it.',
  },
  {
    key: 'c',
    letter: 'C',
    name: 'Quiet line',
    idea: 'The smallest design: one main button, plain sentences and quiet links.',
  },
];

export const PARTS = [
  {
    n: 1,
    title: 'The first page',
    answer:
      'The standard gives the frame (template “Form”) and the message of a failure (an error text near its control). It does not give the form of the 3 choices: 3 options.',
  },
  {
    n: 2,
    title: 'Progress on this device, and the ways to an account',
    answer:
      'The standard does not draw the page “You”, and it gives no state for a person with no account: 3 options.',
  },
  {
    n: 3,
    title: 'The question: add or discard',
    answer:
      'The standard gives the error summary and the look of each control. It does not give the form of a question with 2 answers, or the form of its result: 3 options. Where an option has a confirm step for “Discard”, the step is the sheet of the standard.',
  },
  {
    n: 4,
    title: 'A page that needs an account, and the text in place of “Report a problem”',
    answer:
      'The standard answers this part: the template “State” (a title, a text, one action) and the quiet note. One answer, the same in A, B and C.',
  },
  {
    n: 5,
    title: '“Delete my progress”',
    answer:
      'The standard answers this part: the danger button with a line that says what it removes, and a sheet (template “Overlay”) for the confirm step. One answer, the same in A, B and C.',
  },
  {
    n: 6,
    title: 'The install text for a guest',
    answer:
      'The standard and the install design of the app today answer this part: the same card in Help, the same row in Settings, and a tip box before the steps. Only the words and their order change. One answer, the same in A, B and C.',
  },
];

const USER = 'ravi';
const ic = (name) =>
  `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const NAME = `<strong>${USER}</strong>`;

// ---- The page shell ----

const TILE = '<span class="tile" aria-hidden="true"><span lang="te">అ</span></span>';
const BRAND = `<span class="brand">${TILE}<span class="app-name">Other Tongue</span></span>`;
const BRAND_QUIET = `<span class="brand">${TILE}<span class="vh">Other Tongue</span></span>`;

const PLACES = [
  ['learn', 'Learn', ic('path')],
  ['script', 'Script', '<span lang="te" aria-hidden="true">అ</span>'],
  ['dictionary', 'Dictionary', ic('search')],
  ['you', 'You', ic('user')],
];

function places(kind, current, youLine) {
  const items = PLACES.map(([key, label, icon]) => {
    const now = key === current ? ' aria-current="page"' : '';
    const line = key === 'you' ? youLine : '';
    return `<a class="place" href="#0"${now}><span class="place-icon">${icon}</span><span>${label}${line}</span></a>`;
  }).join('');
  return `<div class="${kind}">${kind === 'rail' ? BRAND : ''}${items}</div>`;
}

/** The second line of the place "You". A guest has it only in option A. */
const guestLine = (opt) => (opt === 'a' ? '<small>This device</small>' : '');
const USER_LINE = '<small class="net-on">Synced</small><small class="net-off">Offline</small>';

function shell({ place, help = false, youLine = '', notice = '', body, inert = false }) {
  const now = help ? ' aria-current="page"' : '';
  return `<div class="shell"${inert ? ' inert' : ''}>${places('rail', place, youLine)}<div class="col"><div class="topbar">${BRAND_QUIET}<a class="help" href="#0"${now}>${ic('help')}Help</a></div><div class="main">${notice}${body}</div></div>${places('places', place, youLine)}</div>`;
}

const REPORT_NOTE = `<p class="qnote report-note">${ic('info')}<span>“Report a problem” needs an account.</span></p>`;
const REPORT_BUTTON =
  '<div class="report"><button type="button" class="btn">Report a problem</button></div>';

// ---- Learn ----

const TILES = [
  ['నమస్కారం', 'namaskaaram', 'hello (respectful)', '1. Greetings: what is your name?', 'done'],
  ['ఎలా ఉన్నారు?', 'elaa unnaaru', 'How are you? (polite or plural)', '2. How are you?', 'done'],
  ['నమస్తే', 'namasthe', 'hello', '3. More ways to greet', 'done'],
  ['ధన్యవాదాలు', 'dhanyavaadaalu', 'thank you (formal)', '4. Thank you, and showing respect', 'next'],
];
const DRAFT_TAG = `<span class="tag draft">${ic('alert')}Draft</span>`;

function tile([word, roman, meaning, title, state]) {
  const mark =
    state === 'done' ? `<span class="mark" aria-hidden="true">${ic('check')}</span>` : '';
  const facts =
    state === 'done'
      ? `<span>Speech · Done</span>${DRAFT_TAG}`
      : `<span>Speech</span><span class="tag nexttag">Next</span>${DRAFT_TAG}`;
  return `<li><a class="wtile ${state}" href="#0">${mark}<span class="w" lang="te">${word}</span><span class="l2"><span lang="te-Latn">${roman}</span> · ${meaning}</span><span class="l3">${title}</span><span class="l4">${facts}</span></a></li>`;
}

function learn(slot = '', describedBy = '') {
  const switches = ['Romanization', 'English', 'Sound']
    .map(
      (name) =>
        `<button type="button" class="chip" aria-pressed="true">${ic('check')}${name}</button>`,
    )
    .join('');
  const next = `<div class="nextcard"><span class="ghost" lang="te" aria-hidden="true">అ</span><p class="kicker">Next lesson · Unit 1 · Lesson 4 · Speech</p><p class="banner">${ic('alert')}<span>Draft lesson, not yet checked by a native speaker</span></p><p class="word" lang="te">ధన్యవాదాలు</p><p class="helpers"><strong lang="te-Latn">dhanyavaadaalu</strong> · thank you (formal)</p><h4 class="lt">Thank you, and showing respect</h4><a class="btn oncard large" href="#0">Open next lesson</a></div>`;
  const due = `<div class="duecard"><p class="count">${ic('review')} 12 items due</p><a class="btn" href="#0">Review 10 items now</a><p class="hint">A short review has 10 of them and starts at once. Your next lesson also takes up to 10.</p></div>`;
  const path = `<div class="pathbox"><h4><button type="button" class="unit" aria-expanded="true"><span class="kicker quiet">Unit 1</span><span class="ut">Greetings and my name</span><span class="uc">3 of 4 done</span><span class="bar" aria-hidden="true"><span></span></span>${ic('up')}</button></h4><ol class="tiles">${TILES.map(tile).join('')}</ol></div>`;
  return `<div class="page homepage"><div class="home"><h3 class="t1" tabindex="-1"${describedBy ? ` aria-describedby="${describedBy}"` : ''}>Learn</h3><div class="switches" role="group" aria-label="Helpers">${switches}</div>${slot}<div class="cols">${next}${due}${path}</div></div></div>`;
}

// ---- The first page (part 1) ----

const ADULTS = '<p>Other Tongue is for adults (18 or older).</p>';
const PRIVACY = '<p><a class="link alone" href="#0">Your data in Alpha 1 (privacy note)</a></p>';
const START_HINT = 'You need no invite code. Your progress is saved on this device only.';
const START_ERROR = `<p class="err" role="alert">${ic('alert')}<span>The app could not save on this device, so it did not start. Free some space on the device, or use a window that is not private. Then try again.</span></p>`;
const DELETED = 'Your progress is deleted from this device.';
const ACCOUNT_LINES =
  '<p class="lines"><span>Do you have an account? <a class="link alone" href="#0">Sign in</a></span><span>Do you have an invite code? <a class="link alone" href="#0">Create an account</a></span></p>';

/** "Sign in" and "Create an account". Each link can have the id of the text that describes it. */
function accountButtons(signIn = '', create = '') {
  const by = (id) => (id ? ` aria-describedby="${id}"` : '');
  return `<span class="actions"><a class="btn" href="#0"${by(signIn)}>Sign in</a><a class="btn" href="#0"${by(create)}>Create an account</a></span>`;
}

/** The facts about an account, then the 2 links (option B). Each fact describes one link. */
function withAccount(ctx) {
  const sync = ctx.id();
  const invite = ctx.id();
  return `<ul class="facts"><li id="${sync}">Your progress syncs to our server and to each device where you sign in.</li><li id="${invite}">To create an account, you need an invite code.</li></ul>${accountButtons(sync, invite)}`;
}

function authFrame(content) {
  return `<div class="authp"><div class="masthead">${BRAND}</div><div class="greeting"><span class="ghost" lang="te" aria-hidden="true">అ</span><p class="word" lang="te">నమస్కారం</p><p><span lang="te-Latn">namaskaaram</span> · hello (respectful)</p><p class="wide-only">Telugu for talking with family and friends, and for films.</p></div><div class="authmain"><div class="page flow">${content}</div></div></div>`;
}

function firstPage(ctx, { failed = false, deleted = false } = {}) {
  // After the delete, the title has the result line as its description. The line is not a live
  // region: a region that has its text when the page loads can stay unsaid.
  const line = deleted ? ctx.id() : '';
  const head = deleted
    ? `<h3 class="t1" tabindex="-1" aria-describedby="${line}">Welcome</h3><p class="result-line" id="${line}">${DELETED}</p>${ADULTS}`
    : `<h3 class="t1" tabindex="-1">Welcome</h3>${ADULTS}`;
  const error = failed ? START_ERROR : '';
  const hint = ctx.id();
  if (ctx.opt === 'a') {
    const signIn = ctx.id();
    const create = ctx.id();
    return authFrame(
      `${head}<p>Choose how to start.</p><ul class="choices" role="list"><li><button type="button" class="btn primary large wide" aria-describedby="${hint}">Start without an account</button><span class="hint" id="${hint}">${START_HINT}</span>${error}</li><li><a class="btn wide" href="#0" aria-describedby="${signIn}">Sign in</a><span class="hint" id="${signIn}">For a person who has an account.</span></li><li><a class="btn wide" href="#0" aria-describedby="${create}">Create an account</a><span class="hint" id="${create}">You need an invite code.</span></li></ul>${PRIVACY}`,
    );
  }
  if (ctx.opt === 'b') {
    return authFrame(
      `${head}<div class="card"><h4 class="t2">Without an account</h4><ul class="facts" id="${hint}"><li>You need no invite code.</li><li>Your progress is saved on this device only. No copy is on our server.</li><li>If you sign in later, the app asks if you want to add this progress to the account.</li></ul><button type="button" class="btn primary large" aria-describedby="${hint}">Start without an account</button>${error}</div><div class="card"><h4 class="t2">With an account</h4>${withAccount(ctx)}</div>${PRIVACY}`,
    );
  }
  return authFrame(
    `${head}<div class="choices"><div class="flow"><button type="button" class="btn primary large wide" aria-describedby="${hint}">Start without an account</button><span class="hint" id="${hint}">${START_HINT}</span>${error}</div></div>${ACCOUNT_LINES}${PRIVACY}`,
  );
}

// ---- "You" and Settings (part 2) ----

const PROGRESS = `<div class="group"><h4 class="t2">Progress</h4><p class="stat"><strong>3</strong> lessons done of 130 in the app now</p><p class="stat"><strong>14</strong> items in review</p><p class="due">${ic('review')}<span><strong>12 items are due for review.</strong></span></p><h5 class="t3">Lessons by unit</h5><ul class="plain" role="list"><li><span class="grow">Unit 1. Greetings and my name</span><span>3 of 4 done</span></li><li><span class="grow">Unit 2. Goodbyes and politeness</span><span>0 of 4 done</span></li></ul></div>`;
const WAYS =
  '<p class="ways"><a class="btn" href="#0">Settings</a><a class="btn" href="#0">Help</a></p>';
const DEVICE_ONLY = 'Your progress is saved on this device only.';
const NO_ACCOUNT = 'You use the app without an account.';
const SYNC_FACT = 'An account syncs your progress to our server and to your other devices.';
const DEVICE_FACTS =
  '<ul class="facts"><li>It is saved in this browser only.</li><li>No copy is on our server.</li><li>Each person who opens the app on this device continues with it.</li></ul>';

const devicePanel = (buttons) =>
  `<div class="devpanel">${ic('info')}<span class="grow"><strong>${DEVICE_ONLY}</strong><span>No copy is on our server. ${SYNC_FACT}</span></span>${buttons ? accountButtons() : ''}</div>`;

function you(ctx) {
  let parts;
  if (ctx.opt === 'a') {
    parts = `<p>${NO_ACCOUNT}</p>${WAYS}<div class="group"><h4 class="t2">On this device</h4>${devicePanel(true)}</div>`;
  } else if (ctx.opt === 'b') {
    parts = `<p>${NO_ACCOUNT}</p>${WAYS}<div class="card"><h4 class="t2">Your progress is on this device</h4>${DEVICE_FACTS}<h5 class="t3">With an account</h5>${withAccount(ctx)}</div>`;
  } else {
    parts = `<p>${DEVICE_ONLY}</p>${WAYS}${ACCOUNT_LINES}`;
  }
  return shell({
    place: 'you',
    youLine: guestLine(ctx.opt),
    body: `<div class="page stack"><h3 class="t1" tabindex="-1">You</h3>${parts}${PROGRESS}</div>${REPORT_NOTE}`,
  });
}

function setting(name, hint, control, ctx) {
  const id = ctx.id();
  return `<div class="setting"><span class="grow"><strong>${name}</strong><span class="hint" id="${id}">${hint}</span></span>${control(id)}</div>`;
}

const deleteRow = (ctx) =>
  setting(
    'Delete my progress',
    'Removes your progress and your learning settings from this device. You cannot undo this.',
    (id) =>
      `<button type="button" class="btn danger" aria-describedby="${id}">Delete my progress</button>`,
    ctx,
  );

function radios(name, hint, choices, ctx) {
  const group = ctx.id();
  const items = choices
    .map(
      (choice, at) =>
        `<label><input type="radio" name="${group}"${at === 0 ? ' checked' : ''}>${choice}</label>`,
    )
    .join('');
  return `<fieldset aria-describedby="${group}"><legend><strong>${name}</strong></legend><span class="hint" id="${group}">${hint}</span><div class="options">${items}</div></fieldset>`;
}

// The hint of the row "Not installed". On an iPhone or iPad, the row of a guest has the fact that
// comes before the steps, and it does not say that installing keeps the progress.
const ROW_HINT = 'Installing helps this device keep your progress. It is not a guarantee.';
const ROW_HINT_IOS =
  'The app on the home screen starts empty. Your progress in this browser does not go with it.';

/** The group "This device" of Settings. Its last row is the install row for a guest (part 6). */
function deviceGroup(ctx, ios = false) {
  return `<div class="group"><h4 class="t2">This device</h4>${radios('Colors', 'System follows your device. Saved on this device.', ['System', 'Light', 'Dark'], ctx)}${radios('Telugu keyboard', 'Automatic shows the Telugu keys on the screen. System uses the keyboard of your device. Saved on this device.', ['Automatic', 'System'], ctx)}${setting('Not installed', ios ? ROW_HINT_IOS : ROW_HINT, (id) => `<button type="button" class="btn" aria-describedby="${id}">Show install steps</button>`, ctx)}</div>`;
}

const SETTINGS_HEAD = `<p class="back"><a class="btn quiet" href="#0">${ic('back')}Back to You</a></p><h3 class="t1" tabindex="-1">Settings</h3>`;

function settingsPage(ctx) {
  const festivals = `<div class="group"><h4 class="t2">Festivals</h4>${setting('Culture notes', 'Read about each festival on any day of the year.', (id) => `<a class="btn" href="#0" aria-describedby="${id}">Open culture notes</a>`, ctx)}</div>`;
  const device = deviceGroup(ctx);
  let groups;
  if (ctx.opt === 'a') {
    const signIn = setting(
      'Sign in',
      'For a person who has an account.',
      (id) => `<a class="btn" href="#0" aria-describedby="${id}">Sign in</a>`,
      ctx,
    );
    const create = setting(
      'Create an account',
      'You need an invite code.',
      (id) => `<a class="btn" href="#0" aria-describedby="${id}">Create an account</a>`,
      ctx,
    );
    groups = `<div class="group"><h4 class="t2">On this device</h4>${devicePanel(false)}</div>${festivals}<div class="group"><h4 class="t2">Account</h4>${signIn}${create}${deleteRow(ctx)}</div>${device}`;
  } else if (ctx.opt === 'b') {
    groups = `<div class="group"><h4 class="t2">Progress on this device</h4>${DEVICE_FACTS}${deleteRow(ctx)}</div>${festivals}<div class="group"><h4 class="t2">Account</h4><p>${NO_ACCOUNT}</p>${withAccount(ctx)}</div>${device}`;
  } else {
    // Each sentence of the hint describes one link.
    const sync = ctx.id();
    const invite = ctx.id();
    const account = setting(
      'Sign in or create an account',
      `<span id="${sync}">${SYNC_FACT}</span> <span id="${invite}">To create an account, you need an invite code.</span>`,
      () => accountButtons(sync, invite),
      ctx,
    );
    groups = `${festivals}<div class="group"><h4 class="t2">Account</h4><p>${DEVICE_ONLY}</p>${account}${deleteRow(ctx)}</div>${device}`;
  }
  return `<div class="page cards">${SETTINGS_HEAD}${groups}</div>${REPORT_NOTE}`;
}

const settings = (ctx, inert = false) =>
  shell({ place: 'you', youLine: guestLine(ctx.opt), body: settingsPage(ctx), inert });

/** Settings on an iPhone or iPad: only the group that has the install row. */
const settingsIos = (ctx) =>
  shell({
    place: 'you',
    youLine: guestLine(ctx.opt),
    body: `<div class="page cards">${SETTINGS_HEAD}${deviceGroup(ctx, true)}</div>${REPORT_NOTE}`,
  });

// ---- The question (part 3) ----

function plainFrame(content, inert = false) {
  return `<div class="plainp"${inert ? ' inert' : ''}><div class="masthead">${BRAND}</div><div class="page flow">${content}</div>${REPORT_BUTTON}</div>`;
}

const OFFLINE_SEND =
  '<span class="net-off"> You are offline. The app sends it when you are online again.</span>';
const ADD_TEXT = `The app copies this progress into the account ${NAME} and sends it to our server.${OFFLINE_SEND}`;
const DISCARD_TEXT =
  'The app deletes this progress from this device. Nothing goes to our server. You cannot undo this.';
// Option A, after the choice of the human (bead OtherTongue-oacy.6). The final texts are in
// docs/design-standard/words.md, "Texts of guest mode".
const ADD_TEXT_A = `The app copies this progress into the account ${NAME} and sends it to our server. For a setting, such as your daily goal, the latest choice counts.${OFFLINE_SEND}`;
const ASK = 'What do you want to do with this progress?';
const COPY_ERROR = `<div class="errsum" role="group" aria-label="There is a problem" tabindex="-1">${ic('alert')}<p><strong>The app could not add the progress.</strong> The progress is still on this device, and the account ${NAME} did not change. Free some space on this device, then try again. Or discard the progress.</p></div>`;

const COPY_ERROR_A = `<div class="errsum" role="group" aria-label="There is a problem" tabindex="-1">${ic('alert')}<p><strong>The app could not add the progress.</strong> The progress is still on this device. Free some space on this device, then try again. Or discard the progress.</p></div>`;

/** Option A: "Sign out" on the question. It is a way out, not a third answer. */
function signOut(ctx) {
  const about = ctx.id();
  return `<p class="hint" id="${about}">Wrong account? If you sign out, the app removes the data of ${NAME} from this device. The progress that is not in an account stays here.</p><div class="actions"><button type="button" class="btn danger" aria-describedby="${about}">Sign out</button></div>`;
}

/**
 * A sheet for a confirm step (components/feedback.md, "Sheet and side panel"). The title names the
 * dialog, and the first text describes it. "Cancel" is the main button.
 */
function confirmSheet(ctx, { title, texts, danger }) {
  const name = ctx.id();
  const about = ctx.id();
  const [first, ...rest] = texts;
  return `<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="${name}" aria-describedby="${about}"><div class="sheetbar"><h4 class="t2" id="${name}" tabindex="-1">${title}</h4><button type="button" class="btn">Close</button></div><div class="sheetbody"><p id="${about}">${first}</p>${rest.map((text) => `<p>${text}</p>`).join('')}<div class="actions"><button type="button" class="btn primary">Cancel</button><button type="button" class="btn danger">${danger}</button></div></div></div>`;
}

/** The confirm step of "Discard" in B and C: one press on "Discard" is not final. */
const discardSheet = (ctx) =>
  confirmSheet(ctx, {
    title: 'Discard this progress?',
    texts: [DISCARD_TEXT, `The account ${NAME} does not change.`],
    danger: 'Discard this progress',
  });

function question(ctx, { failed = false, discard = false } = {}) {
  const head = `<h3 class="t1" tabindex="-1">Progress on this device</h3><p>You are signed in as ${NAME}.</p><p>This device has progress that is not in an account. It can be yours, or it can be from another person who used this device.</p><div class="tip">${ic('info')}<ul class="sum" role="list" aria-label="The progress on this device"><li><strong>3</strong> lessons done</li><li><strong>14</strong> items in review</li><li>Last practice: December 29</li></ul></div>${failed ? (ctx.opt === 'a' ? COPY_ERROR_A : COPY_ERROR) : ''}`;
  if (ctx.opt === 'a') {
    // The short name of an answer is the name of its radio. The explanation is its description.
    const group = ctx.id();
    const answer = (name, text, checked) => {
      const label = ctx.id();
      const about = ctx.id();
      return `<label class="box"><input type="radio" name="${group}" aria-labelledby="${label}" aria-describedby="${about}"${checked ? ' checked' : ''}><span><span class="name" id="${label}">${name}</span><span id="${about}">${text}</span></span></label>`;
    };
    return plainFrame(
      `${head}<fieldset class="boxes"><legend>${ASK}</legend>${answer('Add it to this account', ADD_TEXT_A, failed)}${answer('Discard it', DISCARD_TEXT, discard)}</fieldset>${PRIVACY}<p class="hint">Nothing changes before you press “Continue”.</p><div class="actions"><button type="button" class="btn primary large">Continue</button></div>${signOut(ctx)}`,
    );
  }
  // In B and C, the text of an answer describes its button. "Discard" opens a confirm step.
  const add = ctx.id();
  const drop = ctx.id();
  const sheet = discard ? discardSheet(ctx) : '';
  if (ctx.opt === 'b') {
    return `${plainFrame(
      `${head}<p><strong>${ASK}</strong></p><div class="qcards"><div class="card"><h4 class="t2">Add it to this account</h4><p id="${add}">${ADD_TEXT}</p><button type="button" class="btn" aria-describedby="${add}">Add to this account</button></div><div class="card"><h4 class="t2">Discard it</h4><p id="${drop}">${DISCARD_TEXT}</p><button type="button" class="btn danger" aria-describedby="${drop}">Discard this progress</button></div></div>`,
      discard,
    )}${sheet}`;
  }
  return `${plainFrame(
    `${head}<p><strong>${ASK}</strong></p><dl class="answers"><div><dt>Add</dt><dd id="${add}">${ADD_TEXT}</dd></div><div><dt>Discard</dt><dd id="${drop}">${DISCARD_TEXT}</dd></div></dl><div class="actions"><button type="button" class="btn" aria-describedby="${add}">Add to this account</button><button type="button" class="btn danger" aria-describedby="${drop}">Discard this progress</button></div>`,
    discard,
  )}${sheet}`;
}

const ADDED = `It is now in the account ${NAME}.<span class="net-on"> It syncs to our server and to your other devices.</span><span class="net-off"> You are offline. The app sends it to our server when you are online again.</span>`;
const DISCARDED = `The app deleted it from this device. The account ${NAME} did not change.`;

function result(ctx, kind) {
  const title = kind === 'add' ? 'Progress added' : 'Progress discarded';
  const text = kind === 'add' ? ADDED : DISCARDED;
  const about = ctx.id();
  if (ctx.opt === 'a') {
    // The title takes the focus, and the text is its description (result bar, rule 4).
    return plainFrame(
      `<h3 class="t1" tabindex="-1" aria-describedby="${about}">${title}</h3><p id="${about}">${text}</p><div class="actions"><a class="btn primary large" href="#0">Continue</a></div>`,
    );
  }
  if (ctx.opt === 'b') {
    // In the app, the status region is empty in the first render. The focus goes to the title
    // "Learn", and then the app puts the text in the region. A static page cannot show this.
    return shell({
      place: 'learn',
      youLine: USER_LINE,
      notice: `<div class="notice">${ic('check')}<p role="status"><strong>${title}.</strong> ${text}</p><button type="button" class="btn">Got it</button></div>`,
      body: `${learn()}${REPORT_BUTTON}`,
    });
  }
  // The note is not a live region (note for a new feature, rule 5). The title "Learn" takes the
  // focus, and the note is its description.
  return shell({
    place: 'learn',
    youLine: USER_LINE,
    body: `${learn(`<p class="qnote" id="${about}">${ic('check')}<span><strong>${title}.</strong> ${text}</span></p>`, about)}${REPORT_BUTTON}`,
  });
}

// ---- The parts that the standard answers (parts 4, 5 and 6) ----

function needsAccount(ctx) {
  return shell({
    place: 'you',
    youLine: guestLine(ctx.opt),
    body: `<div class="page flow"><p class="back"><a class="btn quiet" href="#0">${ic('back')}Back to Settings</a></p><h3 class="t1" tabindex="-1">This page needs an account</h3><p>“Email address” is a page for a person with an account. ${NO_ACCOUNT}</p><div class="actions"><a class="btn primary large" href="#0">Sign in</a></div></div>${REPORT_NOTE}`,
  });
}

function deleteSheet(ctx) {
  return `${settings(ctx, true)}${confirmSheet(ctx, {
    title: 'Delete your progress?',
    texts: [
      'The app deletes your progress and your learning settings from this device, for example your daily goal. No copy is on our server, so you cannot undo this.',
      'Your colors, your keyboard choice and the downloaded content packs (the lessons and their sound) stay. After the delete, the app shows its first page.',
    ],
    danger: 'Delete my progress',
  })}`;
}

const INSTALL_INTRO =
  '<p>Installing helps this device keep your progress. It is not a guarantee: the browser can still delete app data.</p>';
// On an iPhone or iPad, the text of a guest starts with the fact that the app on the home screen
// starts empty. It does not have INSTALL_INTRO, which says that installing keeps the progress.
// The page can be open in a browser that is not Safari, so the text says "this browser".
const INSTALL_IOS = `<div class="tip">${ic('info')}<p><strong>The app on the home screen starts empty.</strong> It keeps its own data. Your progress in this browser does not go with it.</p></div><p>Installing helps this device keep the progress that you make in the app on the home screen. It is not a guarantee: the device can still delete app data.</p><ol class="steps"><li><strong class="own">Open the Share menu</strong>In Safari, it is in the toolbar or under the More button (…).</li><li><strong class="own">Choose “Add to Home Screen”</strong>Scroll down in the menu if you do not see it.</li><li>Press <strong>“Add”</strong>, then open Other Tongue from the new icon.</li></ol><p>Your progress in this browser stays in this browser. This browser and the app on the home screen do not share progress.</p>`;
const INSTALL_MENU = `${INSTALL_INTRO}<p>This page has no install button now. Look in the browser menu for “Install app” or “Add to Home screen”. In Safari on a Mac, choose File, then “Add to Dock”.</p><div class="tip">${ic('info')}<p><strong>In Safari on a Mac, the app in the Dock starts empty.</strong> It keeps its own data. Your progress in Safari does not go with it.</p></div><p>If the menu has neither item, keep using Other Tongue here. The app works offline.</p><p>Is this page open inside another app, for example a chat app? If so, you can open it in Safari, Chrome or your usual browser, and install from there. That browser starts empty: your progress here does not go with it.</p>`;

function help(ctx, text) {
  return shell({
    place: null,
    help: true,
    youLine: guestLine(ctx.opt),
    body: `<div class="page cards"><h3 class="t1" tabindex="-1">Help</h3><button type="button" class="btn">Show the welcome page again</button><div class="group"><h4 class="t2">Install the app</h4>${text}</div></div>${REPORT_NOTE}`,
  });
}

// ---- The list of the screens ----

const NO_CHANGE = 'No network: this screen does not change.';

export const SCREENS = [
  {
    n: 1,
    part: 1,
    title: 'The first page',
    about:
      'This page shows when the device has no signed-in account and no guest. It takes the place of each page but the privacy note and the account forms. It says that the app is for adults (18 or older), and it links the privacy note. Only a press on “Start without an account” makes a guest.',
    notes: {
      a: '3 buttons of the full width, each with a hint below it. “Start without an account” is the main button.',
      b: '2 cards: “Without an account” and “With an account”. Each card has its facts and its buttons.',
      c: 'One main button with a hint. “Sign in” and “Create an account” are links, in the 2 lines that the forms of the app have today.',
    },
    net: `${NO_CHANGE} “Start without an account” needs no network. The forms behind “Sign in” and “Create an account” say that they need a connection, as in the app today.`,
    render: (ctx) => firstPage(ctx),
  },
  {
    n: 2,
    part: 1,
    title: 'The first page, when the storage fails',
    about:
      'The person pressed “Start without an account”, and the browser did not store the data. No guest starts. The error text is near the button (standard: “Error block”, rule 3). It is an alert. The button is at rest again, and it keeps the focus.',
    notes: {
      a: 'The text is below the hint of the first button.',
      b: 'The text is in the card “Without an account”, below its button.',
      c: 'The text is below the hint of the button.',
    },
    net: NO_CHANGE,
    render: (ctx) => firstPage(ctx, { failed: true }),
  },
  {
    n: 3,
    part: 2,
    title: 'Learn, for a guest',
    about:
      'The app of a guest is the app of an account. The sample guest has 3 lessons done. The last item of each page is the text in place of “Report a problem” (part 4).',
    notes: {
      a: 'The place “You” has a second line: “This device”. It is in the place of “Synced” and “Offline”.',
      b: 'The place “You” has no second line. This page is the same as in C.',
      c: 'The place “You” has no second line. This page is the same as in B.',
    },
    net: `${NO_CHANGE} A guest has no sync state, and the app has no offline banner (standard: “Offline”, rule 2).`,
    render: (ctx) =>
      shell({
        place: 'learn',
        youLine: guestLine(ctx.opt),
        body: `${learn()}${REPORT_NOTE}`,
      }),
  },
  {
    n: 4,
    part: 2,
    title: '“You”, for a guest',
    about:
      'The page has no username, no sync state and no sign-out. It says where the progress is, and it has “Sign in” and “Create an account”. The lists of the group “Progress” are shorter than in the app.',
    notes: {
      a: 'A panel in the place of the sync panel says where the progress is. It holds the 2 buttons.',
      b: 'One card has the facts about the device, the facts about an account, and the 2 buttons.',
      c: 'One sentence in the place of “Signed in as …”. The 2 links are below “Settings” and “Help”.',
    },
    net: NO_CHANGE,
    render: (ctx) => you(ctx),
  },
  {
    n: 5,
    part: 2,
    title: 'Settings, for a guest',
    about:
      'Settings has no sync panel, no email address, no recovery codes and no sign-out. It has “Sign in”, “Create an account” and “Delete my progress” (part 5). The row “Not installed” is the install row for a guest (part 6). It has the text for a device that is not an iPhone or iPad. Screen 13b shows the row on an iPhone or iPad. The groups “Reading” and “About” do not change, and they are not drawn.',
    notes: {
      a: 'The panel is the first group, where “Sync” is today. The group “Account” has 3 rows, and “Delete my progress” is where “Sign out” is today.',
      b: 'The first group, “Progress on this device”, has the facts and “Delete my progress”. The group “Account” has the facts about an account and the 2 buttons.',
      c: 'No group in the place of “Sync”. The group “Account” has one sentence and 2 rows.',
    },
    net: NO_CHANGE,
    render: (ctx) => settings(ctx),
  },
  {
    n: 6,
    part: 3,
    title: 'The question',
    about:
      'The question shows after each way to sign in, if the guest has lesson progress. The ways are a sign-up (after the recovery codes), a sign-in, a recovery code and a mailed reset link. The question takes the place of each page but the privacy note and the pages of the mailed links. It has 2 answers and no “not now”. It shows the username. It also shows counts of the progress, so that the person can see if the progress is theirs.',
    notes: {
      a: 'The person selects an answer and then presses “Continue”, as in a lesson. Nothing is selected at the start. The short name of an answer is the name of its radio button, and the explanation is its description. The link to the privacy note is below the answers. Below “Continue”, “Sign out” is a way out for a person in the wrong account. It is not a third answer.',
      b: '2 cards, side by side on desktop. Each card has its text and its own button, and the text describes the button. One press on “Add to this account” answers. A press on “Discard this progress” opens a confirm step (screen 6b).',
      c: 'A short list of the 2 answers, then 2 buttons. On a phone, one button is below the other. On desktop, they are side by side. The text of an answer describes its button. One press on “Add to this account” answers. A press on “Discard this progress” opens a confirm step (screen 6b).',
    },
    net: 'No network: the text of “Add” says that the app sends the progress later. Both answers work.',
    render: (ctx) => question(ctx),
  },
  {
    n: '6b',
    part: 3,
    fixed: (opt) => opt !== 'a',
    title: 'The question: before “Discard” is final',
    about:
      'The app cannot undo a discard. Thus one press does not discard: the person can go back before the progress is gone (WCAG 3.3.4). The question keeps its 2 answers and has no “not now”. A way back is not a third answer: the question stays until the person answers.',
    notes: {
      a: '“Discard it” is selected, and nothing changed. The person can select the other answer. Only “Continue” discards. A has no overlay. “Sign out” is below “Continue”.',
      b: 'A press on “Discard this progress” opens a sheet, in the form of the sheet for “Delete my progress” (screen 11). The focus goes to its title. “Cancel” is the main button. “Cancel”, “Close” and the Escape key change nothing, and the focus goes back to “Discard this progress”. The cards are behind the sheet.',
      c: 'The same sheet as in B. The list and the 2 buttons are behind it.',
    },
    net: `${NO_CHANGE} “Discard” needs no network.`,
    render: (ctx) => question(ctx, { discard: true }),
  },
  {
    n: 7,
    part: 3,
    title: 'The question, after a failed copy',
    about:
      '“Add” failed, for example with no space on the device. The account did not change, and the guest progress stays. The error summary of the standard is above the answers, and it takes the focus. Both answers work.',
    notes: {
      a: '“Add it to this account” stays selected. “Continue” tries again. “Sign out” also cancels “Add”.',
      b: 'The 2 cards stay. Each button works.',
      c: 'The 2 buttons stay. Each button works.',
    },
    net: 'No network: the text of “Add” says that the app sends the progress later. Both answers work.',
    render: (ctx) => question(ctx, { failed: true }),
  },
  {
    n: 8,
    part: 3,
    title: 'After “Add”',
    about:
      'The copy is complete. The progress is in the account on this device, and the app starts a sync.',
    notes: {
      a: 'A result page with one button. The focus goes to its title, and the text is the description of the title. Thus a screen reader says the title and then the text. “Continue” opens the app.',
      b: 'The app shows at once. A notice above the page says the result, with “Got it”. The focus goes to the title “Learn”. The status region of the notice is empty in the first render, and the app puts the text in it after the focus moved. Thus a screen reader says “Learn” and then the result. After “Got it”, the notice goes away and the focus goes to the title “Learn” again. This file is static, so it shows the region with its text.',
      c: 'The app shows at once. A quiet note in the notice slot of the page says the result, for one page view. The focus goes to the title “Learn”, and the note is the description of the title. Thus a screen reader says “Learn” and then the result. The note has no button and is not a live region.',
    },
    net: 'No network: the text says that the app sends the progress later. In B and C, the place “You” says “Offline”.',
    render: (ctx) => result(ctx, 'add'),
  },
  {
    n: 9,
    part: 3,
    title: 'After “Discard”',
    about:
      'The guest progress is gone. The account did not change, and the app shows the progress of the account.',
    notes: {
      a: 'The result page, with the text for “Discard”. The focus and the description are as on screen 8.',
      b: 'The notice, with the text for “Discard”. The focus and the status region are as on screen 8.',
      c: 'The quiet note, with the text for “Discard”. The focus and the description are as on screen 8.',
    },
    net: 'No network: “Discard” needs no network. In B and C, the place “You” says “Offline”.',
    render: (ctx) => result(ctx, 'discard'),
  },
  {
    n: 10,
    part: 4,
    std: true,
    title: 'A page that needs an account',
    about:
      'A guest opens the email address page, the page for new recovery codes or the review portal, for example from a typed address. The page loads no form. It has a title, a text and one action (standard: template “State”). The text names the page. The review portal keeps its own top bar and has no place navigation.',
    net: `${NO_CHANGE} “Sign in” opens the form, and the form says that it needs a connection.`,
    render: (ctx) => needsAccount(ctx),
  },
  {
    n: 11,
    part: 5,
    std: true,
    fixed: true,
    title: '“Delete my progress”: the confirm step',
    about:
      'The row “Delete my progress” is in Settings (screen 5). It has a danger button, and a line that says what the button removes. A press on the button opens this sheet (standard: template “Overlay”). The title of the sheet is the name of the dialog, and the first text is its description. “Cancel” and “Close” change nothing. The page behind the sheet is the Settings page of the option.',
    net: `${NO_CHANGE} The delete needs no network.`,
    render: (ctx) => deleteSheet(ctx),
  },
  {
    n: 12,
    part: 5,
    title: 'After the delete: the first page',
    about:
      'The first page shows again, in this tab and in each other tab. A line below the title says the result. The focus goes to the title, and the line is the description of the title. Thus a screen reader says “Welcome” and then the line. The line is not a live region, because a region that has its text when the page loads can stay unsaid. This is the standard answer for a result (result bar, rule 4). The page is the first page of the option.',
    notes: {
      a: 'The first page of A, with the result line.',
      b: 'The first page of B, with the result line.',
      c: 'The first page of C, with the result line.',
    },
    net: NO_CHANGE,
    render: (ctx) => firstPage(ctx, { deleted: true }),
  },
  {
    n: 13,
    part: 6,
    std: true,
    title: 'Help: the install text on an iPhone or iPad',
    about:
      'The first item is a tip box. It says that the app on the home screen starts empty, and that the progress in this browser does not go with it. The next text says what installing helps to keep: the progress that the person makes in the app on the home screen. The text does not tell the guest to sign in, and it has no word about synced progress or an account.',
    net: `${NO_CHANGE} Help works offline.`,
    render: (ctx) => help(ctx, INSTALL_IOS),
  },
  {
    n: '13b',
    part: 6,
    std: true,
    title: 'Settings: the install row on an iPhone or iPad',
    about:
      'The row “Not installed” is the last row of the group “This device” (screen 5). On an iPhone or iPad, the hint of a guest says that the app on the home screen starts empty, and that the progress in this browser does not go with it. It does not say that installing keeps the progress. “Show install steps” opens the text of screen 13. The other groups of Settings are as on screen 5, and they are not drawn here.',
    net: `${NO_CHANGE} Settings works offline.`,
    render: (ctx) => settingsIos(ctx),
  },
  {
    n: 14,
    part: 6,
    std: true,
    title: 'Help: the install text when the browser menu has the install item',
    about:
      'The browser gives the page no install button. The text has no word about synced progress or an account. It says that an app in the Dock of a Mac, and a second browser, start empty.',
    net: `${NO_CHANGE} Help works offline.`,
    render: (ctx) => help(ctx, INSTALL_MENU),
  },
];
