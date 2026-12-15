/**
 * Server-side validation for the onboarding profile. Never trust the app:
 * every field is checked again here before anything is written.
 */

export const MIN_AGE = 18;
const MAX_AGE = 100;

export const SCHOOL_TYPES = ['university', 'college', 'vocational', 'online', 'bootcamp', 'other'] as const;
export const LEVELS = ["Bachelor's", "Master's", 'PhD', 'Diploma or certificate', 'Foundation year', 'Other'] as const;
export const MAX_SUBJECTS_EACH = 8;
export const MAX_TAGS = 40;

export type ProfileInput = {
  firstName: string;
  birthdate: string;
  schoolType: (typeof SCHOOL_TYPES)[number];
  school: string;
  programme: string;
  level: (typeof LEVELS)[number];
  strong: string[];
  weak: string[];
  tags: string[];
};

export class ValidationError extends Error {
  constructor(
    message: string,
    readonly reason: 'invalid' | 'underage' = 'invalid',
  ) {
    super(message);
  }
}

/** Whole years on `today` (UTC), counting the birthday itself as the new year. */
export function ageOn(birthdate: string, today: Date): number {
  const [y, m, d] = birthdate.split('-').map(Number);
  let age = today.getUTCFullYear() - y;
  const tm = today.getUTCMonth() + 1;
  if (tm < m || (tm === m && today.getUTCDate() < d)) age -= 1;
  return age;
}

function isRealDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function text(v: unknown, field: string, min: number, max: number): string {
  if (typeof v !== 'string') throw new ValidationError(`${field} must be text`);
  const s = v.replace(/\s+/g, ' ').trim();
  if (s.length < min || s.length > max) throw new ValidationError(`${field} must be ${min}–${max} characters`);
  return s;
}

function list(v: unknown, field: string, min: number, max: number, itemMax: number): string[] {
  if (!Array.isArray(v)) throw new ValidationError(`${field} must be a list`);
  const items = v.map((x, i) => text(x, `${field}[${i}]`, 1, itemMax));
  const unique = [...new Map(items.map((s) => [s.toLowerCase(), s])).values()];
  if (unique.length < min || unique.length > max) throw new ValidationError(`${field} needs ${min}–${max} items`);
  return unique;
}

export const MAX_BIO = 300;

export type EditableProfile = Omit<ProfileInput, 'birthdate'> & { bio?: string };

/** Validates the fields a person can edit after onboarding (everything but the birthday). */
export function validateEditable(raw: unknown, opts: { withBio?: boolean } = {}): EditableProfile {
  if (!raw || typeof raw !== 'object') throw new ValidationError('Missing profile');
  const r = raw as Record<string, unknown>;

  if (!SCHOOL_TYPES.includes(r.schoolType as never)) throw new ValidationError('schoolType is not valid');
  if (!LEVELS.includes(r.level as never)) throw new ValidationError('level is not valid');

  const strong = list(r.strong, 'strong', 1, MAX_SUBJECTS_EACH, 60);
  const weak = list(r.weak, 'weak', 1, MAX_SUBJECTS_EACH, 60);
  const both = new Set(strong.map((s) => s.toLowerCase()));
  if (weak.some((s) => both.has(s.toLowerCase()))) throw new ValidationError('A subject cannot be in both lists');

  const out: EditableProfile = {
    firstName: text(r.firstName, 'firstName', 1, 40),
    schoolType: r.schoolType as ProfileInput['schoolType'],
    school: text(r.school, 'school', 2, 80),
    programme: text(r.programme, 'programme', 2, 80),
    level: r.level as ProfileInput['level'],
    strong,
    weak,
    tags: list(r.tags ?? [], 'tags', 0, MAX_TAGS, 40),
  };
  if (opts.withBio) {
    if (r.bio !== undefined && typeof r.bio !== 'string') throw new ValidationError('bio must be text');
    const bio = (typeof r.bio === 'string' ? r.bio : '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    if (bio.length > MAX_BIO) throw new ValidationError(`bio must be at most ${MAX_BIO} characters`);
    out.bio = bio;
  }
  return out;
}

/** Lower-cased subject keys, stored next to the profile so Discover can query on them. */
export function subjectKeys(list: string[]): string[] {
  return [...new Set(list.map((s) => s.trim().toLowerCase().replace(/\s+/g, ' ')))];
}

/** Returns a clean profile plus the computed age, or throws ValidationError. */
export function validateProfile(raw: unknown, today = new Date()): { profile: ProfileInput; age: number } {
  if (!raw || typeof raw !== 'object') throw new ValidationError('Missing profile');
  const r = raw as Record<string, unknown>;

  const birthdate = typeof r.birthdate === 'string' ? r.birthdate : '';
  if (!isRealDate(birthdate)) throw new ValidationError('birthdate must be a real date (YYYY-MM-DD)');
  const age = ageOn(birthdate, today);
  if (age < 0 || age > MAX_AGE) throw new ValidationError('birthdate is out of range');
  if (age < MIN_AGE) throw new ValidationError('Study Buddy is 18+ only', 'underage');

  const { bio: _bio, ...fields } = validateEditable(r);
  return { age, profile: { ...fields, birthdate } };
}
