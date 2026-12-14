import type { IconName } from '@/components/Icon';

export type SchoolType = 'university' | 'college' | 'vocational' | 'online' | 'bootcamp' | 'other';

export const SCHOOL_TYPES: { id: SchoolType; name: string; placeholder: string; icon: IconName }[] = [
  { id: 'university', name: 'University', placeholder: 'Search universities', icon: 'university' },
  { id: 'college', name: 'College', placeholder: 'Search colleges', icon: 'college' },
  { id: 'vocational', name: 'Vocational', placeholder: 'Search vocational or trade schools', icon: 'vocational' },
  { id: 'online', name: 'Online', placeholder: 'Search online schools or platforms', icon: 'online' },
  { id: 'bootcamp', name: 'Bootcamp or course', placeholder: 'Search bootcamps and courses', icon: 'bootcamp' },
  { id: 'other', name: 'Something else', placeholder: 'Tell us where you study', icon: 'other' },
];

export const LEVELS = ["Bachelor's", "Master's", 'PhD', 'Diploma or certificate', 'Foundation year', 'Other'] as const;
export type Level = (typeof LEVELS)[number];

/** Limits match the draft Firestore rules (strong/weak ≤ 8, photos ≤ 6). */
export const MAX_SUBJECTS_EACH = 8;
export const MIN_PHOTOS = 2;
export const MAX_PHOTOS = 6;

/** Suggestions until the server can suggest by programme. */
export const POPULAR_SUBJECTS = [
  'Mathematics',
  'Statistics',
  'Accounting',
  'Econometrics',
  'Business Law',
  'Programming',
  'Physics',
  'Chemistry',
  'Biology',
  'Academic Writing',
  'English',
];

export const TAG_GROUPS: { title: string; tags: string[] }[] = [
  {
    title: 'How I study',
    tags: ['Past papers', 'Flashcards', 'Pomodoro', 'Explaining out loud', 'Practice problems', 'Summaries', 'Mind maps', 'Silent focus', 'Group work'],
  },
  { title: 'When', tags: ['Early bird', 'Night owl', 'Between classes', 'Weekends', 'Last-minute crammer'] },
  { title: 'Where', tags: ['Library', 'Café', 'Online call', 'At home', 'On campus', 'Outdoors'] },
  {
    title: 'Goals this semester',
    tags: ['Pass an exam', 'Raise my grade', 'Thesis or final project', 'Certification', 'Internship prep', 'Learn a language'],
  },
  {
    title: 'Outside class',
    tags: [
      'Football', 'Basketball', 'Volleyball', 'Gym', 'Running', 'Hiking', 'Swimming', 'Gaming', 'Anime', 'Cinema',
      'Series', 'Photography', 'Music', 'Guitar', 'Dance', 'Cooking', 'Travel', 'Volunteering', 'Podcasts',
      'Board games', 'Chess', 'Reading', 'Coding', 'Fashion', 'Art', 'Cars', 'Pets',
    ],
  },
  { title: 'Languages', tags: ['English', 'Spanish', 'French', 'German', 'Mandarin', 'Arabic', 'Hindi', 'Portuguese', 'Greek'] },
  { title: 'My vibe', tags: ['Chatty', 'Quiet', 'Funny', 'Organised', 'Chill', 'Competitive', 'Patient', 'Curious'] },
];
