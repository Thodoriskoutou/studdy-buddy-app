import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The demo account's data: the same tables and columns as the Supabase
 * schema, kept on the phone and saved between launches. Nothing here leaves
 * the device. Deleting the demo account (Settings) wipes it, so the next
 * "Try the demo" starts over with onboarding.
 */

export const DEMO_UID = '00000000-0000-4000-8000-00000000d3e0';
export const DEMO_EMAIL = 'demo@studybuddy.app';

export type ProfileRow = {
  id: string;
  first_name: string;
  age: number;
  school_type: string;
  school: string;
  programme: string;
  level: string;
  bio: string;
  strong: string[];
  weak: string[];
  tags: string[];
  photos: string[];
  boost_until: string | null;
  paused: boolean;
};

export type MatchRow = {
  id: string;
  member_a: string;
  member_b: string;
  status: 'active' | 'closed';
  swap: Record<string, { learns: string[]; teaches: string[] }>;
  last_message: { text: string; sender: string; kind: string } | null;
  last_activity_at: string;
  read: Record<string, string>;
  message_count: number;
};

export type MessageRow = {
  id: string;
  match_id: string;
  kind: 'text' | 'session';
  sender: string;
  text: string | null;
  flag: string | null;
  session: { at: string; place: string; learn: string; teach: string; status: 'proposed' | 'accepted' | 'declined' } | null;
  created_at: string;
};

export type RequestRow = { id: string; from_uid: string; to_uid: string; status: 'pending' | 'accepted' | 'declined'; revealed: boolean };

export type DemoState = {
  profiles: ProfileRow[];
  matches: MatchRow[];
  messages: MessageRow[];
  requests: RequestRow[];
  /** People I skipped, newest last (for undo). */
  skipped: string[];
  blocked: { uid: string; at: number }[];
  /** People who will match at once when I ask them (they "already asked me"). */
  likesMe: string[];
  entitlements: { pro: boolean; expires_at: string | null };
  settings: { push: boolean; paused: boolean };
  lastRevealDay: string | null;
  /** My photo ids → the local file they came from (the demo has no photo server). */
  photoUris: Record<string, string>;
};

const KEY = 'studybuddy.demo.state';

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function person(
  n: number,
  first_name: string,
  age: number,
  school_type: string,
  school: string,
  programme: string,
  level: string,
  bio: string,
  strong: string[],
  weak: string[],
  tags: string[],
): ProfileRow {
  return { id: id(n), first_name, age, school_type, school, programme, level, bio, strong, weak, tags, photos: [], boost_until: null, paused: false };
}

const PEOPLE: ProfileRow[] = [
  person(101, 'Leo', 22, 'university', 'University of Athens', 'Economics', "Bachelor's",
    'Second year, always up for past papers before exams. I can explain maths slowly and patiently.',
    ['Mathematics', 'Econometrics', 'Programming'], ['Accounting', 'English'], ['Past papers', 'Library', 'Night owl', 'Football']),
  person(102, 'Sofia', 20, 'university', 'Athens University of Economics and Business', 'Business Administration', "Bachelor's",
    'Love a good café session. Strong in stats, terrible at writing essays.',
    ['Statistics', 'Mathematics'], ['Academic Writing', 'Accounting'], ['Café', 'Flashcards', 'Early bird', 'Travel']),
  person(103, 'Nikos', 24, 'university', 'National Technical University of Athens', 'Computer Science', "Master's",
    'Coding all day, happy to help with Python. Need someone for econometrics.',
    ['Programming', 'Physics'], ['Econometrics', 'Statistics'], ['Coding', 'Online call', 'Gaming', 'Night owl']),
  person(104, 'Maria', 21, 'college', 'Metropolitan College', 'Accounting & Finance', 'Diploma or certificate',
    'Exam season survivor. Let’s swap: I do your accounting, you do my maths.',
    ['Accounting', 'Business Law'], ['Mathematics', 'Statistics'], ['Pomodoro', 'Library', 'Pass an exam', 'Music']),
  person(105, 'Daniel', 23, 'online', 'Open University', 'Psychology', "Bachelor's",
    'Studying online from Thessaloniki. Great at English and essays.',
    ['English', 'Academic Writing'], ['Statistics', 'Programming'], ['Online call', 'Summaries', 'Weekends', 'Reading']),
  person(106, 'Eleni', 19, 'vocational', 'IEK Athens', 'Web Development', 'Diploma or certificate',
    'Front-end dev in training. I can teach HTML/CSS and some JavaScript.',
    ['Programming', 'English'], ['Mathematics', 'Business Law'], ['Practice problems', 'Café', 'Art', 'Chill']),
  person(107, 'Kostas', 25, 'university', 'University of Piraeus', 'Finance', "Master's",
    'Finance master’s, econometrics nerd. Looking for a study buddy for business law.',
    ['Econometrics', 'Statistics', 'Mathematics'], ['Business Law', 'Academic Writing'], ['Past papers', 'On campus', 'Gym', 'Chess']),
  person(108, 'Anna', 22, 'bootcamp', 'Le Wagon', 'Data Science', 'Other',
    'Switching careers into data. Need maths help, can help with Python and English.',
    ['Programming', 'English'], ['Mathematics', 'Statistics'], ['Explaining out loud', 'Online call', 'Hiking', 'Curious']),
];

