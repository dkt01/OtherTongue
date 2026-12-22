/**
 * The rules of a problem report (docs/specs/problem-report.md): the fields, their names on screen,
 * the checks before Send, and what each answer of the API means. The report text is in memory only.
 * Nothing here stores, queues or logs it.
 */
import {
  createProblemReport,
  type ProblemReport,
  type ReportCategory,
  type ReportScreen,
} from '../api/client';
import { errorCode, TIMEOUT_MS, type Answer } from '../auth/api';
import { UpdateNeededError } from '../pwa/update-needed.svelte';

/** The build that bundles the app (vite.config.ts). The client sends it as `OT-App-Build`. */
declare const __APP_BUILD__: string;
export const appBuild = (): string => __APP_BUILD__;

export const CATEGORIES: readonly (readonly [ReportCategory, string])[] = [
  ['app_bug', 'App problem'],
  ['content_error', 'Mistake in lessons or words'],
  ['accessibility', 'Accessibility'],
  ['other', 'Something else'],
];

export const categoryName = (category: ReportCategory) =>
  CATEGORIES.find(([key]) => key === category)![1];

/** Where the learner opened the form. */
export interface Place {
  screen: ReportScreen;
  /** Only with `screen: 'lesson'`, and only when the lesson loaded. */
  lessonId?: string;
  lessonTitle?: string;
}

export const SCREEN_NAMES: Record<ReportScreen, string> = {
  lessons: 'Lessons',
  script: 'Script',
  lesson: 'Lesson',
  dictionary: 'Dictionary',
  settings: 'Settings',
  other: 'Other',
};

/** The fixed repository of the public issues (spec sections 3 and 5). */
const REPOSITORY = 'https://github.com/dkt01/OtherTongue';
export const issueUrl = (issue: number) => `${REPOSITORY}/issues/${issue}`;
export const ISSUE_LIST_URL = `${REPOSITORY}/issues?q=is%3Aissue+label%3Ain-app-report`;
export const SECURITY_URL = `${REPOSITORY}/blob/main/SECURITY.md#report-a-vulnerability`;

export const MAX_TEXT = 2000;

/** The text as the server counts it: LF line endings, no white space at the ends. */
export const normalizeText = (text: string) => text.replace(/\r\n?/g, '\n').trim();

/** Unicode scalar values, which is what the server limits (spec section 1). Not for display cuts. */
export const textLength = (text: string) => Array.from(normalizeText(text)).length;

export const textFits = (text: string) => {
  const length = textLength(text);
  return length >= 1 && length <= MAX_TEXT;
};

export function reportBody(
  submissionId: string,
  category: ReportCategory,
  text: string,
  place: Place,
): ProblemReport {
  const body: ProblemReport = {
    submission_id: submissionId,
    category,
    text: normalizeText(text),
    screen: place.screen,
  };
  if (place.screen === 'lesson' && place.lessonId) body.lesson_id = place.lessonId;
  return body;
}

/** What one Send or check gave. */
export type Outcome =
  | { kind: 'sent'; issue: number }
  | { kind: 'limited'; seconds: number }
  | {
      kind:
        | 'private'
        | 'invalid'
        | 'expired'
        | 'pending'
        | 'unavailable'
        /** A refusal with no known code. It does not say what an earlier request made. */
        | 'refused'
        /** The request may have arrived. A check with the same ID can tell. */
        | 'unconfirmed'
        /** The server cannot tell and never will. No new send for this draft. */
        | 'unknown'
        | 'update';
    };

const CODES: Record<string, Exclude<Outcome['kind'], 'sent' | 'limited'>> = {
  update_required: 'update',
  unauthenticated: 'expired',
  private_report_text: 'private',
  invalid_body: 'invalid',
  report_pending: 'pending',
  report_unavailable: 'unavailable',
  report_outcome_unknown: 'unknown',
};

