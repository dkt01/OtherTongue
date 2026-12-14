<!--
  Says politely that the learner must sign in again, or that changes could not sync (design,
  "Sync state"). It stays on every page. It does not announce each sync. "Update needed" has its
  own notice.
-->
<script lang="ts">
  import './sync.css';
  import { syncView } from './view';
  import { rejectedWords } from './words';

  const view = $derived(syncView());
  const text = $derived.by(() => {
    if (view?.state === 'signIn') return view.line;
    return view?.newNotice ? rejectedWords(view.rejected).title : '';
  });
</script>

<div class="sync-announcer" role="status">{text}</div>
