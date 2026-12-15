/* The mockup itself: the start screen, the comments and the event wiring. */
(function () {
  'use strict';

  const OT = window.OT;
  const { esc } = OT;
  const $ = OT.$;

  /* ---------- comments: kept on the phone, then sent to the computer ---------- */
  const KEY = 'ot-mockup-comments';
  let comments = OT.store.get(KEY, []);
  const session = OT.store.get('ot-mockup-session', null) ?? OT.id();
  OT.store.set('ot-mockup-session', session);
  const keep = () => OT.store.set(KEY, comments);
  const unsent = () => comments.filter((c) => c.status === 'waiting');

  let sending = false;
  async function flush() {
    if (sending) return;
    sending = true;
    let changed = false;
    for (const item of unsent()) {
      const record = { ...item };
      delete record.status;
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), 8000);
      try {
        const response = await fetch('comments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
          signal: stop.signal,
        });
        if (response.ok) item.status = 'saved';
        else if (response.status === 400 || response.status === 413) item.status = 'refused';
        else break;
        changed = true;
      } catch {
        break;
      } finally {
        clearTimeout(timer);
      }
    }
    sending = false;
    if (changed) {
      keep();
      updateMenu();
      if (OT.route.app === 'mockup' && OT.route.name === 'comments') {
        const active = document.activeElement;
        if (!active || active.tagName !== 'TEXTAREA') OT.render();
      }
    }
  }
  setInterval(flush, 15000);
  window.addEventListener('online', flush);
  document.addEventListener('visibilitychange', flush);

  async function addComment({ text, rating, screen, app }) {
    const item = {
      id: OT.id(),
      session,
      app,
      screen: screen.id.slice(0, 120),
      screenLabel: screen.label.slice(0, 200),
      rating,
      text,
      time: new Date().toISOString(),
      status: 'waiting',
    };
    comments.push(item);
    keep();
    updateMenu();
    await flush();
    OT.toast(
      item.status === 'saved'
        ? 'Comment saved. Thank you.'
        : 'Comment kept on this phone. It will be sent when the computer can be reached.',
    );
  }

  /* ---------- the comment box ---------- */
  const dialog = $('#cdialog');
  let about = null;
  function openComment() {
    closeMenu();
    const screen = { ...OT.screen };
    if (about?.screen.id !== screen.id) {
      $('#cform').reset();
      $('#cerr').textContent = '';
    }
    about = { screen, app: OT.route.app };
    $('#cwhere').textContent = `About: ${screen.label}`;
    // The heading takes the focus, so the phone keyboard does not cover the buttons at once.
    dialog.showModal();
    fitDialog();
  }
  /** Keeps the whole comment box above the phone keyboard. It scrolls if the space is small. */
  function fitDialog() {
    const view = window.visualViewport;
    if (!view || !dialog.open) return;
    dialog.style.marginTop = `${view.offsetTop + 8}px`;
    dialog.style.maxHeight = `${view.height - 16}px`;
  }
  window.visualViewport?.addEventListener('resize', () => {
    fitDialog();
    if (dialog.open && document.activeElement?.id === 'ctext') {
      $('#ctext').scrollIntoView({ block: 'nearest' });
    }
  });
  window.visualViewport?.addEventListener('scroll', fitDialog);
  $('#ccancel').addEventListener('click', () => dialog.close());
  $('#cform').addEventListener('submit', (event) => {
    event.preventDefault();
    const text = $('#ctext').value.trim();
    const rating = $('#cform').elements.rating.value;
    if (!text && !rating) {
      $('#cerr').textContent = 'Write something, or pick one of the three choices.';
      return;
    }
    dialog.close();
    addComment({ text, rating, ...about });
    about = null;
    $('#cform').reset();
    $('#cerr').textContent = '';
  });
  OT.actions['mockup.comment'] = openComment;

  /* ---------- menu ---------- */
  const menu = $('#mmenu');
  const menuButton = $('.mmore');
  function updateMenu() {
    menuButton.textContent = comments.length ? `Menu (${comments.length})` : 'Menu';
    menuButton.setAttribute(
      'aria-label',
      comments.length ? `Menu, ${OT.plural(comments.length, 'comment', 'comments')}` : 'Menu',
    );
  }
  function closeMenu() {
    menu.hidden = true;
    menuButton.setAttribute('aria-expanded', 'false');
  }
  OT.actions['mockup.menu'] = () => {
    if (!menu.hidden) return closeMenu();
    menu.innerHTML = `
      <button type="button" class="btn" data-action="mockup.go" data-value="comments">My comments (${comments.length})</button>
      <button type="button" class="btn" data-action="mockup.go" data-value="finish">I am finished: anything else?</button>
      <button type="button" class="btn" data-action="mockup.go" data-value="start">About this mockup</button>`;
    menu.hidden = false;
    menuButton.setAttribute('aria-expanded', 'true');
    menu.querySelector('button').focus();
  };
  OT.actions['mockup.go'] = (el) => {
    closeMenu();
    OT.go({ app: 'mockup', name: el.dataset.value });
  };
  OT.actions['mockup.app'] = (el) => {
    closeMenu();
    const app = el.dataset.app;
    const home =
      app === 'portal'
        ? { app, name: 'queue' }
        : { app, name: OT.state.learner.signedIn ? 'home' : 'signin', tab: 'lessons' };
    // A second tap on the part that is open goes to its first page.
    OT.go(OT.route.app === app ? home : (OT.last[app] ?? home));
  };

  /* ---------- start screen ---------- */
  OT.views['mockup/start'] = () => {
    const voice = {
      ready:
        '<p><strong>Sound check:</strong> a Telugu voice was found on this device.</p><p><button type="button" class="btn" data-action="mockup.test-voice">Play a test word</button></p>',
      none: '<p><strong>Sound check: no Telugu voice on this device.</strong> Nothing will play. Listening questions show as reading pages. Please try on a phone if you can.</p>',
      checking: '<p><strong>Sound check:</strong> looking for a Telugu voice…</p>',
    }[OT.speech.status];
    return {
      screen: 'start',
      label: 'Start screen of the mockup',
      html: `<main class="page">
        <h1>Try Other Tongue</h1>
        <p>This is a <strong>mockup</strong>, not the real app. It is for you to try and to tell us what you think.</p>
        <ul>
          <li>The data is made up.</li>
          <li>Your progress and answers are <strong>not saved for real</strong>.</li>
          <li>Your <strong>comments are saved</strong>, on the computer that runs this page.</li>
          <li>The Telugu is a draft. Please tell us when it is wrong.</li>
        </ul>
        <h2>How to comment</h2>
        <p>Press the orange <strong>Comment</strong> button at the top, on any screen. Say what confused you, what you liked, or what Telugu is wrong.</p>
        <h2>What to try</h2>
        <h3>1. The learner app</h3>
        <ol>
          <li>Sign in (it is filled in for you).</li>
          <li>Do the first lesson, “Greetings: what is your name?”.</li>
          <li>Search the dictionary, for example <span lang="te-Latn">namaste</span>, and open a word. If you see no words, press “Show all words”.</li>
          <li>Open the “Script” tab and try “Vowel letters: the first three”.</li>
        </ol>
        <button type="button" class="btn primary wide" data-action="mockup.app" data-app="learner">Try the learner app</button>
        <h3>2. The review page for native speakers</h3>
        <ol>
          <li>Read the notice and tick the box.</li>
          <li>Answer a few items, and try “Not sure” and “Skip”.</li>
          <li>Try a listening clip.</li>
        </ol>
        <button type="button" class="btn primary wide" data-action="mockup.app" data-app="portal">Try the speaker review</button>
        <div class="box">${voice}</div>
        <p class="sm muted">Use the “Learner” and “Review” buttons at the top to switch. “Menu” holds your comments. Please do not write names, addresses or phone numbers in a comment.</p>
      </main>`,
    };
  };
  OT.actions['mockup.test-voice'] = () => OT.speech.speak('నమస్కారం');

  /* ---------- my comments and the end of the visit ---------- */
  const RATING = { works: 'Works', confusing: 'Confusing', 'wrong-telugu': 'Wrong Telugu' };
  const STATUS = {
    saved: 'Saved on the computer',
    waiting: 'Only on this phone so far',
    refused: 'The computer did not accept this one. Please copy it.',
  };
  const asText = () =>
    comments
      .map(
        (c) =>
          `[${c.time}] ${c.screenLabel} (${c.screen})${c.rating ? ` - ${RATING[c.rating]}` : ''}\n${c.text}`,
      )
      .join('\n\n');

  function commentsPage(finishing) {
    const list = [...comments].reverse();
    const anything = `<h2>Anything else?</h2>
      <p>Before you close: is there anything more that you want to tell us? For example, what you would use it for, or what is missing.</p>
      <label class="field">Anything else<textarea id="else" rows="5" maxlength="3000"></textarea></label>
      <p class="err" id="else-err" role="alert"></p>
      <button type="button" class="btn primary wide" data-action="mockup.else">Send</button>`;
    const mine = `<h2>My comments (${comments.length})</h2>
      ${
        unsent().length
          ? `<p class="box warn">${OT.plural(unsent().length, 'comment is', 'comments are')} only on this phone. Keep this page open, or copy them.</p>
             <button type="button" class="btn" data-action="mockup.retry">Try sending again</button>`
          : ''
      }
      ${
        list.length
          ? `<ul class="plainlist commentlist">${list
              .map(
                (c) => `<li><strong>${esc(c.screenLabel)}</strong>
                  <br />${c.rating ? `<span class="tag plain">${RATING[c.rating] ?? ''}</span> ` : ''}<span class="sm muted">${esc(new Date(c.time).toLocaleString('en-US'))} · ${STATUS[c.status] ?? ''}</span>
                  <p class="text">${esc(c.text)}</p></li>`,
              )
              .join('')}</ul>
            <div class="actions">
              <button type="button" class="btn" data-action="mockup.copy">Copy all</button>
              <button type="button" class="btn" data-action="mockup.download">Download</button>
            </div>
            <div id="export"></div>`
          : '<p>No comments yet.</p>'
      }`;
    return `<main class="page">
      <h1>${finishing ? 'Thank you' : 'My comments'}</h1>
      ${finishing ? anything + mine : mine + anything}
    </main>`;
  }
  OT.views['mockup/comments'] = () => ({
    screen: 'my-comments',
    label: 'My comments',
    html: commentsPage(false),
  });
  OT.views['mockup/finish'] = () => ({
    screen: 'anything-else',
    label: 'End of the visit: anything else?',
    html: commentsPage(true),
  });
  OT.actions['mockup.else'] = async () => {
    const text = $('#else').value.trim();
    if (!text) {
      $('#else-err').textContent = 'Write something first.';
      return;
    }
    $('#else').value = '';
    await addComment({
      text,
      rating: '',
      app: 'mockup',
      screen: { id: 'mockup/anything-else', label: 'Anything else?' },
    });
    OT.render();
  };
  OT.actions['mockup.retry'] = async () => {
    await flush();
    OT.toast(unsent().length ? 'Still cannot reach the computer.' : 'All sent.');
    OT.render();
  };
  function showExport() {
    const box = $('#export');
    box.innerHTML =
      '<p class="sm">You can also press and hold the text to copy it.</p><textarea class="export" readonly aria-label="All comments as text"></textarea>';
    const area = box.querySelector('textarea');
    area.value = asText();
    return area;
  }
  OT.actions['mockup.copy'] = async () => {
    const area = showExport();
    try {
      // Only on https or localhost.
      await navigator.clipboard.writeText(area.value);
      return OT.toast('Copied.');
    } catch {
      area.focus();
      area.select();
      let copied = false;
      try {
        copied = document.execCommand('copy');
      } catch {
        /* The person copies it by hand. */
      }
      OT.toast(copied ? 'Copied.' : 'Press and hold the text to copy it.');
    }
  };
  OT.actions['mockup.download'] = () => {
    const url = URL.createObjectURL(new Blob([asText()], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'other-tongue-comments.txt';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showExport();
  };

  /* ---------- wiring ---------- */
  const run = (name, el, event) => name && OT.actions[name]?.(el, event);

  document.addEventListener('click', (event) => {
    if (!menu.hidden && !menu.contains(event.target) && !menuButton.contains(event.target)) {
      closeMenu();
    }
    const el = event.target.closest('[data-action]');
    if (el && !el.disabled) run(el.dataset.action, el, event);
  });
  document.addEventListener('change', (event) => {
    run(event.target.dataset?.change, event.target, event);
  });
  document.addEventListener('input', (event) => {
    run(event.target.dataset?.input, event.target, event);
  });
  document.addEventListener('submit', (event) => {
    const name = event.target.dataset?.submit;
    if (!name) return;
    event.preventDefault();
    run(name, event.target, event);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || dialog.open) return;
    if (!menu.hidden) {
      closeMenu();
      menuButton.focus();
    } else if (OT.overlay) OT.close();
  });
  window.addEventListener('popstate', (event) => {
    closeMenu();
    if (dialog.open) dialog.close();
    // Inside a lesson, the back gesture goes one step back.
    const inLesson = OT.route;
    if (event.state?.route?.name !== 'lesson' && OT.lessonBack()) {
      history.pushState({ route: inLesson }, '');
      return;
    }
    OT.overlay = null;
    OT.speech.stop();
    OT.route = event.state?.route ?? { app: 'mockup', name: 'start' };
    OT.render({ top: true });
  });
  window.matchMedia('(min-width: 52rem)').addEventListener?.('change', () => OT.render());

  OT.applyTheme();
  updateMenu();
  // A reload starts at the top of the start screen, not where the old page was scrolled.
  history.scrollRestoration = 'manual';
  history.replaceState({ route: OT.route }, '');
  OT.render();
  OT.voiceReady.then(() => {
    const typing = document.activeElement?.tagName === 'INPUT';
    if (!typing && !OT.overlay) OT.render();
  });
  flush();
})();
