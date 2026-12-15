/* Dictionary search, categories and word pages (design 6l7.34 option A, docs/specs/dictionary.md). */
(function () {
  'use strict';

  const OT = window.OT;
  const { data, esc, te, latn, icon } = OT;
  const L = () => OT.state.learner;
  const { items, lessons } = OT.content;

  let query = '';
  let shown = 50;

  /* ---------- match strings (spec sections 4 to 7) ---------- */
  const script = (s) => String(s).normalize('NFC').replace(/[‌‍]/g, '').trim();
  const latin = (s) =>
    String(s)
      .normalize('NFC')
      .toLowerCase()
      .replace(/[.,?!]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  const key = (s) =>
    s
      .replace(/w/g, 'v')
      .replace(/([bcdgjkpst])h/g, '$1')
      .replace(/([a-z])\1+/g, '$1');
  const english = (s) =>
    String(s)
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z]+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);

  const visible = () =>
    data.lexemes.filter((l) => l.pos !== 'akshara' && (L().drafts || l.state !== 'draft'));

  function outcome(q) {
    const text = q.trim();
    if (!text) return 'empty';
    if (/\p{Nd}/u.test(text)) return 'digits';
    if (/[^\P{L}\p{Script=Latin}\p{Script=Telugu}]/u.test(text)) return 'other-script';
    const hasTelugu = /[ఀ-౿]/.test(text);
    if (hasTelugu && /[a-z]/i.test(text)) return 'mixed';
    if (hasTelugu) return script(text) ? 'hits' : 'empty';
    return latin(text).replace(/[^a-z]/g, '').length < 2 ? 'short' : 'hits';
  }

  /** The best match of one entry: rank, lexeme or form, length and position. */
  function match(lexeme, q) {
    const isScript = /[ఀ-౿]/.test(q);
    const found = [];
    const add = (rank, onForm, text, position, field, holder) =>
      found.push({ rank, onForm, length: text.length, position, field, holder, text });
    [lexeme, ...(lexeme.forms ?? [])].forEach((holder, h) => {
      const onForm = h > 0 ? 1 : 0;
      if (isScript) {
        const needle = script(q);
        [holder.script, ...(holder.also ?? []), ...(holder.search ?? [])].forEach((value, i) => {
          const s = script(value);
          if (/\p{Nd}/u.test(s)) return;
          if (s === needle) add(1, onForm, s, i, 'script', holder);
          else if (s.startsWith(needle)) add(3, onForm, s, i, 'script', holder);
        });
        return;
      }
      const needle = latin(q);
      [...(holder.roman ?? []), holder.iso, ...(holder.search ?? [])]
        .filter(Boolean)
        .forEach((value, i) => {
          if (/[ఀ-౿]/.test(value)) return;
          const s = latin(value);
          if (s === needle) add(1, onForm, s, i, 'latin', holder);
          else if (s.startsWith(needle)) add(3, onForm, s, i, 'latin', holder);
          else if (key(s) === key(needle)) add(4, onForm, s, i, 'latin', holder);
          else if (key(s).startsWith(key(needle))) add(5, onForm, s, i, 'latin', holder);
        });
      const words = english(q);
      if (!words.length) return;
      (holder.gloss ?? []).forEach((value, i) => {
        const own = english(value);
        let rank = 0;
        if (own.join(' ') === words.join(' ')) rank = 1;
        else if (words.every((w) => own.includes(w))) rank = 2;
        else if (words.every((w) => own.some((o) => o.startsWith(w)))) rank = 3;
        if (rank) {
          add(rank, onForm, own.join(' '), i, 'english', holder);
          found[found.length - 1].original = value;
        }
      });
    });
    found.sort(
      (a, b) =>
        a.rank - b.rank || a.onForm - b.onForm || a.length - b.length || a.position - b.position,
    );
    return found[0] ?? null;
  }

  function search(q) {
    return visible()
      .map((lexeme) => ({ lexeme, hit: match(lexeme, q) }))
      .filter((r) => r.hit)
      .sort(
        (a, b) =>
          a.hit.rank - b.hit.rank ||
          a.hit.onForm - b.hit.onForm ||
          a.hit.length - b.hit.length ||
          a.hit.position - b.hit.position ||
          (a.lexeme.roman[0] < b.lexeme.roman[0] ? -1 : 1),
      );
  }

  /* ---------- drawing ---------- */
  /** Marks the matched start of a Telugu word, in whole aksharas only. */
  function marked(word, q) {
    const needle = script(q);
    if (!needle || !word.startsWith(needle)) return esc(word);
    let end = needle.length;
    while (end < word.length && (/[ఀ-ఄ఼ా-ౖ‌‍]/.test(word[end]) || word[end - 1] === '్')) end += 1;
    return `<mark>${esc(word.slice(0, end))}</mark>${esc(word.slice(end))}`;
  }

  const tag = (state) =>
    state === 'draft'
      ? '<span class="tag">Draft</span>'
      : state === 'agent-checked'
        ? `<span class="tag">${icon('warn')} Unverified</span>`
        : '';

  function row(lexeme, hit, learned) {
    const otherMeaning =
      hit?.field === 'english' && hit.original !== lexeme.gloss[0]
        ? `<span class="sm">Matched: ${esc(hit.original)}</span>`
        : '';
    const form =
      hit?.onForm && hit.field !== 'english'
        ? `<span class="sm">Matched a form: ${te(hit.holder.script)} ${latn(hit.holder.roman[0])}</span>`
        : '';
    return `<li><button type="button" data-action="dict.entry" data-id="${lexeme.id}">
      <span lang="te" class="mid">${marked(lexeme.script, query)}</span>
      <span><strong lang="te-Latn">${esc(lexeme.roman[0])}</strong> &nbsp;<span class="muted">${esc(lexeme.gloss[0])}</span></span>
      <span>${otherMeaning}${form} ${tag(lexeme.state)} ${learned ? `<span class="sm">${icon('check')} Learned</span>` : ''}</span>
      ${icon('right')}
    </button></li>`;
  }

  const filters = () => `
    <label class="check"><input type="checkbox" data-change="dict.learned" ${L().onlyLearned ? 'checked' : ''} /> Only learned words</label>
    <div class="aid">
      <label class="check"><input type="checkbox" data-change="dict.drafts" ${L().drafts ? 'checked' : ''} /> Show draft words too (mockup only)</label>
    </div>`;

  /** The count line, "Show all words" and the rows of a search or a category. */
  function list(results, { noun }) {
    const learned = OT.learned();
    const filtered = L().onlyLearned ? results.filter((r) => learned.has(r.lexeme.id)) : results;
    const hidden = results.length - filtered.length;
    let message;
    if (results.length === 0) message = 'No words found.';
    else if (L().onlyLearned && learned.size === 0)
      message = `You have not learned words yet. ${OT.plural(hidden, 'word', 'words')} ${noun}.`;
    else {
      message = `<strong>${OT.plural(filtered.length, 'word', 'words')}.</strong>`;
      if (hidden)
        message += ` ${hidden} more ${hidden === 1 ? 'word' : 'words'} ${noun} that you have not learned.`;
    }
    return `<p class="count">${message}</p>
      ${results.length === 0 ? '<p class="muted">Check the spelling, or try the English word.</p>' : ''}
      ${L().onlyLearned && hidden ? '<button type="button" class="btn" data-action="dict.show-all">Show all words</button>' : ''}
      <ul class="plainlist results">${filtered
        .slice(0, shown)
        .map((r) => row(r.lexeme, r.hit, learned.has(r.lexeme.id)))
        .join('')}</ul>
      ${filtered.length > shown ? '<button type="button" class="btn wide" data-action="dict.more">Show 50 more</button>' : ''}`;
  }

  function categories() {
    const learned = OT.learned();
    return `<h2>Browse by category</h2><ul class="plainlist">${data.tags
      .map((t) => {
        const own = visible().filter((l) => (l.tags ?? []).includes(t.id));
        if (!own.length) return '';
        return `<li><button type="button" class="cat" data-action="dict.category" data-id="${t.id}">
          <span>${esc(t.label_en)}</span>
          <span class="sm muted">${own.filter((l) => learned.has(l.id)).length} of ${own.length} learned</span></button></li>`;
      })
      .join('')}</ul>`;
  }

  function results() {
    const kind = outcome(query);
    const messages = {
      digits: 'Type the number as a word, for example “thirty”.',
      'other-script': 'Use Telugu letters or English letters.',
      mixed: 'Use one kind of letters: Telugu or English, not both.',
      short: 'Type 2 or more letters.',
    };
    if (kind === 'empty') return categories();
    if (kind !== 'hits') return `<p><strong>${messages[kind]}</strong></p>`;
    return list(search(query), { noun: 'match' });
  }

  /* ---------- pages ---------- */
  OT.views['learner/dictionary'] = () => ({
    screen: query.trim() ? 'dictionary/search' : 'dictionary',
    label: query.trim() ? 'Dictionary: search results' : 'Dictionary page',
    html: OT.frame(
      `<div class="page"><h1>Dictionary</h1>
        <label class="field">Search words<span class="hint">Telugu, romanized or English</span>
          <input type="search" id="q" data-input="dict.query" value="${esc(query)}" autocomplete="off" autocapitalize="off" spellcheck="false" />
        </label>
        ${filters()}
        <div id="results">${results()}</div>
      </div>`,
      { searchLink: false },
    ),
  });

  OT.actions['dict.open'] = () => {
    OT.go({ app: 'learner', name: 'dictionary' });
    // In the tap itself, so that the phone opens its keyboard (spec 11.3, rule 7).
    document.getElementById('q')?.focus();
  };
  let announce;
  OT.actions['dict.query'] = (el) => {
    query = el.value;
    shown = 50;
    document.getElementById('results').innerHTML = results();
    OT.screen = {
      id: query.trim() ? 'learner/dictionary/search' : 'learner/dictionary',
      label: query.trim() ? 'Dictionary: search results' : 'Dictionary page',
    };
    clearTimeout(announce);
    announce = setTimeout(() => {
      const line = document.querySelector('#results p');
      if (line) OT.say(line.textContent);
    }, 1000);
  };
  OT.actions['dict.learned'] = (el) => {
    L().onlyLearned = el.checked;
    OT.save();
    OT.render();
  };
  OT.actions['dict.drafts'] = (el) => {
    L().drafts = el.checked;
    OT.save();
    OT.render();
  };
  OT.actions['dict.show-all'] = () => {
    L().onlyLearned = false;
    OT.save();
    OT.render();
    document.querySelector('.results button')?.focus();
  };
  OT.actions['dict.more'] = () => {
    shown += 50;
    OT.render();
  };

  OT.actions['dict.category'] = (el) => {
    shown = 50;
    OT.go({ app: 'learner', name: 'category', tag: el.dataset.id });
  };

  /** Course order (H9): the words of the lessons first, then the others by romanization. */
  function courseOrder(a, b) {
    const at = (lexeme) => {
      const ids = [lexeme.id, ...(lexeme.forms ?? []).map((f) => f.id)];
      const found = lessons.findIndex((l) => (l.newItems ?? []).some((r) => ids.includes(r)));
      return found === -1 ? lessons.length : found;
    };
    return at(a) - at(b) || (a.roman[0] < b.roman[0] ? -1 : 1);
  }

  OT.views['learner/category'] = (route) => {
    const info = data.tags.find((t) => t.id === route.tag);
    const own = visible()
      .filter((l) => (l.tags ?? []).includes(route.tag))
      .sort(courseOrder)
      .map((lexeme) => ({ lexeme }));
    return {
      screen: `dictionary/category/${route.tag}`,
      label: `Dictionary category: ${info.label_en}`,
      html: OT.frame(
        `<div class="page">
          <button type="button" class="back" data-action="dict.back-search">${icon('left')}All categories</button>
          <h1>${esc(info.label_en)}</h1>
          ${filters()}
          ${list(own, { noun: 'in this category' })}
        </div>`,
      ),
    };
  };
  OT.actions['dict.back-search'] = () => {
    query = '';
    OT.go({ app: 'learner', name: 'dictionary' });
  };

  OT.actions['dict.entry'] = (el) => {
    const from = OT.route.name === 'entry' ? OT.route.from : OT.route;
    OT.go({ app: 'learner', name: 'entry', id: el.dataset.id, from });
  };
  OT.actions['dict.back'] = () => {
    const from = OT.route.from ?? { app: 'learner', name: 'dictionary' };
    const id = OT.route.id;
    OT.go(from);
    document.querySelector(`[data-action="dict.entry"][data-id="${id}"]`)?.focus();
  };

  const KINDS = {
    plural: 'Plural',
    vocative: 'Calling the person',
    oblique: 'Before a noun or an ending',
    short: 'Short form',
    colloquial: 'Spoken form',
  };
  const POS = {
    noun: 'Noun',
    verb: 'Verb',
    adjective: 'Adjective',
    adverb: 'Adverb',
    pronoun: 'Pronoun',
    numeral: 'Number',
    interjection: 'Interjection',
    phrase: 'Phrase',
    particle: 'Particle',
    determiner: 'Determiner',
    'question-word': 'Question word',
  };
  const REGISTERS = {
    colloquial: 'Casual',
    neutral: 'Neutral',
    formal: 'Formal',
    literary: 'Literary',
    'old-fashioned': 'Old-fashioned',
    slang: 'Slang',
  };

  let showIso = false;
  const playButton = (id, label) => {
    const item = items.get(id);
    return `<button type="button" class="btn" data-action="dict.play" data-id="${id}">
      ${icon(OT.speech.playing === id ? 'stop' : 'play')}${label ?? `Play ${te(item.script)} (${esc(item.roman[0])})`}</button>`;
  };
  OT.actions['dict.play'] = (el) => {
    const id = el.dataset.id;
    if (OT.speech.playing === id) {
      OT.speech.stop();
      return OT.render();
    }
    const done = () => OT.route.name === 'entry' && OT.render();
    if (OT.speech.speak(items.get(id).script, { rate: L().slow ? 0.75 : 1, id, done })) OT.render();
  };
  OT.actions['dict.iso'] = () => {
    showIso = !showIso;
    OT.render();
  };

  OT.views['learner/entry'] = (route) => {
    const word = items.get(route.id);
    const forms = word.forms ?? [];
    const examples = (word.examples ?? []).map((id) => items.get(id)).filter(Boolean);
    const synonyms = (word.synonyms ?? [])
      .map((id) => items.get(id))
      .filter((s) => s && s.pos !== 'akshara' && (L().drafts || s.state !== 'draft'));
    const from = route.from?.name === 'category' ? 'Back to the category' : 'Back to results';
    const body = `<div class="page">
      <button type="button" class="back" data-action="dict.back">${icon('left')}${from}</button>
      <h1 lang="te" class="big">${esc(word.script)}</h1>
      <p class="mid">${latn(word.roman[0])}</p>
      ${
        word.state === 'agent-checked'
          ? `<p>${tag(word.state)}</p><p class="sm">A native speaker has not checked this yet.</p>`
          : word.state === 'draft'
            ? `<p>${tag(word.state)}</p><p class="sm">This word is a draft. The real app does not show it yet.</p>`
            : ''
      }
      ${word.roman.length > 1 ? `<p class="sm">Also written: ${latn(word.roman.slice(1).join(', '))}</p>` : ''}
      ${word.also?.length ? `<p class="sm">Other Telugu spelling: ${word.also.map((s) => te(s)).join(', ')}</p>` : ''}
      <div class="row">${playButton(word.id)}
        <button type="button" class="chip" aria-pressed="${L().slow}" data-action="learner.toggle" data-id="slow">${L().slow ? icon('check') : ''}Slow all audio on this page (0.75×)</button></div>
      ${OT.voiceNote()}
      <p class="sm muted">${[POS[word.pos], REGISTERS[word.register]].filter(Boolean).join(' · ')}</p>
      <p><button type="button" class="btn ghost" data-action="dict.iso">${showIso ? 'Hide ISO 15919' : 'Show ISO 15919'}</button>
        ${showIso ? latn(word.iso) : ''}</p>
      <h2>Meaning</h2>
      <ol>${word.gloss.map((g) => `<li>${OT.mixed(g)}</li>`).join('')}</ol>
      ${
        forms.length
          ? `<h2>Forms</h2><ul class="plainlist">${forms
              .map(
                (f) => `<li><p class="sm muted">${esc(KINDS[f.kind] ?? '')}</p>
                  <p>${te(f.script, 'mid')}<br />${latn(f.roman[0])}${f.gloss ? ` <span class="muted">${esc(f.gloss[0])}</span>` : ''}</p>
                  <p>${playButton(f.id)}</p></li>`,
              )
              .join('')}</ul>`
          : ''
      }
      ${
        examples.length
          ? `<h2>Examples</h2><ul class="plainlist">${examples
              .map(
                (
                  x,
                ) => `<li><p>${te(x.script, 'mid')}<br />${latn(x.roman[0])}<br /><span class="muted">${esc(x.gloss[0])}</span></p>
                  <p>${tag(x.state)}</p><p>${playButton(x.id, 'Play the example')}</p></li>`,
              )
              .join('')}</ul>`
          : ''
      }
      ${
        synonyms.length
          ? `<h2>Synonyms</h2><ul class="plainlist results">${synonyms.map((s) => row(s, null, false)).join('')}</ul>`
          : ''
      }
    </div>`;
    return {
      screen: `dictionary/entry/${word.id}`,
      label: `Word page: ${word.script} (${word.roman[0]})`,
      html: OT.frame(body),
    };
  };
})();
