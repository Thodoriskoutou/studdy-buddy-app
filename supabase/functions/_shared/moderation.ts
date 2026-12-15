/** Safety reports (pure helpers, unit-tested). */

/** Security plan: three upheld reports suspend the account. */
export const UPHELD_TO_SUSPEND = 3;
/** Reported chats are kept for review this long. */
export const EVIDENCE_DAYS = 30;
/** Resolved reports are kept this long (privacy policy), so repeat abuse can be recognised. */
export const REPORT_KEEP_DAYS = 365;
export const EVIDENCE_MESSAGES = 50;
/** More reports than this from one person in a day are not queued (abuse of the report button). */
export const REPORTS_PER_DAY = 10;

export const shouldSuspend = (upheldCount: number) => upheldCount >= UPHELD_TO_SUSPEND;
