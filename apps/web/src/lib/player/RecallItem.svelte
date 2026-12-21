<!--
  The answer field of a recall step (design option C, screens 16 and 17). The learner types the
  word in English letters or with the Telugu keyboard of the device.
-->
<script lang="ts">
  import AnswerField from './AnswerField.svelte';
  import type { QuizItemProps } from './quiz-items';
  import { typedLang } from './recall';

  let props: QuizItemProps = $props();
</script>

<AnswerField
  {...props}
  label="Type the Telugu word"
  hint="English letters, or your phone’s Telugu keyboard."
  langOf={typedLang}
  askAgain={['ambiguous', 'wrong-script']}
/>
