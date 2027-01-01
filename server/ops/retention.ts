/**
 * How long the operations journal keeps a call and its result. At least 30
 * days: `@mrmeg/ops` refuses less. What people are told (`speech.status`, for
 * the dictation sheet) and what the runtime does both come from here.
 */
export const JOURNAL_DAYS = 30;
