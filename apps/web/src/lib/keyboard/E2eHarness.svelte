<!--
  Fields with the keyboard attached, for the unit and end-to-end tests. No production code
  imports it. The playground of bead 6l7.9 replaces it for manual use.
-->
<script lang="ts">
  import { keyboardTarget } from './keyboardTarget';

  let first = $state('');
  let second = $state('');
  let long = $state('');
  let sent = $state('');
  let submits = $state(0);
</script>

<div data-testid="keyboard-harness">
  <button type="button">Before the fields</button>

  <label for="kb-first">First field</label>
  <input id="kb-first" lang="te" bind:value={first} {@attach keyboardTarget({ lang: 'te' })} />
  <button type="button" data-keyboard-toggle>Toggle of the first field</button>

  <label for="kb-second">Second field</label>
  <input
    id="kb-second"
    lang="te"
    bind:value={second}
    {@attach keyboardTarget({ lang: 'te', onsubmit: () => (submits += 1) })}
  />

  <label for="kb-long">Long field</label>
  <textarea id="kb-long" lang="te" bind:value={long} {@attach keyboardTarget({ lang: 'te' })}
  ></textarea>

  <form
    onsubmit={(event) => {
      event.preventDefault();
      sent = String(new FormData(event.currentTarget).get('word'));
    }}
  >
    <label for="kb-form">Form field</label>
    <input id="kb-form" name="word" lang="te" {@attach keyboardTarget({ lang: 'te' })} />
  </form>

  <output data-testid="first">{first}</output>
  <output data-testid="second">{second}</output>
  <output data-testid="long">{long}</output>
  <output data-testid="sent">{sent}</output>
  <output data-testid="submits">{submits}</output>
</div>
