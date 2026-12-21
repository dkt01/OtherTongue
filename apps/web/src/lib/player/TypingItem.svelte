<!--
  The answer field of a typing step (ADR-0010 section 5, rule 14): the shared field with the
  on-screen keyboard. The design has no typing screen, so the layout is the one of the recall step
  (design option C, screens 16 and 17).
-->
<script lang="ts">
  import AnswerField from './AnswerField.svelte';
  import type { QuizItemProps } from './quiz-items';
  import { TYPING_HINT, TYPING_LABEL, typingLang } from './typing';

  let props: QuizItemProps = $props();
</script>

<AnswerField
  {...props}
  label={TYPING_LABEL}
  hint={TYPING_HINT}
  langOf={typingLang}
  askAgain={['wrong-script']}
  keyboard
/>
