<!-- "Report a problem" and its form, for a screen that stays while the form is open. -->
<script lang="ts">
  import { createReportForm } from './form.svelte';
  import type { Place } from './report';
  import ReportButton from './ReportButton.svelte';
  import ReportSheetHost from './ReportSheetHost.svelte';

  let { place }: { place: Place } = $props();

  const form = createReportForm();
</script>

<ReportButton {form} place={() => place} />
<ReportSheetHost {form} />
