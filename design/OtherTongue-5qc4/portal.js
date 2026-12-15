/*
 * The native speaker review portal: design fx8t.9 option B, the audio card and warning of kd8s.1
 * option B with the human's answers in kd8s.2, and docs/specs/review-portal.md where it is newer.
 * Nothing here is sent anywhere.
 */
(function () {
  'use strict';

  const OT = window.OT;
  const { esc, te, latn, icon, mixed } = OT;
  const { items } = OT.content;
  const word = (id) => items.get(`te-${id}`);

  const fresh = () => ({
    agreed: false,
    open: null,
    answers: {},
    drafts: {},
    exported: false,
    notes: {},
    vulgarOff: false,
    offline: false,
    visit: 0,
    undo: null,
    helpers: { romanization: true, english: true },
  });
  const P = () => (OT.state.portal ??= fresh());

  /* ---------- the sample questions ---------- */
  const tatayya = word('thathayya');
  const thammudu = word('thammudu');
  const kaluddam = word('malli-kaluddam');
  const family = ['amma', 'nanna', 'akka', 'chelli'].map(word);

  const QUEUE = [
    {
      id: 'spelling',
      type: 'Spelling in English letters',
      title: tatayya.script,
      head: tatayya,
      why: 'Our sources type this word in more than one way.',
      parts: [
        ...tatayya.roman.slice(0, 3).map((r, i) => ({
          id: `ok${i}`,
          q: `Do people type this word as “${r}”?`,
          choices: ['Yes', 'No'],
        })),
        {
          id: 'main',
          q: 'Which spelling do you use most when you text?',
          choices: tatayya.roman.slice(0, 3),
          other: true,
        },
      ],
    },
    {
      id: 'word',
      type: 'Word',
      title: thammudu.script,
      head: thammudu,
      parts: [
        { id: 'script', q: 'Is the Telugu spelling right?', choices: ['Yes', 'No'], other: true },
        {
          id: 'meaning',
          q: `Is the meaning “${thammudu.gloss[0]}” right?`,
          choices: ['Yes', 'No'],
          other: true,
        },
        {
          id: 'register',
          q: 'How formal or casual is this word?',
          choices: ['Casual', 'Normal', 'Formal', 'Bookish', 'Old-fashioned', 'Slang'],
          other: true,
        },
        {
          id: 'alt',
          q: `Which word do you use for “${thammudu.gloss[0]}”?`,
          choices: ['This word'],
          other: true,
        },
      ],
    },
    {
      id: 'phrase',
      type: 'Phrase',
      title: kaluddam.script,
      head: kaluddam,
      parts: [
        {
          id: 'natural',
          q: `Is this a natural and common way to say “${kaluddam.gloss[0]}”?`,
          choices: ['Yes', 'No'],
          alternative: 'No',
          other: true,
        },
      ],
    },
    {
      id: 'list',
      type: 'Check a list',
      title: 'Family words',
      lead: 'Look at each Telugu word and its meaning. Is it right?',
      parts: family.map((f, i) => ({
        id: `row${i}`,
        record: f,
        q: `${f.script}: ${f.gloss[0]}`,
        choices: ['Right', 'Not right'],
        row: true,
      })),
    },
    {
      id: 'question',
      type: 'Question',
      title: 'Greeting a friend’s mother',
      lead: 'There is no wrong answer. We want to hear how you say it.',
      parts: [
        {
          id: 'text',
          q: 'A friend’s mother comes to your home. What do you say to greet her?',
          open: true,
        },
      ],
    },
    { id: 'clip1', type: 'Listen', title: 'Clip 1', audio: true, clip: 1, text: thammudu.script },
    {
      id: 'group',
      type: 'Listen · a group of 4',
      title: 'Clips 2 to 5',
      audio: true,
      group: [2, 3, 4, 5],
      text: word('akka').script,
      size: 4,
    },
    {
      id: 'vulgar',
      type: 'Strong language',
      title: '3 items with strong language',
      vulgar: true,
      size: 3,
    },
    {
      id: 'clip6',
      type: 'Listen',
      title: 'Clip 6',
      audio: true,
      clip: 6,
      text: word('nuvvu-ante-naku-chala-istam').script,
    },
  ];

  const byId = (id) => QUEUE.find((i) => i.id === id);
  const queue = () => QUEUE.filter((i) => !(P().vulgarOff && i.vulgar));
  const answer = (id) => P().answers[id];
  const settled = (i) => ['answered', 'notsure', 'skipped'].includes(answer(i.id)?.kind);
  const position = (i) => queue().indexOf(i) + 1;
  const nextOpen = (after) => {
    const list = queue();
    const from = after ? list.findIndex((i) => i.id === after) + 1 : 0;
    return [...list.slice(from), ...list.slice(0, from)].find((i) => !settled(i)) ?? null;
  };

  /** A random order of the choices, the same for the whole visit. */
  const orders = new Map();
  const ordered = (itemId, part) => {
    const key = `${itemId}.${part.id}`;
    if (!orders.has(key)) orders.set(key, OT.shuffle(part.choices));
    return orders.get(key);
  };

  /* ---------- sending (pretend) ---------- */
  function send(id) {
    const record = answer(id);
    record.state = 'sending';
    OT.save();
    setTimeout(() => {
      if (answer(id) !== record) return;
      record.state = P().offline ? 'failed' : 'sent';
      OT.save();
      if (OT.route.app === 'portal' && !OT.overlay) redrawQuietly();
    }, 700);
  }
  /** A redraw that does not take a typed text away. */
  function redrawQuietly() {
    const active = document.activeElement;
    if (active && /^(TEXTAREA|INPUT)$/.test(active.tagName) && active.type !== 'radio') return;
    OT.render();
  }

  function stateTag(record) {
    if (!record) return '';
    if (record.state === 'failed') return '<span class="tag bad">Not sent. Try again.</span>';
    if (record.state === 'sending') return '<span class="tag plain">Sending…</span>';
    return '<span class="tag ok">Sent</span>';
  }

  /* ---------- frame ---------- */
  function frame(body, { tab, tabs = true } = {}) {
    const records = Object.values(P().answers);
    const failed = records.some((r) => r.state === 'failed');
    const status = failed
      ? '<button type="button" class="status bad" data-action="portal.retry">Not sent. Try again</button>'
      : `<span class="status">${records.some((r) => r.state === 'sending') ? 'Sending…' : records.length ? 'Sent' : ''}</span>`;
    const nav = tabs
      ? `<nav class="tabs ptabs" aria-label="Review">${[
          ['queue', 'Queue'],
          ['mine', 'My answers'],
          ['help', 'Help'],
        ]
          .map(
            ([id, label]) =>
              `<button type="button" data-action="portal.tab" data-value="${id}" ${tab === id ? 'aria-current="page"' : ''}>${label}</button>`,
          )
          .join('')}</nav>`
      : '';
    return `<header class="masthead"><span class="brand">
        <svg class="logo" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11h-8l-5 4v-4H4z"/></svg>Other Tongue</span>${status}</header>
      ${nav}
      ${P().offline ? '<div class="strip warn">No connection. Keep this page open. Answers that are not sent stay here until you try again.</div>' : ''}
      <main>${body}</main>`;
  }
  OT.actions['portal.tab'] = (el) => OT.go({ app: 'portal', name: el.dataset.value });
  OT.actions['portal.retry'] = () => {
    for (const [id, record] of Object.entries(P().answers)) {
      if (record.state === 'failed') send(id);
    }
    OT.render();
    if (P().offline) OT.toast('Still no connection (the mockup pretends it is lost).');
  };

  /* ---------- notice (docs/legal/reviewer-notice.md, part 1) ---------- */
  const notice = () => {
    const list = (title, rows) =>
      `<div class="box"><strong>${title}</strong><ul>${rows.map((r) => `<li>${r}</li>`).join('')}</ul></div>`;
    return `<div class="page"><h1>Before you start</h1>
      <div class="aid"><strong>Mockup</strong>This is the real notice text, so that you can tell us if it is clear. Ticking the box here agrees to nothing.</div>
      <p>Thank you for helping with Other Tongue. You check Telugu words and phrases. Your answers make the app better.</p>
      ${list('What we keep', ['Your account: your user name, and your email address if you gave one.', 'Your answers, the free text and the comments that you write.', 'The time of each answer and of each change.', 'The export: the file in which the admin collects your answers.'])}
      ${list('Why', ['We keep them to put your answers into the Telugu content of the app.', 'We do not use them for anything else. We do not sell them. We do not show advertisements.', 'You agree to this. You can take back your agreement for the future. Ask the admin.'])}
      ${list('Who sees it', ['Only the admin of the project sees your answers while they are in the portal.', 'Your name is never published. The content uses a code, such as “ns-1”, not your name. The code stays the same for you.'])}
      ${list('What you agree to', ['You are 18 years old or older.', 'You wrote your answers, free text and comments yourself.', 'You license your answers, free text and comments under CC BY-SA 4.0. The licence starts when the admin publishes them on GitHub. It lets other people copy and change them, also for money. They must give credit and use the same licence.', 'You agree that we give credit without your name. The credit reads “Seed vocabulary and review by a native Telugu speaker, who asked not to be named.”'])}
      ${list('Keep in mind', ['Do not write personal data in free text or comments. For example, do not write your address, a phone number, or another person’s name. The free text and comments can become public.', 'Your answers are public when the admin publishes them on GitHub. You cannot take the licence back after that. You can ask us to stop future use of your answers. Then the project does not use them in new content or to check new content.'])}
      ${list('Your rights', ['You can see your answers in “My answers”.', 'You can change an answer until the admin collects your answers.', 'You can ask the admin for a copy of your data.', 'You can ask the admin to delete your account and your answers in the portal.', 'You can complain to a data protection authority. In India this is the Data Protection Board of India.'])}
      <p><button type="button" class="btn ghost" data-action="out" data-message="The long privacy note is not in the mockup.">How we keep your data</button></p>
      <label class="check"><input type="checkbox" data-change="portal.tick" ${P().ticked ? 'checked' : ''} /> I am 18 or older. I read this and I agree.</label>
      ${P().ticked ? '' : '<p class="sm muted" id="why-off">Tick the box to continue.</p>'}
      <button type="button" class="btn primary wide" data-action="portal.agree" ${P().ticked ? '' : 'disabled aria-describedby="why-off"'}>Agree and start</button>
      <p class="center"><button type="button" class="btn ghost" data-action="out" data-message="Sign out is not in this part of the mockup.">Sign out</button></p>
    </div>`;
  };
  OT.actions['portal.tick'] = (el) => {
    P().ticked = el.checked;
    OT.save();
    OT.render();
  };
  OT.actions['portal.agree'] = () => {
    P().agreed = true;
    OT.save();
    OT.go({ app: 'portal', name: 'queue' });
  };

  /* ---------- text cards ---------- */
  const saved = (itemId, partId) => answer(itemId)?.parts?.[partId];
  const draft = (itemId, partId) => (P().drafts[`${itemId}.${partId}`] ??= {});

  function partHtml(item, part) {
    const value = saved(item.id, part.id);
    const own = draft(item.id, part.id);
    const chosen = own.choice ?? value?.choice;
    const name = `${item.id}-${part.id}`;
    const data = `data-id="${item.id}" data-part="${part.id}"`;
    const textField = (label) => `<label class="field">${label}
        <textarea rows="3" maxlength="1000" data-input="portal.text" ${data}>${esc(own.text ?? value?.text ?? '')}</textarea></label>
      <p class="err" role="alert">${esc(own.error ?? '')}</p>
      <button type="button" class="btn primary" data-action="portal.save-text" ${data}>Save this part</button>
      ${value ? '<span class="tag ok">Saved</span>' : ''}`;
    if (part.open) {
      return `<div class="part"><p><strong>${mixed(part.q)}</strong></p>${textField('Your answer, in Telugu or in English letters')}</div>`;
    }
    const radio = (choice, label) =>
      `<label class="opt"><input type="radio" name="${name}" value="${esc(choice)}" data-change="portal.choose" ${data} ${chosen === choice ? 'checked' : ''} />${label}</label>`;
    if (part.row) {
      return `<fieldset class="plain"><legend class="vh">${esc(part.q)}</legend>
        <div class="listrow"><span>${te(part.record.script, 'mid')}<br /><span class="sm muted">${latn(part.record.roman[0])} · ${esc(part.record.gloss[0])}</span></span>
          <span class="row">${part.choices.map((c) => radio(c, c)).join('')}</span></div></fieldset>`;
    }
    const label = (c) => (/[ఀ-౿]/.test(c) ? te(c) : esc(c));
    return `<fieldset class="plain part"><legend>${mixed(part.q)}</legend>
        ${ordered(item.id, part)
          .map((c) => radio(c, label(c)))
          .join('')}
        ${part.other ? radio('__other', 'Other. I will write it.') : ''}
        ${chosen === '__other' ? textField('Your answer, in Telugu or in English letters') : ''}
        ${part.alternative && chosen === part.alternative ? textField('How do you say it? (you can leave this out)') : ''}
      </fieldset>`;
  }

  /** Context never shows a value before the part that asks about it has an answer (spec 6). */
  function contextHtml(item) {
    const record = item.head;
    if (!record) return '';
    const done = (part) => !!saved(item.id, part);
    const { romanization, english } = P().helpers;
    const hideRoman = item.id === 'spelling' && !done('main');
    const hideEnglish = item.id === 'word' && !done('meaning');
    const chip = (name, label) =>
      `<button type="button" class="chip" aria-pressed="${P().helpers[name]}" data-action="portal.helper" data-id="${name}">${P().helpers[name] ? icon('check') : ''}${label}</button>`;
    return `<div class="context">
      <p class="sm muted">Context (to help you, not a question)</p>
      <div class="row">${hideRoman ? '' : chip('romanization', 'Romanization')}${hideEnglish ? '' : chip('english', 'English')}</div>
      ${!hideRoman && romanization ? `<p>${latn(record.roman[0])}</p>` : ''}
      ${!hideEnglish && english ? `<p>${esc(record.gloss[0])}</p>` : ''}
      ${hideRoman ? '<p class="sm muted">English letters are hidden until you answer the last part, so that they cannot guide you.</p>' : ''}
      ${hideEnglish ? '<p class="sm muted">The meaning shows here after you answer that part.</p>' : ''}
    </div>`;
  }
  OT.actions['portal.helper'] = (el) => {
    P().helpers[el.dataset.id] = !P().helpers[el.dataset.id];
    OT.save();
    OT.render();
  };

  function textCard(item) {
    return `
      ${item.head ? `<p class="big" lang="te">${esc(item.head.script)}</p>` : `<h3>${esc(item.title)}</h3>`}
      ${item.lead ? `<p class="muted">${esc(item.lead)}</p>` : ''}
      ${item.why ? `<p class="sm"><strong>Why we ask:</strong> ${esc(item.why)}</p>` : ''}
      ${contextHtml(item)}
      ${item.parts.map((part) => partHtml(item, part)).join('')}
      ${item.parts.length > 1 ? '<p class="sm muted">When you answer the last part, this item closes and the next one opens.</p>' : ''}`;
  }

  /** Stores one part. When all parts have an answer, the item is sent and the next one opens. */
  function storePart(itemId, partId, value) {
    const item = byId(itemId);
    let record = answer(itemId);
    const was = record?.kind === 'answered';
    if (!record || record.kind !== 'answered') {
      record = P().answers[itemId] = { kind: null, parts: record?.parts ?? {}, state: null };
    }
    record.parts[partId] = value;
    delete P().drafts[`${itemId}.${partId}`];
    if (item.parts.every((p) => record.parts[p.id])) {
      record.kind = 'answered';
      if (!was) P().visit += 1;
      send(itemId);
      if (!was) return advance(itemId, 'Saved.');
      OT.toast('Change saved.');
    }
    OT.save();
    OT.render();
  }

  OT.actions['portal.choose'] = (el) => {
    const { id, part: partId } = el.dataset;
    const part = byId(id).parts.find((p) => p.id === partId);
    const own = draft(id, partId);
    own.choice = el.value;
    P().undo = null;
    // "Other" and the phrase "No" open a text field with its own button.
    if (el.value === '__other' || el.value === part.alternative) {
      OT.save();
      return OT.render();
    }
    storePart(id, partId, { choice: el.value });
  };
  OT.actions['portal.text'] = (el) => {
    draft(el.dataset.id, el.dataset.part).text = el.value;
  };
  OT.actions['portal.save-text'] = (el) => {
    const { id, part: partId } = el.dataset;
    const part = byId(id).parts.find((p) => p.id === partId);
    const own = draft(id, partId);
    const value = saved(id, partId);
    const choice = own.choice ?? value?.choice;
    const text = (own.text ?? value?.text ?? '').trim();
    const optional = part.alternative && choice === part.alternative;
    if (!optional && /^(|\?|-|not sure|unknown|skipped)\.?$/i.test(text)) {
      own.error = text
        ? 'That does not count as an answer. Use “Not sure” or “Skip” at the top of the item.'
        : 'Write your answer first, or tap “Not sure” or “Skip”.';
      return OT.render();
    }
    storePart(id, partId, { choice, text });
  };

  /* ---------- audio cards ---------- */
  const audioState = (id) => (P().drafts[id] ??= { played: {}, skipped: {}, scores: {} });
  const scoreOf = (state, clip) => (state.scores[clip] ??= {});

  function playControl(item, clip, { label, small } = {}) {
    const state = audioState(item.id);
    const key = `${item.id}:${clip}`;
    const playing = OT.speech.playing === key;
    const played = state.played[clip];
    const text = playing ? 'Stop' : played ? 'Play again' : 'Play';
    return `<button type="button" class="btn ${small ? '' : 'primary'}" data-action="portal.play" data-id="${item.id}" data-value="${clip}" ${OT.speech.status === 'none' ? 'disabled' : ''}>
        ${icon(playing ? 'stop' : 'play')}${label ? `${text} ${label}` : text}<span class="vh">, clip ${clip}</span></button>
      <span class="sm muted">${playing ? 'Playing' : played ? 'Played' : 'Not played yet'}</span>`;
  }
  const noSound = (item) =>
    OT.speech.status === 'none'
      ? `<div class="aid"><strong>Mockup only</strong>This device has no Telugu voice.
          <p><button type="button" class="btn" data-action="portal.pretend" data-id="${item.id}">Answer without sound</button></p></div>`
      : '';

  OT.actions['portal.play'] = (el) => {
    const item = byId(el.dataset.id);
    const clip = el.dataset.value;
    const key = `${item.id}:${clip}`;
    if (OT.speech.playing === key) {
      OT.speech.stop();
      return OT.render();
    }
    const done = (ok) => {
      if (ok) audioState(item.id).played[clip] = true;
      OT.save();
      if (OT.route.app === 'portal') redrawQuietly();
    };
    if (OT.speech.speak(item.text, { id: key, done })) OT.render();
  };
  OT.actions['portal.pretend'] = (el) => {
    const item = byId(el.dataset.id);
    for (const clip of item.group ?? [item.clip]) audioState(item.id).played[clip] = true;
    OT.save();
    OT.render();
  };

  function radios(item, clip, field, legend, options, { grid = 'grid5', low, high } = {}) {
    const value = scoreOf(audioState(item.id), clip)[field];
    return `<fieldset class="plain part"><legend>${legend}<span class="vh">, clip ${clip}</span></legend>
      <div class="${grid}">${options
        .map(
          ([v, label]) =>
            `<label class="opt"><input type="radio" name="${item.id}-${clip}-${field}" value="${v}" data-change="portal.score" data-id="${item.id}" data-part="${clip}.${field}" ${value === v ? 'checked' : ''} />${label}</label>`,
        )
        .join('')}</div>
      ${low ? `<p class="sm muted row"><span>1 = ${low}</span><span class="grow"></span><span>5 = ${high}</span></p>` : ''}
    </fieldset>`;
  }
  const five = ['1', '2', '3', '4', '5'].map((n) => [n, n]);
  const scores = (item, clip) =>
    radios(item, clip, 'sounds', 'Correct sounds', five, { low: 'wrong', high: 'perfect' }) +
    radios(item, clip, 'natural', 'Natural', five, { low: 'robot', high: 'real person' }) +
    radios(
      item,
      clip,
      'wrong',
      'Wrong sound?',
      [
        ['no', 'No'],
        ['yes', 'Yes'],
      ],
      { grid: 'grid2' },
    );

  OT.actions['portal.score'] = (el) => {
    const [clip, field] = el.dataset.part.split('.');
    const state = audioState(el.dataset.id);
    scoreOf(state, clip)[field] = el.value;
    state.error = '';
    OT.save();
    OT.render();
  };

  function clipCard(item) {
    const state = audioState(item.id);
    const clip = item.clip;
    const ready = state.played[clip];
    const verdict = (value, label) =>
      `<label class="opt"><input type="radio" name="${item.id}-verdict" value="${value}" data-change="portal.verdict" data-id="${item.id}" ${state.verdict === value ? 'checked' : ''} ${ready ? '' : 'disabled'} />${label}</label>`;
    return `<p class="big" lang="te">${esc(item.text)}</p>
      <p class="sm muted">The voice must say this text.</p>
      <div class="row">${playControl(item, clip)}</div>
      ${OT.voiceNote()}
      ${noSound(item)}
      ${ready ? '' : '<p class="sm muted">Play the clip to the end. Then you can answer.</p>'}
      <fieldset class="plain part"><legend>Your verdict<span class="vh">, clip ${clip}</span></legend>
        <div class="grid2">${verdict('approve', 'Approve')}${verdict('reject', 'Not approve')}</div></fieldset>
      ${state.verdict ? '' : '<p class="sm muted">If you approve, three short questions come next.</p>'}
      ${
        state.verdict === 'approve'
          ? `${scores(item, clip)}<p class="sm box">An Approve with a low score or a wrong sound counts as Not approve.</p>`
          : state.verdict === 'reject'
            ? `<details><summary class="btn ghost">Add scores (you can leave this out)</summary>${scores(item, clip)}</details>`
            : ''
      }
      <p class="err" role="alert">${esc(state.error ?? '')}</p>
      ${state.verdict ? `<button type="button" class="btn primary wide" data-action="portal.save-audio" data-id="${item.id}">Save and open next</button>` : ''}`;
  }

  function groupCard(item) {
    const state = audioState(item.id);
    const heard = item.group.every((c) => state.played[c] || state.skipped[c]);
    const pick = (value, label) =>
      `<label class="opt"><input type="radio" name="group-pick" value="${value}" data-change="portal.pick" data-id="${item.id}" ${state.pick === value ? 'checked' : ''} ${heard ? '' : 'disabled'} />${label}</label>`;
    const chosen = state.pick && state.pick !== 'none' ? Number(state.pick) : null;
    const others = item.group.filter((c) => c !== chosen);
    const listed = (list) => `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
    return `<p class="big" lang="te">${esc(item.text)}</p>
      <p class="sm muted">The voice must say this text.</p>
      <p class="box warn"><strong>4 clips of the same text. Approve at most one.</strong></p>
      <h3>1. Listen to all 4</h3>
      ${OT.voiceNote()}
      ${item.group
        .map(
          (
            clip,
          ) => `<div class="row">${playControl(item, clip, { label: `clip ${clip}`, small: true })}
          <button type="button" class="btn" aria-pressed="${!!state.skipped[clip]}" data-action="portal.skip-clip" data-id="${item.id}" data-value="${clip}">${state.skipped[clip] ? 'Skipped. Undo' : `Skip clip ${clip}`}</button></div>`,
        )
        .join('')}
      ${noSound(item)}
      <fieldset class="plain part"><legend>2. Which clip do you approve?</legend>
        <div class="grid2">${item.group.map((c) => pick(String(c), `Approve clip ${c}`)).join('')}</div>
        ${pick('none', 'Approve none')}</fieldset>
      ${heard ? '' : '<p class="sm muted">Play or skip all 4 first.</p>'}
      ${chosen ? `<p class="sm">Clips ${listed(others)} stay open. We may ask you about them again.</p>` : ''}
      ${state.pick === 'none' ? '<p class="sm">Clips 2 to 5 are saved as Not approve.</p>' : ''}
      ${
        state.movedFrom && chosen
          ? `<div class="box" role="status">The approval moved from clip ${state.movedFrom} to clip ${chosen}. Your scores for clip ${state.movedFrom} are below.
             <p><button type="button" class="btn" data-action="portal.move-back" data-id="${item.id}">Move back</button></p></div>`
          : ''
      }
      ${
        chosen
          ? `<h3>3. Scores for clip ${chosen}</h3>${scores(item, chosen)}
             <p class="sm box">An Approve with a low score or a wrong sound counts as Not approve.</p>
             ${others.map((c) => `<details><summary class="btn ghost">Scores for clip ${c} (you can leave this out)</summary>${scores(item, c)}</details>`).join('')}`
          : ''
      }
      <p class="err" role="alert">${esc(state.error ?? '')}</p>
      ${state.pick ? `<button type="button" class="btn primary wide" data-action="portal.save-audio" data-id="${item.id}">Save and open next</button>` : ''}`;
  }

  OT.actions['portal.verdict'] = (el) => {
    const state = audioState(el.dataset.id);
    state.verdict = el.value;
    state.error = '';
    OT.save();
    OT.render();
  };
  OT.actions['portal.pick'] = (el) => {
    const state = audioState(el.dataset.id);
    const before = state.pick;
    state.movedFrom =
      before && before !== 'none' && el.value !== 'none' && before !== el.value ? before : null;
    state.pick = el.value;
    state.error = '';
    OT.save();
    OT.render();
  };
  OT.actions['portal.move-back'] = (el) => {
    const state = audioState(el.dataset.id);
    state.pick = state.movedFrom;
    state.movedFrom = null;
    OT.save();
    OT.render({ focus: 'h1' });
  };
  OT.actions['portal.skip-clip'] = (el) => {
    const state = audioState(el.dataset.id);
    state.skipped[el.dataset.value] = !state.skipped[el.dataset.value];
    OT.save();
    OT.render();
  };
  OT.actions['portal.save-audio'] = (el) => {
    const item = byId(el.dataset.id);
    const state = audioState(item.id);
    const approved =
      item.group && state.pick !== 'none'
        ? state.pick
        : !item.group && state.verdict === 'approve'
          ? item.clip
          : null;
    if (approved) {
      const given = scoreOf(state, approved);
      const missing = [
        ['sounds', 'correct sounds'],
        ['natural', 'natural'],
        ['wrong', 'wrong sound'],
      ]
        .filter(([field]) => !given[field])
        .map(([, name]) => name);
      if (missing.length) {
        state.error = `Not saved. To approve, answer: ${missing.join(', ')}.`;
        return OT.render();
      }
    }
    P().answers[item.id] = { kind: 'answered', state: null };
    P().visit += item.size ?? 1;
    send(item.id);
    advance(item.id, `${item.title} saved.`, true);
  };

  /* ---------- strong language (placeholders only: no vulgar word is in any file) ---------- */
  function vulgarCard(item) {
    const state = audioState(item.id);
    const n = (state.index ?? 0) + 1;
    const choice = (value, label) =>
      `<label class="opt"><input type="radio" name="vulgar-${n}" value="${value}" data-change="portal.vulgar-answer" data-id="${item.id}" />${label}</label>`;
    return `<p class="kicker">Strong language · item ${n} of 3</p>
      <p class="box center">[The word shows here]</p>
      <p class="sm muted">Placeholder. The mockup holds no strong word.</p>
      <div class="row">
        <button type="button" class="chip" aria-pressed="${!!state.roman}" data-action="portal.reveal" data-id="${item.id}" data-value="roman">Show romanization</button>
        <button type="button" class="chip" aria-pressed="${!!state.english}" data-action="portal.reveal" data-id="${item.id}" data-value="english">Show English</button>
      </div>
      ${state.roman ? '<p>[sample romanization]</p>' : ''}${state.english ? '<p>[sample meaning]</p>' : ''}
      <fieldset class="plain part"><legend>Is this meaning right?</legend>
        ${choice('no', 'No')}${choice('yes', 'Yes')}
        <label class="opt"><input type="radio" name="vulgar-${n}" value="other" data-change="portal.vulgar-other" data-id="${item.id}" ${state.other ? 'checked' : ''} />Other. I will write it.</label>
        ${state.other ? `<label class="field">Your answer<textarea rows="2" maxlength="1000"></textarea></label><button type="button" class="btn primary" data-action="portal.vulgar-next" data-id="${item.id}">Save</button>` : ''}
      </fieldset>
      <button type="button" class="btn danger wide" data-action="portal.vulgar-next" data-id="${item.id}" data-value="exclude">Do not include this word</button>
      <p class="sm muted">The word is left out of the app. You can undo this.</p>`;
  }
  function vulgarNext(id) {
    const state = audioState(id);
    state.index = (state.index ?? 0) + 1;
    state.roman = state.english = state.other = false;
    P().visit += 1;
    if (state.index < 3) {
      OT.save();
      return OT.render({ focus: 'h1' });
    }
    state.index = 0;
    P().answers[id] = { kind: 'answered', state: null };
    send(id);
    advance(id, 'Saved.', true);
  }
  OT.actions['portal.vulgar-answer'] = (el) => vulgarNext(el.dataset.id);
  OT.actions['portal.vulgar-other'] = (el) => {
    audioState(el.dataset.id).other = true;
    OT.render();
  };
  OT.actions['portal.vulgar-next'] = (el) => {
    if (el.dataset.value === 'exclude') OT.toast('Marked: do not include. (Nothing real changes.)');
    vulgarNext(el.dataset.id);
  };
  OT.actions['portal.reveal'] = (el) => {
    const state = audioState(el.dataset.id);
    state[el.dataset.value] = !state[el.dataset.value];
    OT.render();
  };

  /* ---------- queue ---------- */
  function advance(afterId, message, undoable) {
    const next = nextOpen(afterId);
    const item = byId(afterId);
    P().undo = undoable && !item.vulgar ? { id: afterId, message } : null;
    P().open = next?.id ?? null;
    OT.save();
    if (next?.vulgar) {
      OT.go({ app: 'portal', name: 'warning' });
      return OT.toast(message);
    }
    OT.route = { app: 'portal', name: 'queue' };
    OT.render({ focus: next ? `head-${next.id}` : 'h1', top: false });
    if (next) document.querySelector('.open')?.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
    OT.toast(next ? `${message} The next item is open.` : `${message} Everything is answered.`);
  }

  function row(item) {
    const record = answer(item.id);
    const isOpen = P().open === item.id;
    const tags = {
      answered: '<span class="tag ok">Done</span>',
      notsure: '<span class="tag">Not sure</span>',
      skipped: '<span class="tag plain">Skipped</span>',
    };
    const title = /[ఀ-౿]/.test(item.title) ? te(item.title) : esc(item.title);
    if (isOpen) {
      const card = item.vulgar
        ? vulgarCard(item)
        : item.group
          ? groupCard(item)
          : item.audio
            ? clipCard(item)
            : textCard(item);
      const undo = P().undo
        ? `<div class="box">${esc(P().undo.message)} <button type="button" class="btn" data-action="portal.undo" data-id="${P().undo.id}">Undo</button></div>`
        : '';
      return `<li><div class="open">
        <div class="ohead">
          <h2><button type="button" data-focus="head-${item.id}" data-action="portal.toggle" data-id="${item.id}" aria-expanded="true">Item ${position(item)} · ${esc(item.audio ? item.title : item.type)}</button></h2>
          <button type="button" class="btn" data-action="portal.pass" data-id="${item.id}" data-value="notsure">Not sure</button>
          <button type="button" class="btn" data-action="portal.pass" data-id="${item.id}" data-value="skipped">${item.group ? 'Skip all 4' : 'Skip'}</button>
        </div>
        <div class="obody">${undo}${card}</div>
      </div></li>`;
    }
    return `<li><button type="button" class="qrow" data-focus="head-${item.id}" data-action="portal.toggle" data-id="${item.id}" aria-expanded="false">
        ${tags[record?.kind] ?? ''}
        <span><span class="kind">${esc(item.type)}</span>${title}</span></button>
        ${
          record && ['notsure', 'skipped'].includes(record.kind)
            ? `<button type="button" class="btn" data-action="portal.undo" data-id="${item.id}">Undo<span class="vh"> ${esc(item.type)}</span></button>`
            : ''
        }</li>`;
  }

  function queuePage() {
    const list = queue();
    const sum = (test) => list.filter(test).reduce((n, i) => n + (i.size ?? 1), 0);
    const total = sum(() => true);
    const done = sum((i) => ['answered', 'notsure'].includes(answer(i.id)?.kind));
    const left = sum((i) => !settled(i));
    const next = nextOpen(null);
    return `<div class="page">
      <h1 class="vh">Your review queue</h1>
      <p class="row"><strong>${done} of ${total} answered</strong><span class="grow"></span><span class="sm">${left ? `about ${Math.ceil((left * 45) / 60)} min left` : ''}</span></p>
      <div class="meter" role="progressbar" aria-label="Answered" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><span data-w="${Math.round((done / total) * 100)}"></span></div>
      ${P().introClosed ? '' : '<div class="box"><p><strong>How to answer:</strong> pick one choice, or tap Not sure or Skip. “Not sure” is a good answer. Answers here are practice: this is a mockup and nothing goes to the project.</p><button type="button" class="btn ghost" data-action="portal.close-intro">Close</button></div>'}
      ${left === 0 ? '<h2>Everything is answered</h2><p>Thank you. There are no more items for now. We will tell you when there are new ones.</p><button type="button" class="btn wide" data-action="portal.tab" data-value="mine">My answers</button>' : ''}
      ${!P().open && next ? `<button type="button" class="btn primary wide" data-action="portal.toggle" data-id="${next.id}">Continue with item ${position(next)}</button>` : ''}
      <ul class="plainlist queue">${list.map(row).join('')}</ul>
      <button type="button" class="btn wide" data-action="portal.end">Done for now</button>
      <div class="aid"><strong>Mockup tools (to see other states)</strong>
        <label class="check"><input type="checkbox" data-change="portal.offline" ${P().offline ? 'checked' : ''} /> Pretend the connection is lost</label>
        <div class="row">
          <button type="button" class="btn" data-action="portal.show-error">Show the load error</button>
          <button type="button" class="btn" data-action="portal.start-over">Start the review over</button>
        </div>
      </div>
    </div>`;
  }

  OT.views['portal/queue'] = () => {
    if (!P().agreed) {
      return {
        screen: 'notice',
        label: 'Review: notice before you start',
        html: frame(notice(), { tabs: false }),
      };
    }
    const item = P().open && byId(P().open);
    return {
      screen: item ? `queue/item-${item.id}` : 'queue',
      label: item ? `Review item: ${item.type}, ${item.title}` : 'Review queue',
      html: frame(queuePage(), { tab: 'queue' }),
    };
  };

  OT.actions['portal.toggle'] = (el) => {
    const item = byId(el.dataset.id);
    OT.speech.stop();
    P().undo = null;
    P().open = P().open === item.id ? null : item.id;
    OT.save();
    if (item.vulgar && P().open) return OT.go({ app: 'portal', name: 'warning' });
    OT.render({ focus: `head-${item.id}` });
    document.querySelector('.open')?.scrollIntoView({ block: 'start' });
  };
  OT.actions['portal.pass'] = (el) => {
    const { id, value } = el.dataset;
    OT.speech.stop();
    P().answers[id] = { kind: value, parts: answer(id)?.parts, state: null };
    send(id);
    advance(id, value === 'notsure' ? 'Marked not sure.' : 'Skipped.', true);
  };
  OT.actions['portal.undo'] = (el) => {
    const { id } = el.dataset;
    delete P().answers[id];
    delete P().drafts[id];
    for (const key of Object.keys(P().drafts)) {
      if (key.startsWith(`${id}.`)) delete P().drafts[key];
    }
    P().undo = null;
    OT.route = { app: 'portal', name: 'queue' };
    // Strong language never shows without its warning first.
    if (byId(id).vulgar) {
      P().open = null;
      OT.save();
      return OT.render({ focus: `head-${id}` });
    }
    P().open = id;
    OT.save();
    OT.render({ focus: `head-${id}` });
    document.querySelector('.open')?.scrollIntoView({ block: 'start' });
  };
  OT.actions['portal.close-intro'] = () => {
    P().introClosed = true;
    OT.save();
    OT.render();
  };
  OT.actions['portal.offline'] = (el) => {
    P().offline = el.checked;
    OT.save();
    OT.render();
  };
  OT.actions['portal.start-over'] = () => {
    OT.reset('portal');
    orders.clear();
    OT.go({ app: 'portal', name: 'queue' });
  };

  /* ---------- content warning ---------- */
  OT.views['portal/warning'] = () => ({
    screen: 'warning-strong-language',
    label: 'Review: warning before strong language',
    html: frame(
      `<div class="page"><p class="kicker">Before the next 3 items</p>
        <h1 class="center">Strong language ahead</h1>
        <p>The next <strong>3 items</strong> hold words that can offend. Learners need to know them, to avoid them.</p>
        <p>Each item has <strong>Skip</strong> and <strong>Do not include</strong>. Use headphones if other people can hear.</p>
        <p class="sm muted">Sample text. The real warning is not written yet.</p>
        <button type="button" class="btn wide" data-action="portal.show-vulgar">Show the items</button>
        <button type="button" class="btn wide" data-action="portal.pass" data-id="vulgar" data-value="skipped">Skip group</button>
        <p class="center"><button type="button" class="btn ghost" data-action="portal.ask-off">Turn off vulgar items</button></p></div>`,
      { tabs: false },
    ),
  });
  OT.actions['portal.show-vulgar'] = () => {
    P().open = 'vulgar';
    P().undo = null;
    delete P().answers.vulgar;
    OT.go({ app: 'portal', name: 'queue' });
    document.querySelector('.open')?.scrollIntoView({ block: 'start' });
  };
  OT.actions['portal.ask-off'] = () => OT.go({ app: 'portal', name: 'turnoff' });
  OT.views['portal/turnoff'] = () => ({
    screen: 'turn-off-vulgar',
    label: 'Review: turn off vulgar items?',
    html: frame(
      `<div class="page"><h1>Turn off vulgar items?</h1>
        <p>The queue hides all vulgar items at once. You cannot turn them on again here. To turn them on, ask the person who invited you.</p>
        <p>Your saved answers stay.</p>
        <button type="button" class="btn wide" data-action="portal.keep-on">Keep them on</button>
        <button type="button" class="btn wide" data-action="portal.turn-off">Turn off</button></div>`,
      { tabs: false },
    ),
  });
  OT.actions['portal.keep-on'] = () => OT.go({ app: 'portal', name: 'warning' });
  OT.actions['portal.turn-off'] = () => {
    P().vulgarOff = true;
    P().open = nextOpen('clip1')?.id ?? null;
    P().undo = null;
    OT.save();
    OT.go({ app: 'portal', name: 'queue' });
    OT.toast('Vulgar items are off.');
  };

  /* ---------- my answers, help, end of visit, load error ---------- */
  function summary(item) {
    const record = answer(item.id);
    if (record.kind === 'notsure') return 'Not sure';
    if (record.kind === 'skipped') return 'Skipped';
    // Scores and verdicts of audio stay hidden until the export (kd8s.2, answer 3).
    if (item.audio || item.vulgar) return 'Answered';
    return item.parts
      .map((part) => {
        const value = record.parts[part.id];
        const text =
          value.choice === '__other' || !value.choice
            ? value.text
            : value.text
              ? `${value.choice}: ${value.text}`
              : value.choice;
        const label = part.row ? part.record.roman[0] : null;
        return mixed(label ? `${label}: ${text}` : text);
      })
      .join(' · ');
  }

  OT.views['portal/mine'] = () => {
    const done = queue().filter(settled);
    const cards = done
      .map((item) => {
        const record = answer(item.id);
        const title = item.audio
          ? esc(item.title)
          : /[ఀ-౿]/.test(item.title)
            ? te(item.title, 'mid')
            : esc(item.title);
        const html = item.parts && record.kind === 'answered' ? summary(item) : esc(summary(item));
        const controls = P().exported
          ? `<span class="tag plain">Locked</span>
             <label class="field">Note for the team (optional)<textarea rows="2" maxlength="1000" data-input="portal.note" data-id="${item.id}">${esc(P().notes[item.id] ?? '')}</textarea></label>
             <p class="sm muted">Your note goes with the next collection. It does not change your answer.</p>
             <button type="button" class="btn primary" data-action="portal.save-note">Save note</button>`
          : `<div class="row">${stateTag(record)}<span class="grow"></span><button type="button" class="btn" data-action="portal.change" data-id="${item.id}">Change<span class="vh"> item ${position(item)}</span></button></div>`;
        return `<div class="box"><p class="sm muted">${esc(item.type)}</p><p>${title}</p><p>${html}</p>${controls}</div>`;
      })
      .join('');
    return {
      screen: P().exported ? 'mine-after-collect' : 'mine',
      label: P().exported ? 'Review: My answers, after the team collects' : 'Review: My answers',
      html: frame(
        `<div class="page"><h1>My answers</h1>
          ${
            P().exported
              ? `<div class="box ok">Sent to the team on ${esc(OT.today())} (mockup). You cannot change these now. You can add a short note.</div>`
              : `<p class="muted">${OT.plural(done.length, 'answer', 'answers')}. You can change them until the team collects them.</p>`
          }
          ${done.length ? cards : '<p>You have not answered an item yet.</p><button type="button" class="btn wide" data-action="portal.tab" data-value="queue">Go to the queue</button>'}
          <div class="aid"><strong>Mockup tools</strong>
            <label class="check"><input type="checkbox" data-change="portal.exported" ${P().exported ? 'checked' : ''} /> Show the view after the team collects the answers</label></div>
        </div>`,
        { tab: 'mine' },
      ),
    };
  };
  OT.actions['portal.change'] = (el) => {
    const item = byId(el.dataset.id);
    const record = answer(item.id);
    if (record.kind !== 'answered' || item.audio || item.vulgar) delete P().answers[item.id];
    P().open = item.id;
    P().undo = null;
    OT.save();
    OT.go({ app: 'portal', name: item.vulgar ? 'warning' : 'queue' });
    document.querySelector('.open')?.scrollIntoView({ block: 'start' });
  };
  OT.actions['portal.exported'] = (el) => {
    P().exported = el.checked;
    OT.save();
    OT.render();
  };
  OT.actions['portal.note'] = (el) => (P().notes[el.dataset.id] = el.value);
  OT.actions['portal.save-note'] = () => {
    OT.save();
    OT.toast('Note saved (mockup: it is not sent).');
  };

  OT.views['portal/help'] = () => ({
    screen: 'help',
    label: 'Review: Help',
    html: frame(
      `<div class="page"><h1>Help</h1>
        <h2>How to answer</h2>
        <p>Open an item and pick a choice. If none is right, pick “Other” and write it. You can write in Telugu letters or English letters.</p>
        <h2>Not sure and Skip</h2>
        <p>Both are good answers. “Not sure” means that you looked and cannot say. “Skip” leaves the item for another time.</p>
        <h2>When to stop</h2>
        <p>Stop at any time. The queue is here when you come back.</p>
        <h2>Questions</h2>
        <p>Ask the person who invited you. The real portal shows a contact address here.</p>
        <p class="sm muted">The mockup wrote this help page. The chosen design does not draw it.</p></div>`,
      { tab: 'help' },
    ),
  });

  OT.actions['portal.end'] = () => {
    const count = P().visit;
    P().visit = 0;
    OT.save();
    OT.go({ app: 'portal', name: 'end', count });
  };
  OT.views['portal/end'] = (route) => ({
    screen: 'end-of-visit',
    label: 'Review: end of the visit',
    html: frame(
      `<div class="page"><h1>That is all for now</h1>
        <p>Thank you. You answered <strong>${route.count}</strong> ${route.count === 1 ? 'item' : 'items'} in this visit.</p>
        <p>Come back when you like. The queue is here, and you start at the next item.</p>
        <button type="button" class="btn primary wide" data-action="portal.tab" data-value="queue">Back to the queue</button>
        <p class="center"><button type="button" class="btn ghost" data-action="out" data-message="Sign out is not in this part of the mockup.">Sign out</button></p></div>`,
      { tab: 'queue' },
    ),
  });

  OT.actions['portal.show-error'] = () => OT.go({ app: 'portal', name: 'error' });
  OT.views['portal/error'] = () => ({
    screen: 'load-error',
    label: 'Review: the queue did not load',
    html: frame(
      `<div class="strip bad">Not connected.</div><div class="page"><h1>The queue did not load</h1>
        <p>We could not reach the server. Answers that the server has are safe.</p>
        <button type="button" class="btn primary wide" data-action="portal.tab" data-value="queue">Try again</button></div>`,
      { tab: 'queue' },
    ),
  });
})();
