/**
 * The words of the reviewer notice. The source is docs/legal/reviewer-notice.md, and
 * notice.test.ts compares the two. Screen text has no ADR links. To change the words, change the
 * document first, then this file. A change in meaning needs a new terms version in both.
 */

/** The version of this text. The agree tap sends it to the API. */
export const TERMS_VERSION = 'reviewer-terms-2026-12-11-1';

export type Block =
  | { kind: 'heading'; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; columns: string[]; rows: string[][] };

const heading = (text: string): Block => ({ kind: 'heading', text });
const text = (value: string): Block => ({ kind: 'text', text: value });
const list = (...items: string[]): Block => ({ kind: 'list', items });
const table = (columns: string[], ...rows: string[][]): Block => ({ kind: 'table', columns, rows });

/** Part 1, the first sign-in screen. */
export const NOTICE_TITLE = 'Before you start';
export const PRIVACY_LINK = 'How we keep your data';
export const AGREE_LABEL = 'I am 18 or older. I read this and I agree.';
export const AGREE_BUTTON = 'Agree and start';
export const TICK_FIRST = 'Tick the box to continue.';
export const SAVE_FAILED = 'We could not save your agreement. Check your connection and try again.';
export const NEW_TERMS = 'We changed our terms. Read them and agree again to continue.';

export const NOTICE: readonly Block[] = [
  text(
    'Thank you for helping with Other Tongue. You check Telugu words and phrases. Your answers make the app better.',
  ),
  heading('What we keep'),
  list(
    'Your account: your user name, and your email address if you gave one.',
    'Your answers, the free text and the comments that you write.',
    'The time of each answer and of each change.',
    'The export: the file in which the admin collects your answers.',
  ),
  heading('Why'),
  list(
    'We keep them to put your answers into the Telugu content of the app.',
    'We do not use them for anything else. We do not sell them. We do not show advertisements.',
    'You agree to this. You can take back your agreement for the future. Ask the admin.',
  ),
  heading('Who sees it'),
  list(
    'Only the admin of the project sees your answers while they are in the portal.',
    'Other reviewers do not see your answers in the portal.',
    'Your name is never published. The content uses a code, such as "ns-1", not your name. The code stays the same for you.',
  ),
  heading('What you agree to'),
  list(
    'You are 18 years old or older.',
    'You wrote your answers, free text and comments yourself.',
    'You license your answers, free text and comments under CC BY-SA 4.0. The licence starts when the admin publishes them on GitHub. It lets other people copy and change them, also for money. They must give credit and use the same licence.',
    'You agree that we give credit without your name. The credit reads "Seed vocabulary by a native Telugu speaker. Review by native Telugu speakers, who are not named."',
  ),
  heading('Keep in mind'),
  list(
    "Do not write personal data in free text or comments. For example, do not write your address, a phone number, or another person's name. The free text and comments can become public.",
    'Your answers are public when the admin publishes them on GitHub. You cannot take the licence back after that. You can ask us to stop future use of your answers. Then the project does not use them in new content or to check new content.',
  ),
  heading('Your rights'),
  list(
    'You can see your answers in "My answers".',
    'You can change an answer until the admin collects your answers.',
    'You can ask the admin for a copy of your data.',
    'You can ask the admin to delete your account and your answers in the portal.',
    'You can complain to a data protection authority. In India this is the Data Protection Board of India.',
  ),
];

/**
 * Part 2, the "How we keep your data" page. Its title is `PRIVACY_LINK`. The page shows the
 * contact address between these two lists.
 */
export const PRIVACY_WHO: readonly Block[] = [
  heading('Who is responsible'),
  text(
    'The Other Tongue project runs the portal. The admin of the project handles your requests. Write to the contact address shown in the portal to ask for a copy or a deletion.',
  ),
];

