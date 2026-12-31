<!--
  The group "Motivation" of Settings (docs/design-standard/components/content.md, "Settings group",
  rule 9; docs/design-standard/patterns/motivation.md, "Stage 2"; design/OtherTongue-cdta.74.3,
  option A, screens 9 and 10). It has 2 settings: "Daily goal" and "Show the day count". The second
  one is one control for the days practiced and the days in a row: the streak has no control of its
  own. Native radio buttons and a native check box, so that the keyboard, screen readers and forced
  colors work with no extra code.

  - The 2 values are `setting.changed` events, so they sync (docs/specs/practice-days.md,
    section 7). The practice store reads and writes them. A choice applies at once.
  - Before the store has read the events of this device, no control is available. The defaults
    are then not the choices of the learner. So the goal shows no choice. The check box has no
    such state: it shows its default, and it is not available. The store never puts an older
    value in the place of a newer choice.
  - The group reads the events when it comes into the page, unless a read of this sync version
    started before (../practice/bar.svelte.ts). The store can have the settings of an older
    version: the controls then show them at once, and the read brings the newer choice.
  - The controls do not wait for the first sync of the account (section 7, rule 5). Until that
    sync ends, a choice of the goal that shows now is also a choice, and the store saves it. A
    radio button gives no `change` event for it, so each choice comes from the `click` event: a
    press, a tap and an arrow key each give one. The Space key on the choice that shows now gives
    a `click` in Firefox only, so the `keyup` event makes that choice. Thus a choice writes one
    event.
  - A write that fails shows no text: the choice stays in memory, as for each other setting. The
    store also has `persistent` false after a failed write of the note, which is not a choice.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { LearnerSettings } from '../events/types';
  import { readSettings, settingsSync } from '../practice/bar.svelte';
  import { getPractice } from '../practice/store.svelte';
  import {
    DAILY_GOAL,
    DAILY_GOAL_HINT,
    GOAL_CHOICES,
    MOTIVATION,
    SHOW_DAY_COUNT,
    SHOW_DAY_COUNT_HINT,
  } from '../practice/texts';
  import { syncStore } from '../sync/store.svelte';

  let {
    renewed = 0,
  }: {
    /**
     * Goes up when the user has a new event log with no page load: after a sign-out that failed.
     * The store then lost its memory, so the group reads again.
     */
    renewed?: number;
  } = $props();

  const store = getPractice();
  /** The store has the settings of the events of this device, or the defaults after a failed read. */
  const loaded = $derived(store.loaded);
  const settings = $derived(store.settings);

  /** The value of `renewed` that the effect below saw last. */
  let seenRenewed = untrack(() => renewed);

  $effect(() => {
    const again = renewed !== seenRenewed;
    seenRenewed = renewed;
    // Tracked: a store that lost its settings needs a read.
    const missing = !store.loaded;
    if (again || missing) untrack(() => readSettings(store, again));
  });

  // A sync can bring a choice of another device: the control then shows it. Also at the start: the
  // settings of the store can be older than the last sync.
  $effect(() => {
    const { version } = syncStore;
    untrack(() => settingsSync(version, store));
  });

  type Goal = LearnerSettings['dailyGoal'];

  /** A press, a tap or an arrow key on a choice, also on the one that shows now. */
  const choose = (goal: Goal) => void store.setDailyGoal(goal);

  /**
   * The Space key on the choice that shows now. Chromium and WebKit give no `click` for it.
   * Firefox gives one after this event, and `preventDefault` stops it. On another choice, each
   * browser gives a `click` after this event, and the button is not checked yet.
   */
  function spaceKey(event: KeyboardEvent & { currentTarget: HTMLInputElement }, goal: Goal) {
    if (event.key !== ' ' || !event.currentTarget.checked) return;
    event.preventDefault();
    choose(goal);
  }
</script>

<section class="group" aria-labelledby="motivation-title">
  <h2 id="motivation-title">{MOTIVATION}</h2>
  <fieldset aria-describedby="daily-goal-hint">
    <legend><strong>{DAILY_GOAL}</strong></legend>
    <span class="hint" id="daily-goal-hint">{DAILY_GOAL_HINT}</span>
    <div class="options">
      {#each GOAL_CHOICES as [goal, label] (goal)}
        <label>
          <input
            type="radio"
            name="daily-goal"
            value={goal}
            checked={loaded && settings.dailyGoal === goal}
            disabled={!loaded}
            onclick={() => choose(goal)}
            onkeyup={(event) => spaceKey(event, goal)}
          />
          {label}
        </label>
      {/each}
    </div>
  </fieldset>
  <div class="setting">
    <span class="grow">
      <label class="toggle">
        <input
          type="checkbox"
          checked={settings.showDayCount}
          disabled={!loaded}
          aria-describedby="day-count-hint"
          onchange={(event) => void store.setShowDayCount(event.currentTarget.checked)}
        />
        <strong>{SHOW_DAY_COUNT}</strong>
      </label>
      <span class="hint" id="day-count-hint">{SHOW_DAY_COUNT_HINT}</span>
    </span>
  </div>
</section>

<style>
  fieldset {
    border: 0;
    margin: 0;
    padding: 0;
    min-width: 0;
  }
  /* A floated legend takes part in the padding of the fieldset. */
  legend {
    float: left;
    width: 100%;
    padding: 0;
  }
  fieldset .hint {
    clear: left;
    display: block;
    font-size: var(--c-type-size-small);
    color: var(--s-color-text-muted);
  }
  /* A radio group of short choices: one row that wraps (docs/design-standard/components/
     input.md, "Check box and radio group"). The row of a choice is the target. */
  .options {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--c-space-6);
    margin-top: var(--c-space-1);
  }
  .options label {
    display: flex;
    gap: var(--c-space-2);
    align-items: center;
    min-height: var(--c-size-target);
    min-width: var(--c-size-target);
    cursor: pointer;
  }
  /* The chosen row has the mark of its control and bold text. */
  .options label:has(:checked) {
    font-weight: var(--c-type-weight-strong);
  }
  .options input {
    flex: none;
    width: var(--c-size-check);
    height: var(--c-size-check);
    margin: 0;
    accent-color: var(--s-color-accent);
  }
  input:focus-visible {
    outline: 3px solid var(--s-color-accent);
    outline-offset: 2px;
  }
  /* Before the store has read the settings: the row is not a target. The second selector has more
     weight than the rule of the check box row (../path/path.css, `.toggle`). */
  .options label:has(:disabled),
  .setting .grow label.toggle:has(:disabled) {
    cursor: default;
  }
</style>
