/** Study Buddy is 18+ only. The server re-checks this; the app check is for a clear message. */
export const MIN_AGE = 18;
const MAX_AGE = 100;

export type BirthdayResult =
  | { status: 'incomplete' }
  | { status: 'invalid' }
  | { status: 'minor'; age: number }
  | { status: 'adult'; age: number; isoDate: string };

/** Whole years between the birthday and `today`, counting the birthday itself as a new year. */
export function ageOn(year: number, month: number, day: number, today: Date): number {
  let age = today.getFullYear() - year;
  const m = today.getMonth() + 1;
  if (m < month || (m === month && today.getDate() < day)) age -= 1;
  return age;
}

/** Validates day/month/year text fields and classifies the result. */
export function checkBirthday(dayText: string, monthText: string, yearText: string, today = new Date()): BirthdayResult {
  if (!dayText || !monthText || yearText.length < 4) return { status: 'incomplete' };
  const day = Number(dayText);
  const month = Number(monthText);
  const year = Number(yearText);
  if (![day, month, year].every(Number.isInteger)) return { status: 'invalid' };
  if (month < 1 || month > 12 || day < 1) return { status: 'invalid' };
  // Day 0 of the next month is the last day of this month (handles leap years).
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > daysInMonth) return { status: 'invalid' };

  const age = ageOn(year, month, day, today);
  if (age < 0 || age > MAX_AGE) return { status: 'invalid' };
  if (age < MIN_AGE) return { status: 'minor', age };
  const pad = (n: number) => String(n).padStart(2, '0');
  return { status: 'adult', age, isoDate: `${year}-${pad(month)}-${pad(day)}` };
}
