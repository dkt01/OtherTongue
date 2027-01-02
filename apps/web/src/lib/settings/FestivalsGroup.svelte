<!--
  The group "Festivals" of Settings (docs/design-standard/festivals.md, "Setting", and
  docs/specs/festivals.md section 9, rule 4). It has the switch "Show festival decorations" if the
  pack has a festival with a decoration, and the row "Culture notes" if the pack has a festival. A
  group with no row is not in the page. The switch is saved on the device. A change applies at
  once: ../festival/page.svelte.ts reads the setting, so the badge of this page goes or comes with
  no change of route.
-->
<script lang="ts" module>
  import { festivalsIn } from '../festival/rule';
  import { readCourseRows } from '../packs/startup';

  /** `any`: the pack has a festival. `decorated`: the pack allows the decoration of one. */
  interface Found {
    any: boolean;
    decorated: boolean;
  }

  /**
   * The festivals of the installed pack. The pack read layer gives the rows, so this needs no
   * network. With no pack, and when the device storage fails, the pack has no festival.
   */
  async function findFestivals(): Promise<Found> {
    try {
      const festivals = festivalsIn(await readCourseRows());
      return {
        any: festivals.length > 0,
        decorated: festivals.some((festival) => festival.decoration),
      };
    } catch (error) {
      console.warn('settings: cannot read the festivals of the pack', error);
      return { any: false, decorated: false };
    }
  }

  /** The last answer. The group then shows at once at the next visit, so no part moves. */
  let known: Found = { any: false, decorated: false };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { plainClick } from '../path/plain-click';
  import { CULTURE_PATH } from '../path/routes';
  import { getSettings } from './settings.svelte';

  let { onnavigate }: { onnavigate: (path: string) => void } = $props();

  const settings = getSettings();
  let found = $state.raw(known);

  onMount(() => {
    let gone = false;
    void findFestivals().then((now) => {
      known = now;
      if (!gone) found = now;
    });
    return () => {
      gone = true;
    };
  });
</script>

{#if found.any}
  <section class="group" aria-labelledby="festivals-title">
    <h2 id="festivals-title">Festivals</h2>
    {#if found.decorated}
      <div class="setting">
        <span class="grow">
          <label class="toggle">
            <input
              type="checkbox"
              checked={settings.get('festivalDecorations')}
              aria-describedby="festival-decorations-hint"
              onchange={(event) =>
                void settings.set('festivalDecorations', event.currentTarget.checked)}
            />
            <strong>Show festival decorations</strong>
          </label>
          <span class="hint" id="festival-decorations-hint">
            On a festival day, the app has small drawings, and Learn and Script have a notice and a
            last line that name the festival. When this is off, the app hides each festival drawing,
            the notice and the last line. The culture notes stay in the Dictionary, under “Culture
            notes”. Saved on this device.
          </span>
        </span>
      </div>
    {/if}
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
