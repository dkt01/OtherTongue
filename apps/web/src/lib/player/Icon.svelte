<!-- Decorative icons. The text next to each one says the same. -->
<script lang="ts">
  const PATHS = {
    check: 'M4 12.5 9.5 18 20 6.5',
    cross: 'M6 6l12 12M18 6 6 18',
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 7.6v.1',
    speaker: 'M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7',
    stop: 'M7 7h10v10H7z',
  };

  let { name }: { name: keyof typeof PATHS } = $props();
</script>

<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