export const PRIVACY_REST: readonly Block[] = [
  heading('What the portal keeps'),
  table(
    ['Data', 'Detail'],
    [
      'Account',
      'User name, a scrambled form of your password (never the password itself), email address (optional), a new email address that waits for your confirmation, scrambled forms of your recovery codes, time of creation, time of last sign-in.',
    ],
    ['Invite', 'Which invite you used, and when.'],
    ['Reviewer link', 'An internal link from your account to your code (for example "ns-1").'],
    [
      'Answers',
      'The item, the choice you made, the free text that you write, and your comments on items.',
    ],
    ['Times', 'The time of each answer, and of each change.'],
    [
      'Export',
      "A record in the portal, and a file on the admin's computer. The admin collects your answers and comments in this file.",
    ],
    [
      'Question groups',
      'A question group is a set of questions. We keep a list of the groups that the admin gave to you.',
    ],
    [
      'Marks of final items',
      'For each item that the admin collected from you, the portal keeps a mark. The portal shows "Final" on such an item. The mark names the question group, the item and the export. It holds no answer text. With this mark, the portal does not accept a new answer for that item in that question group.',
    ],
    [
      'Terms',
      'Each terms version that you accepted, and the time of each acceptance. We keep all of them.',
    ],
    [
      'Sessions',
      'A sign-in session in a cookie. The server keeps when the session started, when you last used it, and how you signed in. The cookie has no tracking use.',
    ],
    ['Device cookie', 'A cookie that marks your device. It lasts 30 days.'],
    [
      'Security log',
      'A log of sign-in and account events, for the safety of the service. It also records the admin\'s work in the review portal. For example, the admin adds a question group, collects answers or deletes old answers. An entry can hold your code (for example "ns-1"). It holds no answer text and no comment text.',
    ],
    [
      'Program log',
      'The technical log of the app. It records sign-in and account events and the admin\'s work on question groups. It also records each answer or comment that you save, and a line when we send you an email. A line can hold your user ID (random letters and numbers, not your name) or your code (for example "ns-1"). It holds no user name, email address or password. It holds no answer text and no comment text.',
    ],
    [
      'Database log',
      'The technical log of errors in the database. Some error lines can hold a user name, an email address or your user ID. For example, someone signs up with a user name that is already in use. The log can then hold that name.',
    ],
    [
      'Email links',
      'One-time links in the emails that we send you. The server keeps a scrambled form of each link. It also keeps the address that each link went to.',
    ],
    [
      'Proxy log',
      'The server that receives your requests keeps a log of requests. The log holds details such as the IP address, the time, the page requested and your browser. It holds no request body and no cookie. It keeps the log for at most 14 days.',
    ],
    [
      'Backups',
      'The service that runs the portal makes an encrypted copy of the database each day. It keeps each copy for at most 183 days. If the daily backup job stops or fails, copies can stay longer than 183 days until the admin checks the backups and acts.',
    ],
  ),
  text(
    'The portal keeps no analytics and no advertising data. It does not use the answers to learn anything about you.',
  ),
  heading('Why, and on what basis'),
  table(
    ['Purpose', 'Data', 'Basis'],
    [
      'Let you sign in and keep your answers safe',
      'Account, invite, sessions, device cookie, email links, security log, program log, database log, proxy log, backups',
      'Needed to give the service you asked for. Security of the service.',
    ],
    [
      'Record your answers to check the Telugu content',
      'Answers, free text, comments, times, export, question groups, marks of final items',
      'Your consent (the terms above). You can take it back for the future. Ask the admin.',
    ],
    [
      'Prove that you agreed',
      'Terms versions and times',
      'Our need to show that the licence is valid.',
    ],
  ),
  heading('Where it goes'),
  list(
    'While the answers are in the portal, only the admin sees them.',
    'When the admin publishes answers on GitHub, they carry your code (for example "ns-1"). They never carry your user name or email. GitHub shows the code and the credit line only.',
    'Account emails (sign-in, reset, notices and warnings) go through the email provider of the project (Zoho ZeptoMail, US data center). The provider sees your email address and the text of the message. It does not see your answers.',
    'The service that runs the portal keeps an encrypted copy of its backups at a cloud storage service. This copy may be stored in the United States or in other countries.',
    'The data can be stored and processed outside India.',
  ),
  heading('How long it is kept'),
  text(
    'The admin deletes old data from the portal in one run each day. Some rows in the table below say that the admin deletes data from the portal after 90 days. That data can stay for up to two more days. If the daily run is missed or fails, the data can stay longer, until the next successful run.',
  ),
  table(
    ['Data', 'Time'],
    [
      'Answers in the portal',
      'You can change them until the admin collects them in the export. After that we call them archived answers. The admin deletes older versions of an answer at the same time as the archived answer, or earlier (see the next row).',
    ],
    [
      'Older versions of an answer, in a question group that is open and that the admin has not collected',
      '90 days after a newer answer replaces the older version. Then the admin deletes the older version.',
    ],
    [
      'Archived answers',
      '90 days after the admin adds your answers to the content on GitHub. Then the admin deletes them.',
    ],
    [
      'Archived answers, if the admin never adds them to the content',
      '90 days after the admin collects your answers. Then the admin deletes them.',
    ],
    [
      'Answers that the admin never collects, in a question group that the project cancels or closes',
      '90 days after the project cancels or closes the question group. Then the admin deletes them.',
    ],
    [
      'Answers on GitHub',
      'For ever. These are public content. See "The licence cannot be taken back".',
    ],
    [
      'Account',
      'Until you ask to delete it, or 18 months after your last sign-in. The system sends warning emails first if you gave a verified email address.',
    ],
    [
      'Invite use and terms acceptances',
      'As long as the account. The admin deletes them with the account.',
    ],
    [
      'Reviewer link',
      'As long as the account. The admin deletes it with the account. Your code stays reserved, with no link to an account, so no other person gets it.',
    ],
    ['Question groups', 'As long as the account. The admin deletes them with the account.'],
    [
      'Marks of final items',
      'As long as the account. They stay after the admin deletes your archived answers. The admin deletes them with the account. If the admin cancels an export, the admin deletes its marks.',
    ],
    ['Sessions', '30 days with no use, and 90 days at most.'],
    ['Device cookie', '30 days.'],
    ['Export record in the portal', 'The admin deletes it with the archived answers.'],
    [
      "Export files on the admin's computer",
      'The admin deletes them when the admin adds your answers to the content on GitHub. If the admin never adds your answers, the admin deletes the files 90 days after the admin collects your answers.',
    ],
    [
      'Email links',
      'The link works for 30 minutes. If you use it, the system immediately deletes the link and the address. If you do not use it, an hourly cleanup deletes them after the link stops working, normally within an hour.',
    ],
    [
      'Security log',
      '90 days. The system deletes entries about sign-in, your account and your reviewer role after 90 days. The admin deletes entries about question groups and answers after 90 days. If you delete your account, each entry still stays for its 90 days. An entry about your account then has no link to you. An entry about question groups or answers can still hold your code.',
    ],
    [
      'Program log and database log',
      'There is no fixed time. The oldest lines are deleted when a log reaches its size limit. A line can stay after the admin deletes your account.',
    ],
    ['Proxy log', 'At most 14 days.'],
    [
      'Backups',
      'At most 183 days. If the daily backup job stops or fails, copies can stay longer than 183 days until the admin checks the backups and acts. A deleted answer stays in the backups until the system or the admin deletes the copies that hold it.',
    ],
  ),
  heading('Your rights'),
  text('The admin does each of these by hand.'),
  table(
    ['Right', 'How'],
    ['See', '"My answers" in the portal shows your answers in the portal.'],
    [
      'Copy',
      'Ask the admin. The admin sends you one file. It holds your account data, your answers and your comments. It also holds the terms versions that you accepted, your list of question groups and your marks of final items. It also holds the security log entries that hold your user ID or your reviewer code. If you also use the app to learn, the file also holds your progress and any problem report receipts that are still on the server.',
    ],
    [
      'Correct',
      'Change an answer in the portal until the admin collects your answers. After that, write a comment on the item in the portal, or tell the admin. The project then asks the question again.',
    ],
    [
      'Delete',
      'Ask the admin. The admin deletes your account, your answers and comments in the portal, and your archived answers. The admin also deletes your list of question groups and your marks of final items. Before the admin publishes your answers, the admin also removes them from the export and from the export files. The admin does not delete text that is already on GitHub, because the licence below covers it. Backups keep a copy until the system or the admin deletes the copies that hold it (at most 183 days). There is one exception. If the daily backup job stops or fails, copies can stay longer than 183 days until the admin checks the backups and acts. The admin does not delete security log entries when you delete your account. They stay for the time in "How long it is kept". The program log and the database log also keep lines after the deletion.',
    ],
    [
      'Stop future use',
      'Ask the admin. Then the project does not use your answers in new content or to check new content.',
    ],
    ['Take back your agreement', 'Ask the admin. This works for the future only.'],
    [
      'Complain',
      'Ask the admin first. You can also complain to a data protection authority. In India this is the Data Protection Board of India. In the EU or the UK, use the authority of your country.',
    ],
  ),
  text('The admin answers within 30 days.'),
  heading('The licence cannot be taken back'),
  text(
    'CC BY-SA 4.0 is a licence for everyone and for ever. The licence starts when the admin publishes your answers on GitHub. You cannot take it back for an answer that is public. Other people may have copied it by then. We can remove it from future versions of the content. We cannot remove the copies that other people hold.',
  ),
  heading('Children'),
  text('The portal is for adults. Do not create an account if you are under 18.'),
  heading('Changes'),
  text('A change in meaning gets a new terms version. You must agree again to continue.'),
];
