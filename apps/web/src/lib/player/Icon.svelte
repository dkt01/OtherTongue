<!-- Decorative icons. The text next to each one says the same. -->
<script lang="ts">
  const PATHS = {
    check: 'M4 12.5 9.5 18 20 6.5',
    cross: 'M6 6l12 12M18 6 6 18',
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 7.6v.1',
    speaker: 'M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7',
    next: 'M9 5l7 7-7 7',
    up: 'M5 15l7-7 7 7',
    down: 'M5 9l7 7 7-7',
    ring: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z',
    half: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 4v16M15.5 5.5v13',
    list: 'M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1',
    letter: 'M6 20 12 4l6 16M8.5 14h7',
    review: 'M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4',
    stop: 'M7 7h10v10H7z',
  };

  let { name }: { name: keyof typeof PATHS } = $props();
</script>

<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
