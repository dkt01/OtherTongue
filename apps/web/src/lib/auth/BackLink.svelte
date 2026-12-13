<!-- The way off an account page: to the app with a session, else to the sign-in page. -->
<script lang="ts">
  import { SIGN_IN_PATH } from '../path/routes';
  import { getAuth } from './auth.svelte';
  import PageLink from './PageLink.svelte';

  let { onnavigate }: { onnavigate: (path: string) => void } = $props();

  const auth = getAuth();
  const signedIn = $derived(auth.status === 'signedIn' && !auth.expired);
</script>

<PageLink href={signedIn ? '/' : SIGN_IN_PATH} {onnavigate}>
  {signedIn ? 'Back to the app' : 'Back to sign in'}
</PageLink>