export function readOutcome({ data, error, response }: Answer): Outcome {
  // The client did not send: it knows that this build is refused.
  if (!response) return { kind: error instanceof UpdateNeededError ? 'update' : 'unconfirmed' };
  if (response.ok) {
    const issue = (data as { issue_number?: unknown } | undefined)?.issue_number;
    return typeof issue === 'number' && Number.isInteger(issue) && issue > 0
      ? { kind: 'sent', issue }
      : { kind: 'unconfirmed' };
  }
  const code = errorCode(error);
  if (code === 'rate_limited') {
    const wait = Math.ceil(Number(response.headers.get('Retry-After')));
    return { kind: 'limited', seconds: wait >= 1 ? wait : 60 };
  }
  if (typeof code === 'string' && Object.hasOwn(CODES, code)) return { kind: CODES[code]! };
  // A 4xx answer is a refusal. Anything else, for example from a proxy, confirms nothing.
  return { kind: response.status < 500 ? 'refused' : 'unconfirmed' };
}

export async function sendReport(body: ProblemReport): Promise<Outcome> {
  return readOutcome(await createProblemReport({ body, signal: AbortSignal.timeout(TIMEOUT_MS) }));
}

/** No blame: one limit is for the whole service (spec section 1). */
export function waitText(seconds: number): string {
  const [count, unit, about] =
    seconds > 7200
      ? [Math.ceil(seconds / 3600), 'hour', 'about ']
      : seconds > 120
        ? [Math.ceil(seconds / 60), 'minute', 'about ']
        : [seconds, 'second', ''];
  return `The report limit is reached. Try again in ${about}${count} ${unit}${count === 1 ? '' : 's'}.`;
}

/** The words of the message box (spec section 5; design option B, "Messages for the builder"). */
export function messageText(outcome: Exclude<Outcome, { kind: 'sent' }>): string {
  switch (outcome.kind) {
    case 'private':
      return 'Not sent. Your message seems to have private details, for example an email address, a phone number or a web link. Remove them, then send again.';
    case 'invalid':
      return 'Not sent. We could not accept this report. Check your message and the date and time of your device, then send again. If it fails again, copy your message and reload the app.';
    case 'expired':
      return 'Sign in again to send a report. Your draft will be cleared.';
    case 'limited':
      return waitText(outcome.seconds);
    case 'pending':
      return 'Your report is still being sent. Check again soon.';
    case 'unavailable':
    case 'refused':
      return 'We could not send your report. Try again later.';
    case 'unconfirmed':
      return 'We could not confirm that your report was sent. When you are online, select Check or send report. This also sends the report if it did not arrive.';
    case 'unknown':
      return 'We could not confirm that your report was sent. Check the public issue list before you create a new report.';
    case 'update':
      return 'Not sent. This app is too old to send reports. Copy your message if you want to keep it. Then close this form and update the app. Closing the form clears your message.';
  }
}

/** Splits a text so that each Telugu run can have `lang="te"`. */
export function languageRuns(text: string): { text: string; lang: 'te' | undefined }[] {
  const telugu = /(\p{Script=Telugu}(?:[\p{Script=Telugu}\s\u200c\u200d]*\p{Script=Telugu})?)/u;
  return text
    .split(telugu)
    .map((part, i) => ({ text: part, lang: i % 2 ? ('te' as const) : undefined }))
    .filter((run) => run.text);
}

/** `te` for a field whose letters are mostly Telugu. A mixed English message stays English. */
export function fieldLang(text: string): 'te' | undefined {
  const telugu = text.match(/\p{Script=Telugu}/gu)?.length ?? 0;
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  return telugu > latin ? 'te' : undefined;
}

/** How much of the bottom of the page the on-screen keyboard covers, in px. */
export function keyboardInset(
  innerHeight: number,
  view: { height: number; offsetTop: number; scale: number },
): number {
  // A pinch zoom also makes the visual viewport small. It is not a keyboard.
  if (view.scale > 1.01) return 0;
  return Math.max(0, Math.round(innerHeight - view.height - view.offsetTop));
}
