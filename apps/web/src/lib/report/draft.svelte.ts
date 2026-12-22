/**
 * The draft of one open report form. It lives as long as the form: nothing writes it to the device
 * and nothing sends it without a press of the learner (spec sections 2 and 5).
 */
import type { ProblemReport, ReportCategory } from '../api/client';
import { uuidv7 } from '../events/uuid';
import { reportBody, sendReport, textFits, type Outcome, type Place } from './report';

export interface DraftDeps {
  send?: (body: ProblemReport) => Promise<Outcome>;
  newId?: () => string;
  online?: () => boolean;
}

export function createDraft(place: Place, deps: DraftDeps = {}) {
  const { send = sendReport, newId = () => uuidv7(), online = () => navigator.onLine } = deps;
  let category = $state<ReportCategory | null>(null);
  let text = $state('');
  let sending = $state(false);
  /** A request may have made the issue: the fields stay, and the next press checks the same ID. */
  let checking = $state(false);
  /** The wait of a request limit is not over. */
  let waiting = $state(false);
  let outcome = $state.raw<Outcome | null>(null);
  /** The fields that the last press found wrong. */
  let missing = $state.raw({ category: false, text: false });
  let id: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const over = () => ['sent', 'unknown', 'expired'].includes(outcome?.kind ?? '');

  /** Sends, or checks. Gives false if the form sent nothing. */
  async function submit(): Promise<boolean> {
    if (sending || waiting || over()) return false;
    missing = { category: !category, text: !textFits(text) };
    if (!category || missing.text || !online()) return false;
    id ??= newId();
    sending = true;
    outcome = null;
    let result = await send(reportBody(id, category, text, place)).catch((): Outcome => ({
      kind: 'unconfirmed',
    }));
    // In a check, only a known code says that nothing was made. Else the ID stays.
    if (checking && result.kind === 'refused') result = { kind: 'unconfirmed' };
    sending = false;
    outcome = result;
    switch (result.kind) {
      case 'pending':
      case 'unconfirmed':
        checking = true;
        break;
      // Nothing was made: the learner can change the draft, and it gets a new ID.
      case 'private':
      case 'invalid':
      case 'unavailable':
      case 'refused':
        checking = false;
        id = null;
        break;
      case 'limited':
        waiting = true;
        timer = setTimeout(() => (waiting = false), result.seconds * 1000);
        break;
      case 'expired':
        category = null;
        text = '';
        break;
    }
    return true;
  }

  /** A new draft, after an ended session that turned out to be good. */
  function restart() {
    category = null;
    text = '';
    checking = false;
    outcome = null;
    missing = { category: false, text: false };
    id = null;
  }

  return {
    place,
    submit,
    restart,
    /** Stops the timer of a request limit. */
    close: () => clearTimeout(timer),
    get category() {
      return category;
    },
    set category(value) {
      category = value;
      missing = { ...missing, category: false };
    },
    get text() {
      return text;
    },
    set text(value) {
      text = value;
      missing = { ...missing, text: false };
    },
    get sending() {
      return sending;
    },
    get checking() {
      return checking;
    },
    get waiting() {
      return waiting;
    },
    /** True when the fields cannot change. */
    get locked() {
      return sending || checking || over();
    },
    get outcome() {
      return outcome;
    },
    get missing() {
      return missing;
    },
  };
}

export type Draft = ReturnType<typeof createDraft>;
