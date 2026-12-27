<!--
  The group "Festivals" of Settings (docs/design-standard/festivals.md, "Setting", and
  docs/specs/festivals.md section 9, rule 4). It has the row "Culture notes" if the pack has a
  festival. The switch "Show festival decorations" comes with bead OtherTongue-cdta.36. A group with
  no row is not in the page.
-->
<script lang="ts" module>
  import { readCourseRows } from '../packs/startup';

  /**
   * True if the installed pack has a festival. The pack read layer gives the rows, so this needs
   * no network. It is false with no pack, and when the device storage fails.
   */
  async function hasFestival(): Promise<boolean> {
    try {
      const rows = (await readCourseRows()) as { type?: string }[] | undefined;
      return !!rows?.some((row) => row.type === 'festival');
    } catch (error) {
      console.warn('settings: cannot read the festivals of the pack', error);
      return false;
    }
  }

  /** The last answer. The group then shows at once at the next visit, so no part moves. */
  let known = false;
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { plainClick } from '../path/plain-click';
  import { CULTURE_PATH } from '../path/routes';

  let { onnavigate }: { onnavigate: (path: string) => void } = $props();

  let shown = $state(known);

  onMount(() => {
    let gone = false;
    void hasFestival().then((found) => {
      known = found;
      if (!gone) shown = found;
    });
    return () => {
      gone = true;
    };
  });
</script>

{#if shown}
  <section class="group" aria-labelledby="festivals-title">
    <h2 id="festivals-title">Festivals</h2>
    <div class="setting">
      <span class="grow">
        <strong>Culture notes</strong>
        <span class="hint">Read about each festival on any day of the year.</span>
      </span>
      <a class="button" href={CULTURE_PATH} onclick={plainClick(() => onnavigate(CULTURE_PATH))}>
        Open culture notes
      </a>
    </div>
  </section>
{/if}
