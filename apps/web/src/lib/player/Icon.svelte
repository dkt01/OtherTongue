<!-- Decorative icons. The text next to each one says the same. -->
<script lang="ts">
  /** An arrow down to a line. */
  const TO_LINE = 'M12 3v12M7 10l5 5 5-5M5 21h14';
  const PATHS = {
    search: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM16 16l4 4',
    check: 'M4 12.5 9.5 18 20 6.5',
    cross: 'M6 6l12 12M18 6 6 18',
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 7.6v.1',
    speaker: 'M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7',
    next: 'M9 5l7 7-7 7',
    up: 'M5 15l7-7 7 7',
    down: 'M5 9l7 7 7-7',
    ring: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z',
    half: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 4v16M15.5 5.5v13',
    review: 'M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4',
    stop: 'M7 7h10v10H7z',
    update: TO_LINE,
    download: TO_LINE,
    user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0',
    offline: 'M7 18a4 4 0 0 1-.5-8 6 6 0 0 1 11.5 1 3.5 3.5 0 0 1 0 7zM4 3l16 18',
    alert: 'M12 4 2.5 20h19zM12 10v4.5M12 17.4v.1',
    sync: 'M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4',
    help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.6v.3M12 17h.01',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2',
  };

  let { name }: { name: keyof typeof PATHS } = $props();
</script>

<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
