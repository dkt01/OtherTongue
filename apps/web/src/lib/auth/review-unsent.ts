/**
 * What sign-in and sign-out need from the unsent answers of /review (docs/specs/review-portal.md
 * section 8, rules 4 and 13). This file is in the initial chunk. The store is in the review
 * chunk, which only a visit to /review downloads: it registers itself here when it loads. So this
 * file must not import anything of `lib/review/`.
 */

/** The entries that the server has not confirmed. */
export interface Unsent {
  answers: number;
  comments: number;
}

export interface HeldReview {
  /** The entries that the server has not confirmed, now. */
  readonly unsent: Unsent;
  /** Tries to send each entry once. Gives what is still not sent. */
  sendAll(): Promise<Unsent>;
  /** The user ID of a session. The entries of another user go, with a notice. */
  seeUser(userId: string): void;
  /** The same user has a session again: the entries that waited for it go. */
  resume(): void;
  /** Every entry goes (sign-out, or a load of the page after a change of user). */
  clear(): void;
}

let held: HeldReview | null = null;

export function holdReview(review: HeldReview | null): void {
  held = review;
}

/** `null` until /review loaded in this page: then there is nothing to send or to lose. */
export const heldReview = (): HeldReview | null => held;

export const unsentCount = ({ answers, comments }: Unsent) => answers + comments;

const counted = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

/** For example "2 answers and 1 comment". */
export function unsentText({ answers, comments }: Unsent): string {
  const parts = [
    answers ? counted(answers, 'answer') : '',
    comments ? counted(comments, 'comment') : '',
  ];
  return parts.filter(Boolean).join(' and ');
}
