<!--
  The 2 views of the Dictionary: "Words" and "Culture notes" (docs/design-standard/components/
  actions.md, "Segmented control"). The Dictionary has it only if the pack has a festival
  (docs/specs/festivals.md section 8, rule 9). The markup is short: it is in the chunk of the
  dictionary screens, which has little room (docs/specs/dictionary.md section 9).
-->
<script lang="ts">
  import { plainClick } from '../path/plain-click';
  import { CULTURE_PATH, DICTIONARY_PATH } from '../path/routes';

  let {
    culture,
    onopen,
  }: {
    /** True in the view "Culture notes". */
    culture: boolean;
    /** The other view. A press on the current view does nothing. */
    onopen: (path: string) => void;
  } = $props();

  const to = (path: string, current: boolean) => plainClick(() => current || onopen(path));
</script>

<nav class="view-switch" aria-label="Dictionary views">
  <a
    class="button"
    href={DICTIONARY_PATH}
    aria-current={culture ? undefined : 'page'}
    onclick={to(DICTIONARY_PATH, !culture)}
  >
    Words
  </a>
  <a
    class="button"
    href={CULTURE_PATH}
    aria-current={culture ? 'page' : undefined}
    onclick={to(CULTURE_PATH, culture)}
  >
    Culture notes
  </a>
</nav>
