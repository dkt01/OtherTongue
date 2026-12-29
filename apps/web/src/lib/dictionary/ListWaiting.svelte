<!--
  The Dictionary while the screens load (spec dictionary.md section 16.4). It looks as the screens
  look while the words load: the same text and blocks, at the same places. The 2 views, the field and
  the check box are not there yet, so they keep their places and do not show.
-->
<script lang="ts">
  import Icon from '../player/Icon.svelte';
  import ListBlocks from './ListBlocks.svelte';
</script>

<div class="view-switch"></div>
<div class="list-head" aria-hidden="true">
  <div class="search-field">
    <!-- A copy of the field of DictionaryList.svelte, for its size. -->
    <span class="name">Search words</span>
    <span class="hint">Telugu, romanized or English</span>
    <span class="box"><Icon name="search" /></span>
  </div>
  <label class="toggle">
    <input type="checkbox" />
    <span>Only learned words</span>
  </label>
</div>
<p class="status-line" role="status">Loading the dictionary…</p>
<ListBlocks />