/** The demo account's own profile, ready to go (onboarding is skipped the first time). */
export function demoProfile(): ProfileRow {
  return {
    ...person(0, 'Alex', 21, 'university', 'University of Athens', 'Economics', "Bachelor's",
      'Economics student who likes explaining things. Looking for help with maths before finals.',
      ['Accounting', 'Statistics', 'English'], ['Mathematics', 'Programming', 'Econometrics'], ['Past papers', 'Library', 'Night owl', 'Football', 'Chill']),
    id: DEMO_UID,
  };
}

function swapFor(me: ProfileRow, them: ProfileRow) {
  const has = (list: string[], s: string) => list.some((x) => x.toLowerCase() === s.toLowerCase());
  return {
    [me.id]: { learns: them.strong.filter((s) => has(me.weak, s)), teaches: me.strong.filter((s) => has(them.weak, s)) },
    [them.id]: { learns: me.strong.filter((s) => has(them.weak, s)), teaches: them.strong.filter((s) => has(me.weak, s)) },
  };
}

export function newMatch(me: ProfileRow, them: ProfileRow, matchId: string, at = new Date().toISOString()): MatchRow {
  return {
    id: matchId,
    member_a: me.id,
    member_b: them.id,
    status: 'active',
    swap: swapFor(me, them),
    last_message: null,
    last_activity_at: at,
    read: {},
    message_count: 0,
  };
}

/** A fresh demo: a finished profile, one chat with Leo, three requests waiting. */
export function seed(): DemoState {
  const me = demoProfile();
  const leo = PEOPLE[0];
  const match = newMatch(me, leo, 'demo-match-leo', ago(90));
  const messages: MessageRow[] = [
    { id: 'demo-msg-1', match_id: match.id, kind: 'text', sender: leo.id, text: 'Hey Alex! Saw you need help with maths 🙂', flag: null, session: null, created_at: ago(95) },
    { id: 'demo-msg-2', match_id: match.id, kind: 'text', sender: me.id, text: 'Yes! Calculus is killing me. I can help you with accounting in return.', flag: null, session: null, created_at: ago(93) },
    { id: 'demo-msg-3', match_id: match.id, kind: 'text', sender: leo.id, text: 'Deal. Library on Thursday?', flag: null, session: null, created_at: ago(90) },
  ];
  match.last_message = { text: 'Deal. Library on Thursday?', sender: leo.id, kind: 'text' };
  match.message_count = messages.length;
  return {
    profiles: [me, ...PEOPLE],
    matches: [match],
    messages,
    requests: [
      { id: 'demo-req-1', from_uid: id(104), to_uid: me.id, status: 'pending', revealed: false },
      { id: 'demo-req-2', from_uid: id(108), to_uid: me.id, status: 'pending', revealed: false },
      { id: 'demo-req-3', from_uid: id(105), to_uid: me.id, status: 'pending', revealed: false },
    ],
    skipped: [],
    blocked: [],
    likesMe: [id(102), id(107)],
    entitlements: { pro: false, expires_at: null },
    settings: { push: true, paused: false },
    lastRevealDay: null,
    photoUris: {},
  };
}

let state: DemoState | null = null;

export async function loadState(): Promise<DemoState> {
  if (state) return state;
  const saved = await AsyncStorage.getItem(KEY).catch(() => null);
  try {
    state = saved ? (JSON.parse(saved) as DemoState) : seed();
  } catch {
    state = seed();
  }
  return state;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function save() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (state) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, 300);
}

/** Starts the demo over: the next load returns a fresh seed (or, with `empty`, no profile so onboarding runs). */
export async function resetState(empty = false) {
  state = seed();
  if (empty) {
    state.profiles = state.profiles.filter((p) => p.id !== DEMO_UID);
    state.matches = [];
    state.messages = [];
  }
  await AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  changed('profiles', 'matches', 'messages', 'entitlements', 'accounts');
}

type Listener = (table: string) => void;
const listeners = new Set<Listener>();

/** Live updates for the demo (what Supabase Realtime does for real accounts). */
export function onDemoChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Call after changing `state`: saves it and tells live queries on those tables. */
export function changed(...tables: string[]) {
  save();
  for (const t of tables) for (const l of listeners) l(t);
}
