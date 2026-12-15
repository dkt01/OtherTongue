/* The lesson player (design 6l7.30, option C; rules of docs/specs/lessons.md). */
(function () {
  'use strict';

  const OT = window.OT;
  const { esc, te, latn, icon } = OT;
  const L = () => OT.state.learner;
  const { items, notes, lessonById } = OT.content;

  /** The open lesson. The place in a lesson is not saved, as in the design. */
  let play = null;

  function begin(id) {
    const lesson = lessonById.get(id);
    play = {
      lesson,
      pos: -1,
      view: null,
      message: null,
      steps: lesson.steps.map((step) => {
        const copy = { ...step, picks: {}, played: {}, tile: 0 };
        const q = step.quiz;
        if (q?.choices) copy.options = OT.shuffle([q.target, ...q.choices]);
        if (q?.pairs) copy.options = OT.shuffle(q.pairs);
        return copy;
      }),
    };
    return play;
  }

  OT.actions['lesson.open'] = (el) => {
    L().tourSeen = true;
    L().signedIn = true;
    OT.save();
    begin(el.dataset.id);
    OT.go({ app: 'learner', name: 'lesson', id: el.dataset.id });
  };

  /* ---------- facts about a step ---------- */
  const usesAudio = (q) =>
    !!q && (q.type === 'listening' || [q.prompt, q.answer, q.left, q.right].includes('audio'));
  const voiceUsable = () =>
    OT.speech.status === 'ready' && !['no', 'cannot-hear'].includes(L().voiceCheck);
  const scored = (step) => step.kind === 'quiz' && step.quiz.type !== 'tracing';
  const answered = (step) => !!step.closed;
  const reading = (step) =>
    step.kind === 'quiz' &&
    usesAudio(step.quiz) &&
    !step.forced &&
    !step.closed &&
    (!L().sound || !voiceUsable());

  /* ---------- scoring ---------- */
  function count(step, ref, outcome) {
    const q = step.quiz;
    const skills = [];
    if (q.type === 'recall') skills.push('recall');
    if (q.type === 'listening' || q.prompt === 'audio' || q.left === 'audio')
      skills.push('listening');
    if (q.prompt === 'script' || q.left === 'script') skills.push('script');
    for (const skill of skills) {
      const s = (L().skills[skill] ??= {});
      s[outcome] = (s[outcome] ?? 0) + 1;
    }
    const item = items.get(ref);
    if (item?.lexeme) L().reviewItems[item.lexeme.id] = true;
    OT.save();
  }
  function settle(step, outcome) {
    step.closed = true;
    if (!step.outcome) {
      step.outcome = outcome;
      count(step, step.quiz.target, outcome);
    }
  }

  /* ---------- drawing ---------- */
  const wordOf = (item) => (item.akshara ? 'letter' : item.isExample ? 'line' : 'word');

  function audioButton(ref, label, { cls = 'btn wide', step } = {}) {
    const item = items.get(ref);
    if (!voiceUsable()) {
      return `<p class="box">${icon('info')} Sound (shown because this is a mockup): ${latn(item.roman[0])}</p>`;
    }
    const playing = OT.speech.playing === ref;
    return `<button type="button" class="${cls}" data-action="lesson.play" data-id="${ref}">
      ${icon(playing ? 'stop' : 'play')}${label}${step?.played[ref] ? ' (played)' : ''}</button>`;
  }
  const slowChip = () =>
    `<button type="button" class="chip" aria-pressed="${L().slow}" data-action="learner.toggle" data-id="slow">${L().slow ? icon('check') : ''}Slow, 0.75×</button>`;
  const draftAudio = () =>
    `${voiceUsable() ? `<p>${slowChip()}</p><p class="sm"><span class="tag">Draft audio</span> device voice (synthetic)</p>` : ''}${OT.voiceNote()}`;

  function facet(ref, name, cls = 'mid') {
    const item = items.get(ref);
    if (name === 'script') return te(item.script, cls);
    if (name === 'romanization') return latn(item.roman[0]);
    return `<span>${esc(item.gloss[0])}</span>`;
  }

  /** The word with its romanization and meaning, as the feedback shows it. */
  const fullWord = (ref) => {
    const item = items.get(ref);
    return `<p>${te(item.script, 'mid')} &nbsp;${latn(item.roman[0])} &nbsp;${esc(item.gloss[0])}</p>`;
  };

  function head(shown, total) {
    return `<div class="phead">
        <button type="button" class="btn" data-action="lesson.ask-leave" aria-label="Leave lesson">${icon('cross')}</button>
        <strong>Step ${shown + 1} of ${total}</strong>
        <span class="row" role="group" aria-label="Helpers">
          ${OT.chip('romanization', 'Romanization')}${OT.chip('english', 'English')}${OT.chip('sound', 'Sound')}
        </span>
      </div>
      <div class="progress" role="progressbar" aria-label="Steps reached" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${play.pos + 1}"><span data-w="${Math.round(((play.pos + 1) / total) * 100)}"></span></div>
      <div class="lbanner">${OT.banner()}</div>`;
  }

  const panes = (stim, resp) =>
    `<main class="lpanes"><div class="stim">${stim}</div><div class="resp">${resp}</div></main>`;

  function footer(index, main, extra = '') {
    const back =
      index > 0 ? '<button type="button" class="btn" data-action="lesson.back">Back</button>' : '';
    return `<div class="actions">${back}${main}</div>${extra}`;
  }
  const primary = (label, action, disabled) =>
    `<button type="button" class="btn primary grow" data-action="${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;

  function present(step, index, readOnly) {
    const refs = step.items;
    const ref = refs[step.tile];
    const item = items.get(ref);
    const title = item.akshara ? 'New letters' : item.isExample ? 'New lines' : 'New words';
    const stim = `<h1>${title}</h1>
      <div class="tiles">${refs
        .map((r, i) => {
          const it = items.get(r);
          return `<button type="button" class="tile" aria-pressed="${i === step.tile}" data-action="lesson.tile" data-id="${i}">${te(it.script)}${L().romanization && !it.isExample ? latn(it.roman[0]) : ''}</button>`;
        })
        .join('')}</div>`;
    const resp = `<p class="center">${te(item.script, item.isExample ? 'big' : 'huge')}</p>
      ${
        L().romanization
          ? `<p class="center">${latn(item.roman[0])}${item.akshara ? ` <span class="muted">(exact spelling: ${esc(item.iso)})</span>` : ''}</p>`
          : '<p class="center"><button type="button" class="btn ghost" data-action="learner.toggle" data-id="romanization">Show romanization</button></p>'
      }
      ${L().english ? `<p class="center">${esc(item.gloss[0])}</p>` : ''}
      ${L().sound ? audioButton(ref, `Play ${te(item.script)}`) + draftAudio() : '<p class="sm muted">Sound is off.</p>'}
      ${step.say_aloud ? '<p class="muted">Say it aloud.</p>' : ''}
      ${readOnly ? '' : footer(index, primary('Continue', 'lesson.next'))}`;
    return { stim, resp };
  }

  function noteStep(step, index, readOnly) {
    const note = notes.get(step.note);
    return {
      stim: `<p class="muted">Teaching text</p><h1>Note</h1><p>${OT.mixed(note.text)}</p>`,
      resp: `<ul class="words">${note.items
        .map((ref) => items.get(ref))
        .filter(Boolean)
        .map(
          (it) =>
            `<li>${te(it.script, 'mid')} ${L().romanization ? latn(it.roman[0]) : ''} ${L().english ? `<span class="muted">${esc(it.gloss[0])}</span>` : ''}</li>`,
        )
        .join('')}</ul>
        ${readOnly ? '' : footer(index, primary('Continue', 'lesson.next'))}`,
    };
  }

  function readingVersion(step, index) {
    const q = step.quiz;
    const refs = q.pairs ?? [q.target];
    const noVoice = L().sound;
    return {
      stim: `<h1>Reading version: ${noVoice ? 'no Telugu voice on this device' : 'sound is off'}</h1>
        <p>${q.pairs ? 'The pairs:' : 'The word that the voice says:'}</p>
        ${refs.map((ref) => (q.pairs ? fullWord(ref) : `<p class="center">${te(items.get(ref).script, 'huge')}</p><p class="center">${latn(items.get(ref).roman[0])} · ${esc(items.get(ref).gloss[0])}</p>`)).join('')}`,
      resp: `<p><strong>Read it. This step is not scored.</strong></p>
        <p class="muted">${noVoice ? 'Sound steps show as a reading version when this device cannot play Telugu.' : 'Sound steps show as a reading version while Sound is off.'}</p>
        <div class="aid"><strong>Mockup only</strong>Want to try the question anyway?
          <p><button type="button" class="btn" data-action="lesson.force">Try the question</button></p></div>
        ${footer(index, primary('Continue', 'lesson.skip'))}`,
    };
  }

  /** The radio list of a recognition or listening step. */
  function choices(step, answerFacet, readOnly) {
    const q = step.quiz;
    const audio = answerFacet === 'audio';
    return `<fieldset class="plain"><legend class="sm muted">${q.type === 'listening' ? 'Which one did you hear?' : audio ? 'Which sound is it?' : 'Choose one'}</legend>
      ${step.options
        .map((ref, i) => {
          const done = step.closed || readOnly;
          const cls =
            done && ref === q.target ? 'right' : done && ref === step.chosen ? 'wrong' : '';
          const mark =
            done && ref === q.target
              ? 'Correct answer'
              : done && ref === step.chosen
                ? 'Your answer'
                : '';
          const locked = done || (audio && !step.played[ref] && voiceUsable());
          const text = audio ? `Choice ${i + 1}` : facet(ref, answerFacet);
          return `${audio && !done ? audioButton(ref, `Play choice ${i + 1}`, { step }) : ''}
            <label class="choice ${cls}">
              <input type="radio" name="choice" value="${ref}" data-change="lesson.choose" ${step.chosen === ref ? 'checked' : ''} ${locked ? 'disabled' : ''} />
              ${text}
              <span class="mark">${mark}</span>
            </label>`;
        })
        .join('')}
      ${audio && !step.closed ? '<p class="sm muted">Play a choice before you can pick it.</p>' : ''}
    </fieldset>`;
  }

  function feedback(step) {
    const q = step.quiz;
    if (!step.outcome) return '';
    if (step.outcome === 'correct') {
      return `<div class="box ok" role="status"><strong>${icon('check')} Right.</strong>
        ${q.type === 'recall' && step.note ? `<p>${step.note}</p>` : ''}${fullWord(q.target)}</div>`;
    }
    if (step.outcome === 'wrong') {
      return `<div class="box bad" role="status"><strong>${icon('cross')} Not quite</strong>
        ${q.type === 'recall' ? `<p>You typed <strong>${esc(step.typed)}</strong>.</p>` : ''}
        <p>The answer is:</p>${fullWord(q.target)}
        ${q.type === 'recall' && items.get(q.target).roman.length > 1 ? `<p>Also accepted: ${latn(items.get(q.target).roman.slice(1).join(', '))}</p>` : ''}</div>`;
    }
    return `<div class="box" role="status"><strong>${icon('info')} Counted as a hint</strong><p>The answer is:</p>${fullWord(q.target)}</div>`;
  }

  /* ---------- the typed answer ---------- */
  const latin = (text) =>
    String(text)
      .normalize('NFC')
      .toLowerCase()
      .replace(/[.,?!'’]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  const telugu = (text) =>
    String(text)
      .normalize('NFC')
      .replace(/\u200C|\u200D|[.,?!]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  function accepted(q) {
    const refs = [q.target, ...(q.accepts ?? [])];
    const list = [];
    for (const ref of refs) {
      const item = items.get(ref);
      list.push(item);
      for (const form of item.forms ?? []) {
        if (['short', 'colloquial'].includes(form.kind)) list.push(form);
      }
    }
    return list;
  }

  function judge(step) {
    const q = step.quiz;
    const typed = step.typed ?? '';
    const isTelugu = /[ఀ-౿]/.test(typed);
    const isLatin = /[a-z]/i.test(typed);
    if (!typed.trim()) {
      step.ask = 'Type an answer first, or press “Show answer”.';
      return;
    }
    if (isTelugu === isLatin) {
      step.ask = 'Type the word in Telugu letters or English letters.';
      return;
    }
    step.ask = '';
    const match = accepted(q).some((spell) =>
      isTelugu
        ? [spell.script, ...(spell.also ?? [])].some((s) => telugu(s) === telugu(typed))
        : [...spell.roman, spell.iso].some((s) => latin(s) === latin(typed)),
    );
    const main = items.get(q.target).roman[0];
    step.note =
      match && !isTelugu && latin(typed) !== latin(main)
        ? `You typed <strong>${esc(typed)}</strong>. That spelling is accepted. Main spelling: <strong lang="te-Latn">${esc(main)}</strong>.`
        : '';
    settle(step, match ? 'correct' : 'wrong');
  }

  function quiz(step, index, readOnly) {
    const q = step.quiz;
    const target = q.target ? items.get(q.target) : null;
    if (q.type === 'tracing') return tracing(step, index, readOnly);
    if (!readOnly && reading(step)) return readingVersion(step, index);
    if (q.type === 'matching') return matching(step, index, readOnly);

    const audioStep = usesAudio(q);
    let stim;
    let resp = '';
    if (q.type === 'recall') {
      const context = [
        OT.data.kin[q.target] ? `Kin term · ${OT.data.kin[q.target]}` : '',
        target.register ? `${target.register} register` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      stim = `<h1>Type the ${wordOf(target)}</h1>
        <p class="mid" lang="en"><strong>${esc(target.gloss[0])}</strong></p>
        <p class="muted">${esc(context)}</p>`;
      if (!readOnly) {
        resp += `<form data-submit="lesson.check" novalidate>
          <label class="field">Type the Telugu ${wordOf(target)}
            <input type="text" id="answer" data-input="lesson.type" value="${esc(step.typed ?? '')}" autocomplete="off" autocapitalize="off" spellcheck="false" ${step.closed ? 'readonly' : ''} />
            <span class="hint">English letters, or your phone’s Telugu keyboard.</span>
          </label>
          <p class="err" role="alert">${esc(step.ask ?? '')}</p>
        </form>`;
      } else if (step.typed) {
        resp += `<p>You typed <strong>${esc(step.typed)}</strong>.</p>`;
      }
    } else if (q.type === 'listening') {
      const what =
        q.answer === 'gloss' ? 'meaning' : wordOf(target) === 'letter' ? 'letter' : 'word';
      stim = `<h1>Listen, then choose the ${what}</h1>
        ${audioButton(q.target, `Play audio, step ${index + 1}`, { step })}
        ${draftAudio()}`;
      resp += choices(step, q.answer, readOnly);
    } else {
      const what = {
        gloss: 'meaning',
        script: target.akshara ? 'letter' : 'word',
        romanization: 'romanization',
        audio: 'sound',
      }[q.answer];
      const prompt =
        q.prompt === 'script'
          ? `<p class="center">${te(target.script, 'huge')}</p>`
          : q.prompt === 'audio'
            ? audioButton(q.target, `Play audio, step ${index + 1}`, { step }) + draftAudio()
            : `<p class="center mid"><strong>${facet(q.target, q.prompt)}</strong></p>`;
      stim = `<h1>Choose the ${what}</h1>${prompt}`;
      resp += q.answer === 'audio' ? draftAudio() : '';
      resp += choices(step, q.answer, readOnly);
    }

    if (!readOnly) {
      resp += feedback(step);
      if (step.closed) {
        resp += footer(index, primary('Continue', 'lesson.next'));
      } else {
        const hint = step.hinted
          ? '<p class="sm">This step now counts as a hint. You can still answer.</p>'
          : index > 0
            ? '<p class="sm muted">Back before you answer counts as a hint.</p>'
            : '';
        const ready = q.type === 'recall' || step.chosen;
        resp +=
          hint +
          footer(
            index,
            primary('Check', 'lesson.check', !ready),
            `<div class="actions">
              <button type="button" class="btn ghost" data-action="lesson.reveal">Show answer</button>
              ${audioStep ? '<button type="button" class="btn ghost" data-action="lesson.skip">Skip this step</button><button type="button" class="btn ghost" data-action="lesson.sound-off">Turn sound steps off</button>' : ''}
            </div>`,
          );
      }
    } else {
      resp += step.outcome ? feedback(step) : '<p>You skipped this step.</p>';
    }
    return { stim, resp };
  }

  function matching(step, index, readOnly) {
    const q = step.quiz;
    const done = step.closed || readOnly;
    const rows = step.options
      .map((ref, i) => {
        const left =
          q.left === 'audio'
            ? audioButton(ref, `Play ${i + 1}`, { cls: 'btn', step })
            : facet(ref, q.left);
        const locked = done || (q.left === 'audio' && !step.played[ref] && voiceUsable());
        const options = step.order
          .map(
            (other) =>
              `<option value="${other}" ${step.picks[ref] === other ? 'selected' : ''}>${esc(items.get(other)[q.right === 'script' ? 'script' : q.right === 'gloss' ? 'gloss' : 'roman'].toString().split(',')[0])}</option>`,
          )
          .join('');
        const verdict = done
          ? `<p class="verdict">${step.picks[ref] === ref ? `${icon('check')} Right` : step.picks[ref] ? `${icon('cross')} Wrong` : 'No answer'}</p>`
          : '';
        return `<div class="pair">${left}
          <select aria-label="Match for ${q.left === 'audio' ? `sound ${i + 1}` : `row ${i + 1}`}" data-change="lesson.pair" data-id="${ref}" ${q.right === 'script' ? 'lang="te"' : ''} ${locked ? 'disabled' : ''}>
            <option value="">Choose</option>${options}
          </select>${verdict}</div>`;
      })
      .join('');
    const right = step.options.filter((ref) => step.picks[ref] === ref).length;
    let resp = `${q.left === 'audio' ? draftAudio() + (done ? '' : '<p class="sm muted">Play a sound before you can pick its match.</p>') : ''}${rows}`;
    if (done) {
      resp += `<div class="box" role="status"><strong>${right} of ${step.options.length} pairs right on the first try</strong>${step.options.map(fullWord).join('')}</div>`;
    }
    if (!readOnly) {
      const full = step.options.every((ref) => step.picks[ref]);
      resp += step.closed
        ? footer(index, primary('Continue', 'lesson.next'))
        : footer(
            index,
            primary('Check', 'lesson.check', !full),
            `<div class="actions"><button type="button" class="btn ghost" data-action="lesson.reveal">Show answer</button>${usesAudio(q) ? '<button type="button" class="btn ghost" data-action="lesson.skip">Skip this step</button>' : ''}</div>`,
          );
    }
    return { stim: '<h1>Match</h1><p>Choose the match for each one.</p>', resp };
  }

  function tracing(step, index, readOnly) {
    const item = items.get(step.quiz.target);
    // "Done" is first for the keyboard. "Back" shows to its left.
    const actions = readOnly
      ? ''
      : `<div class="actions">${primary('Done', 'lesson.done')}
          ${index > 0 ? '<button type="button" class="btn back-second" data-action="lesson.back">Back</button>' : ''}</div>
        <button type="button" class="btn ghost" data-action="lesson.clear">Clear</button>`;
    return {
      stim: `<p class="muted">Practice · not scored</p><h1>Trace the letter</h1>
        <p>${latn(item.roman[0])} · ${esc(item.gloss[0])}. You can press Done with no tracing.</p>${actions}`,
      resp: `<div class="trace">${te(item.script)}<canvas role="img" aria-label="Tracing area for the letter ${esc(item.roman[0])}" width="560" height="560"></canvas></div>`,
    };
  }

  function canvasSetup() {
    const canvas = document.querySelector('.trace canvas');
    if (!canvas) return;
    const step = play.steps[play.view ?? play.pos];
    const ctx = canvas.getContext('2d');
    step.strokes ??= [];
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = getComputedStyle(canvas).color;
      for (const stroke of step.strokes) {
        ctx.beginPath();
        stroke.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        if (stroke.length === 1) ctx.lineTo(stroke[0][0] + 0.1, stroke[0][1]);
        ctx.stroke();
      }
    };
    const point = (event) => {
      const box = canvas.getBoundingClientRect();
      return [
        ((event.clientX - box.left) / box.width) * canvas.width,
        ((event.clientY - box.top) / box.height) * canvas.height,
      ];
    };
    let current = null;
    canvas.addEventListener('pointerdown', (event) => {
      canvas.setPointerCapture?.(event.pointerId);
      current = [point(event)];
      step.strokes.push(current);
      draw();
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!current) return;
      current.push(point(event));
      draw();
    });
    for (const type of ['pointerup', 'pointercancel']) {
      canvas.addEventListener(type, () => (current = null));
    }
    draw();
  }

  /* ---------- start and end ---------- */
  function startScreen() {
    const { lesson } = play;
    const words = lesson.newItems?.length ?? 0;
    const sound = lesson.steps.some((s) => usesAudio(s.quiz));
    return {
      screen: `lesson/${lesson.id}/start`,
      label: `Lesson start: ${lesson.title}`,
      html: `<div class="lbanner">${OT.banner()}</div>
        ${panes(
          `<p class="muted">${lesson.strand === 'script' ? 'Script' : 'Speech'} lesson</p>
           <h1>${esc(lesson.title)}</h1>
           <ul>${words ? `<li>${words} new ${lesson.strand === 'script' ? 'letters' : 'words'}</li>` : ''}
             <li>${lesson.steps.length} steps</li>
             ${sound ? '<li>Some steps use sound. Each one has a skip.</li>' : ''}
             <li>Works offline</li></ul>`,
          `<h2>Before you start</h2>
           <div class="row">${OT.chip('romanization', 'Romanization')}${OT.chip('english', 'English')}${OT.chip('sound', 'Sound')}</div>
           ${L().startTipSeen ? '' : '<div class="box"><p>You can hide the romanization and the English at any time. A quiz question always shows. You can also turn sound steps off.</p><button type="button" class="btn ghost" data-action="lesson.tip">Got it</button></div>'}
           ${sound ? OT.voiceNote() : ''}
           <div class="actions">
             <button type="button" class="btn" data-action="lesson.leave">Back</button>
             ${primary('Start lesson', 'lesson.start')}
           </div>`,
        )}`,
    };
  }

  function endScreen() {
    const { lesson, steps } = play;
    let right = 0;
    let review = 0;
    for (const step of steps) {
      for (const outcome of step.quiz?.type === 'matching'
        ? Object.values(step.results ?? {})
        : [step.outcome]) {
        if (outcome === 'correct') right += 1;
        if (outcome === 'wrong' || outcome === 'hint') review += 1;
      }
    }
    const install = `<div class="box accent"><h2>Install Other Tongue</h2><p>${OT.installText}</p>
      ${
        OT.isIos()
          ? OT.installSteps()
          : '<div class="actions"><button type="button" class="btn" data-action="out" data-message="In the real app, this opens your phone’s install box. Nothing is installed from this mockup.">Install</button><button type="button" class="btn" data-action="lesson.not-now">Not now</button></div>'
      }
      <p class="sm">You can install later from Help or Settings.</p></div>`;
    const dictionary = `<div class="box accent"><h2>Look up words</h2><p><strong class="sm">NEW</strong></p>
      <p>Your first words are in the dictionary.</p>
      <button type="button" class="btn" data-action="dict.open">Open the dictionary</button></div>`;
    const words = (lesson.newItems ?? []).map((ref) => items.get(ref)).filter(Boolean);
    return {
      screen: `lesson/${lesson.id}/complete`,
      label: `Lesson result: ${lesson.title}`,
      html: `<div class="lbanner">${OT.banner()}</div>
        ${panes(
          `<h1>${icon('check')} Lesson complete</h1>
           <p>${right} right, ${review} to review.</p>
           ${play.message === 'install' ? install : play.message === 'dictionary' ? dictionary : ''}
           <button type="button" class="btn primary wide" data-action="lesson.leave">Back to the path</button>
           <p class="center"><button type="button" class="btn ghost" data-action="lesson.open" data-id="${lesson.id}">Do the lesson again</button></p>`,
          words.length
            ? `<table><caption>Words in this lesson</caption>
                <thead><tr><th scope="col">Word</th><th scope="col">Romanization</th><th scope="col">Meaning</th></tr></thead>
                <tbody>${words.map((w) => `<tr><td>${te(w.script)}</td><td>${latn(w.roman[0])}</td><td>${esc(w.gloss[0])}</td></tr>`).join('')}</tbody></table>`
            : '',
        )}`,
    };
  }

  function finish() {
    const { id } = play.lesson;
    const count = (L().progress[id]?.count ?? 0) + 1;
    L().progress[id] = { done: true, started: true, count, date: OT.today() };
    L().everDone[id] = true;
    // One message at each lesson end: install first, then the dictionary.
    const messages = L().messages;
    play.message = !messages.install ? 'install' : !messages.dictionary ? 'dictionary' : null;
    if (play.message) messages[play.message] = true;
    OT.save();
  }

  OT.views['learner/lesson'] = (route) => {
    if (!play || play.lesson.id !== route.id) begin(route.id);
    const { lesson, steps, pos, view } = play;
    if (pos === -1) return startScreen();
    if (pos >= steps.length) return endScreen();
    const index = view ?? pos;
    const step = steps[index];
    if (step.quiz?.type === 'matching') step.order ??= OT.shuffle(step.quiz.pairs);
    const readOnly = view !== null;
    const part =
      step.kind === 'present'
        ? present(step, index, readOnly)
        : step.kind === 'note'
          ? noteStep(step, index, readOnly)
          : quiz(step, index, readOnly);
    if (readOnly) {
      part.stim = `<p class="box"><strong>Earlier step. Read only.</strong> Your answer stays as scored.</p>
        ${steps[pos].hinted ? `<p class="sm">You looked back before you answered step ${pos + 1}. Step ${pos + 1} now counts as a hint.</p>` : ''}${part.stim}`;
      part.resp += `<div class="actions">
        ${index > 0 ? '<button type="button" class="btn" data-action="lesson.back">Back</button>' : ''}
        ${index < pos - 1 ? '<button type="button" class="btn" data-action="lesson.forward">Next step</button>' : ''}
        ${primary(`Return to step ${pos + 1}`, 'lesson.return')}</div>`;
    }
    const type = step.quiz
      ? reading(step) && !readOnly
        ? 'reading-version'
        : step.quiz.type
      : step.kind;
    return {
      screen: `lesson/${lesson.id}/step-${index + 1}-${type}${readOnly ? '-earlier' : ''}${step.closed ? '-result' : ''}`,
      label: `Lesson “${lesson.title}”, step ${index + 1} (${type.replace('-', ' ')})`,
      html: head(index, steps.length) + panes(part.stim, part.resp),
      after: canvasSetup,
    };
  };

  /* ---------- actions ---------- */
  const current = () => play.steps[play.view ?? play.pos];
  const redraw = (options) => OT.render(options);
  const move = () => {
    OT.speech.stop();
    OT.render({ top: true });
  };
  function forward() {
    play.pos += 1;
    if (play.pos >= play.steps.length) finish();
    move();
  }

  OT.actions['lesson.start'] = () => {
    const id = play.lesson.id;
    L().progress[id] = { ...(L().progress[id] ?? { done: false, count: 0 }), started: true };
    OT.save();
    play.pos = 0;
    move();
  };
  OT.actions['lesson.tip'] = () => {
    L().startTipSeen = true;
    OT.save();
    redraw();
  };
  OT.actions['lesson.next'] = forward;
  OT.actions['lesson.done'] = forward;
  OT.actions['lesson.skip'] = () => {
    const step = current();
    step.closed = true;
    forward();
  };
  OT.actions['lesson.force'] = () => {
    current().forced = true;
    redraw({ focus: 'h1' });
  };
  OT.actions['lesson.tile'] = (el) => {
    current().tile = Number(el.dataset.id);
    redraw();
  };
  OT.actions['lesson.clear'] = () => {
    current().strokes = [];
    redraw();
  };
  OT.actions['lesson.sound-off'] = () => {
    L().sound = false;
    OT.save();
    redraw({ focus: 'h1' });
  };
  OT.actions['lesson.choose'] = (el) => {
    current().chosen = el.value;
    redraw();
  };
  OT.actions['lesson.pair'] = (el) => {
    current().picks[el.dataset.id] = el.value;
    redraw();
  };
  OT.actions['lesson.type'] = (el) => (current().typed = el.value);
  OT.actions['lesson.check'] = () => {
    const step = current();
    const q = step.quiz;
    if (step.closed) return;
    if (q.type === 'recall') judge(step);
    else if (q.type === 'matching') {
      if (!step.options.every((ref) => step.picks[ref])) return;
      step.results = {};
      for (const ref of step.options) {
        const outcome = step.picks[ref] === ref ? 'correct' : 'wrong';
        step.results[ref] = step.results[ref] ?? outcome;
        count(step, ref, outcome);
      }
      step.closed = true;
    } else {
      if (!step.chosen) return;
      settle(step, step.chosen === q.target ? 'correct' : 'wrong');
    }
    redraw({ focus: step.closed ? 'lesson.next||' : 'answer' });
  };
  OT.actions['lesson.reveal'] = () => {
    const step = current();
    if (step.quiz.type === 'matching') {
      step.results = Object.fromEntries(step.options.map((ref) => [ref, 'hint']));
      for (const ref of step.options) count(step, ref, 'hint');
      step.picks = {};
      step.closed = true;
    } else {
      step.chosen = null;
      settle(step, 'hint');
    }
    redraw({ focus: 'lesson.next||' });
  };

  /** "Back", and the back gesture of the phone. */
  function back() {
    const index = play.view ?? play.pos;
    if (index === 0) return OT.open({ name: 'leave' });
    const step = play.steps[play.pos];
    if (play.view === null && scored(step) && !answered(step) && !reading(step) && !step.hinted) {
      step.hinted = true;
      step.outcome = 'hint';
      if (step.quiz.type === 'matching') {
        step.results = Object.fromEntries(step.options.map((ref) => [ref, 'hint']));
      } else count(step, step.quiz.target, 'hint');
      // The step stays open. The outcome stays "hint".
    }
    play.view = index - 1;
    move();
  }
  OT.actions['lesson.back'] = back;
  OT.actions['lesson.forward'] = () => {
    play.view += 1;
    if (play.view >= play.pos) play.view = null;
    move();
  };
  OT.actions['lesson.return'] = () => {
    play.view = null;
    move();
  };
  /** True if the back gesture was used up inside the lesson. */
  OT.lessonBack = () => {
    if (!play || OT.route.name !== 'lesson' || play.pos < 0 || play.pos >= play.steps.length)
      return false;
    if (OT.overlay) OT.close();
    else back();
    return true;
  };

  OT.overlays.leave = () => ({
    screen: 'leave-lesson-dialog',
    label: 'Dialog: leave this lesson',
    html: `<h2 id="dlg-title" tabindex="-1">Leave this lesson?</h2>
      <p>Your place in the lesson is not saved. Next time, the lesson starts again at step 1.</p>
      <button type="button" class="btn primary" data-action="overlay.close">Keep learning</button>
      <button type="button" class="btn" data-action="lesson.leave">Leave lesson</button>`,
  });
  OT.actions['lesson.ask-leave'] = () => OT.open({ name: 'leave' });
  OT.actions['lesson.leave'] = () => {
    play = null;
    OT.go({ app: 'learner', name: 'home', tab: 'lessons' });
  };
  OT.actions['lesson.not-now'] = () => {
    play.message = null;
    redraw({ focus: 'lesson.leave||' });
  };

  /* ---------- sound ---------- */
  function speakRef(ref) {
    const step = current();
    const done = (ok) => {
      if (ok && step) step.played[ref] = true;
      if (OT.route.name === 'lesson') redraw();
    };
    if (OT.speech.speak(items.get(ref).script, { rate: L().slow ? 0.75 : 1, id: ref, done })) {
      redraw();
    }
  }
  OT.actions['lesson.play'] = (el) => {
    const ref = el.dataset.id;
    if (OT.speech.playing === ref) {
      OT.speech.stop();
      return redraw();
    }
    if (!L().voiceCheck) return OT.open({ name: 'voice-check', ref });
    speakRef(ref);
  };
  OT.overlays['voice-check'] = () => ({
    screen: 'sound-check-dialog',
    label: 'Dialog: check the sound',
    html: `<h2 id="dlg-title" tabindex="-1">Check the sound</h2>
      <p><span class="tag">Draft audio</span> device voice (synthetic)</p>
      <button type="button" class="btn" data-action="lesson.test-word">${icon('play')}Play a test word</button>
      <p><strong>Did you hear Telugu?</strong></p>
      <button type="button" class="btn primary" data-action="lesson.voice" data-value="yes">Yes, continue</button>
      <button type="button" class="btn" data-action="lesson.voice" data-value="no">No, that was not Telugu</button>
      <button type="button" class="btn" data-action="lesson.voice" data-value="cannot-hear">I cannot hear audio</button>
      <p class="sm muted">If you cannot hear audio, sound steps are off. A step with sound then shows as a reading version, not scored. The Sound button at the top changes this.</p>`,
  });
  OT.actions['lesson.test-word'] = () => OT.speech.speak('నమస్కారం');
  OT.actions['lesson.voice'] = (el) => {
    const answer = el.dataset.value;
    const ref = OT.overlay.ref;
    L().voiceCheck = answer;
    if (answer === 'cannot-hear') L().sound = false;
    OT.save();
    OT.close();
    if (answer === 'yes') speakRef(ref);
  };
})();
