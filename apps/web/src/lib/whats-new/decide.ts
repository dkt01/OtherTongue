/**
 * Decides whether the "What's new" popup shows, and which texts it has (docs/specs/whats-new.md
 * section 3). The numbers of the checks are those of the table in that section. The caller reads
 * the facts, waits for the pull and listens for the use of a control (section 4).
 */
import { compareReleases, higherRelease } from '../events/release';
import type { TourFacts } from '../onboarding/decide';
import type { ReleaseText } from './check';

/**
 * Release texts, newest first. The decision reads only the newest version, so the app passes a
 * list with that one version, or an empty list with an empty file.
 */
export type Releases = readonly Pick<ReleaseText, 'version'>[];

export interface AccountFacts extends Pick<
  TourFacts,
  'dataReady' | 'onboardingDone' | 'hasProgress'
> {
  /** `releaseSeen` of the event log (docs/specs/progress.md section 2.1). */
  releaseSeen: string | null;
  /** `rejectedRelease` of the event log. */
  rejectedRelease: string | null;
  /** The account was made in this page load. */
  signedUpHere: boolean;
}

export interface PageFacts {
  /** A message of spec section 5 has priority. */
  messageFirst: boolean;
  tabHidden: boolean;
}

export interface VisitFacts {
  /** The user used a control in this visit. */
  controlUsed: boolean;
  /** The user left home in this visit. */
  leftHome: boolean;
}

export type WhatsNewFacts = AccountFacts & PageFacts & VisitFacts;

/** `write`: no popup, but store `release.seen` with the version of the newest text. */
export type WhatsNewResult = 'nothing' | 'write' | 'later' | 'next-start' | 'show';

/** The higher one of `releaseSeen` and `rejectedRelease`, or null if both are null. */
export function seenVersion(
  facts: Pick<AccountFacts, 'releaseSeen' | 'rejectedRelease'>,
): string | null {
  const { releaseSeen, rejectedRelease } = facts;
  return rejectedRelease === null ? releaseSeen : higherRelease(releaseSeen, rejectedRelease);
}

/** Checks 1 and 2. A load on Script or on a chosen lesson runs only these. */
export function checkAccount(entries: Releases, facts: AccountFacts): 'nothing' | 'write' | null {
  const newest = entries[0]?.version;
  const seen = seenVersion(facts);
  if (newest === undefined || (seen !== null && compareReleases(newest, seen) <= 0)) {
    return 'nothing';
  }
  const unused = facts.releaseSeen === null && !facts.onboardingDone && !facts.hasProgress;
  return facts.signedUpHere || (facts.dataReady && unused) ? 'write' : null;
}

/** Checks 1, 2 and 3. A visit to home runs these before it waits for the pull. */
export function checkBeforeWait(
  entries: Releases,
  facts: AccountFacts & PageFacts,
): 'nothing' | 'write' | 'later' | null {
  // "The storage failed" has no fact: the read of the facts rejects, and `ask` gives `later`.
  const blocked = facts.messageFirst || facts.tabHidden;
  return checkAccount(entries, facts) ?? (blocked ? 'later' : null);
}

/** All 6 checks. */
export function whatsNewResult(entries: Releases, facts: WhatsNewFacts): WhatsNewResult {
  const early = checkBeforeWait(entries, facts);
  if (early) return early;
  if (facts.controlUsed || facts.leftHome) return 'next-start';
  return facts.dataReady ? 'show' : 'later';
}

export interface WhatsNewQuestion<Facts> {
  /** The signed-in user, or `undefined` when nobody is. */
  userId: string | undefined;
  entries: Releases;
  /** The users whose decision ended in this page load. This module adds to it. */
  ended: string[];
  /**
   * Reads the facts. The sync state comes first, then the event log (spec section 4, rule 1).
   * A failed read must reject, not give fallback values: those can give `write`. Take
   * `messageFirst` (with the open dialog of section 5), `tabHidden`, `controlUsed` and
   * `leftHome` after these reads, because they can change during them.
   */
  facts: () => Promise<Facts>;
}

/**
 * Runs `check` once. A result other than `later` ends the decision for this user in this page
 * load, so each later question gives `nothing`. A failure to read the facts is `later`. It never
 * rejects, so it cannot stop home.
 */
async function ask<Facts, Result extends WhatsNewResult | null>(
  question: WhatsNewQuestion<Facts>,
  check: (entries: Releases, facts: Facts) => Result,
): Promise<Result | 'nothing' | 'later'> {
  const { userId, entries, ended } = question;
  // With an empty file, nothing is read.
  if (entries.length === 0) return 'nothing';
  if (!userId) return 'later';
  if (ended.includes(userId)) return 'nothing';
  try {
    const facts = await question.facts();
    // Another question can end the decision during the read.
    if (ended.includes(userId)) return 'nothing';
    const result = check(entries, facts);
    if (result !== null && result !== 'later') ended.push(userId);
    return result;
  } catch (error) {
    console.warn("what's new: cannot decide", error);
    return 'later';
  }
}

/** For a load on Script or on a chosen lesson. `null`: the first visit to home decides. */
export const askOnOtherPlace = (question: WhatsNewQuestion<AccountFacts>) =>
  ask(question, checkAccount);

/** For a visit to home, before the wait. `null`: wait for the pull, then `askAfterWait`. */
export const askBeforeWait = (question: WhatsNewQuestion<AccountFacts & PageFacts>) =>
  ask(question, checkBeforeWait);

/**
 * For a visit to home, after the wait, with new facts. `show` ends the decision before the popup
 * is open. If the popup then does not open, the caller must call `popupNotOpened`.
 */
export const askAfterWait = (question: WhatsNewQuestion<WhatsNewFacts>) =>
  ask(question, whatsNewResult);

/**
 * Takes the user out of `ended` after a `show` with no popup, so that a later visit decides again:
 * the last moment passed (spec section 4, rule 7) or a dialog is open (section 5). Do not call it
 * after the use of a control or after the user left home: that is "Next start".
 */
export function popupNotOpened(userId: string, ended: string[]): void {
  const at = ended.indexOf(userId);
  if (at >= 0) ended.splice(at, 1);
}

/** The most texts that the popup shows. */
const MOST_TEXTS = 3;

/**
 * The texts of the popup on home (spec section 3, "What shows"). `entries` is newest first.
 * `more`: there are more new texts, and the popup says that Settings has them.
 */
export function textsToShow<Entry extends Pick<ReleaseText, 'version'>>(
  entries: readonly Entry[],
  seen: string | null,
): { texts: Entry[]; more: boolean } {
  if (seen === null) return { texts: entries.slice(0, 1), more: false };
  const unseen = entries.filter((entry) => compareReleases(entry.version, seen) > 0);
  return { texts: unseen.slice(0, MOST_TEXTS), more: unseen.length > MOST_TEXTS };
}
