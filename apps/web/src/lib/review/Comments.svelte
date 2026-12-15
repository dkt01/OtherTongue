<!--
  The comments on a part whose answer the team collected (section 8, rule 14): the answer stays
  as it is, and a short comment goes with the next collection.
-->
<script lang="ts">
  import type { ReviewItem } from '../api/client';
  import type { CommentState } from './outbox.svelte';
  import RichText from './RichText.svelte';
  import SendNote from './SendNote.svelte';
  import { noteOf } from './status';
  import TextField from './TextField.svelte';

  let {
    item,
    sent,
    closed,
    oncomment,
    onretry,
  }: {
    item: ReviewItem;
    /** What this page sent for the part. */
    sent: CommentState[];
    closed: boolean;
    oncomment: (text: string) => void;
    onretry: () => void;
  } = $props();

  /** The server takes this many comments for one part (section 2.8). */
  const LIMIT = 20;

  const list = $derived([
    ...item.comments.map((each) => ({
      key: each.client_comment_id,
      text: each.text,
      note: noteOf({ state: 'sent' })!,
    })),
    ...sent
      .filter((each) => !item.comments.some((old) => old.client_comment_id === each.key))
      .map((each) => ({ key: each.key, text: each.body.text, note: noteOf(each)! })),
  ]);
  const full = $derived(
    list.filter((each) => each.note.tone !== 'bad').length >= LIMIT ||
      sent.some((each) => each.state === 'notSent' && !each.retry && each.code === 'comment_limit'),
  );
  /** The newest text that the server did not take: it goes back to the field. */
  const refused = $derived.by(() => {
    const last = sent.at(-1);
    return last?.state === 'notSent' && !last.retry && last.code === 'invalid_text'
      ? last.body.text
      : null;
  });
</script>

{#if list.length > 0}
  <ul aria-label="Your comments">
    {#each list as each (each.key)}
      <li>
        <RichText text={each.text} plain />
        <SendNote note={each.note} name="this comment" {onretry} />
      </li>
    {/each}
  </ul>
{/if}
{#if full}
  <p class="muted">This question takes no more comments.</p>
{:else if !closed}
  <!-- A refused text comes back in a new field. -->
  {#key refused}
    <TextField
      id="comment-{item.item_id}"
      label="Comment for the team (optional)"
      initial={refused ?? ''}
      refused={refused !== null}
      readonly={false}
      clears
      action="Save comment"
      onsend={oncomment}
    />
  {/key}
  <p class="muted">It goes with the next collection. It does not change your answer.</p>
{/if}

<style>
  ul {
    padding-left: 1.25rem;
    overflow-wrap: anywhere;
  }
</style>
