import { isBySchool, onExamsChange } from './exams';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { DiagnosticQuestion } from '../types';
import { DIAGNOSTIC_QUESTIONS } from '../data/nigerian-curriculum';
import { NEWS } from '../data/news';
import type { NewsItem } from '../data/news';
import { COURSE_SEED, FACULTY_SET_SEED } from '../data/courses';
import { API_BASE, api, isLive } from '../services/api';
import type { CourseExam, FacultySet } from '../data/courses';

export type { FacultySet };

/* -----------------------------------------------------------------------------
   Content store for the admin CMS and the student pages.

   Demo mode (no backend): everything persists to localStorage, so what an
   admin publishes shows up for students in the same browser.
   Live: questions come from the database. Students load the published ones,
   a signed-in admin loads everything (syncQuestions), and every change is
   sent to the server. Questions saved in this browser before the site used
   the database are kept aside so an admin can upload them
   (browserOnlyQuestions / uploadBrowserQuestions). News and courses still
   live in this browser.
   -------------------------------------------------------------------------- */

export const CMS_SUBJECTS = [
  'English',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Economics',
  'Government',
  'Literature',
  'Geography',
  'Commerce',
  'Accounting',
  'Agricultural Science',
  'Further Mathematics',
  'CRS',
  'IRS',
  'Civic Education',
  'History',
  'Computer Studies',
] as const;
export type CmsSubject = (typeof CMS_SUBJECTS)[number];

/** Exam bodies, each its own past-question collection. Kept in step with
    Admin → Settings → Exams (lib/exams.ts): every exam for admins, the
    switched-on ones for students. */
export const EXAM_TYPES: string[] = [];
/** The syllabus practice bank: questions admins set per subject and topic, not from a paper. */
export const PRACTICE = 'Practice' as const;
/** An exam's code ('UTME', 'WAEC', one an admin added), or the practice bank. */
export type ExamType = string;

/** What students and admins see. UTME is the JAMB exam. */
export const EXAM_LABEL: Record<ExamType, string> = { Practice: 'Practice' };
export const EXAM_FULL_NAME: Record<ExamType, string> = { Practice: 'Syllabus practice' };

onExamsChange((exams) => {
  EXAM_TYPES.splice(0, EXAM_TYPES.length, ...exams.map((e) => e.id));
  for (const e of exams) {
    EXAM_LABEL[e.id] = e.label;
    EXAM_FULL_NAME[e.id] = e.name;
  }
});

/** Post-UTME papers belong to a university. */
export const needsSchool = (exam: string) => isBySchool(exam);

export type Status = 'draft' | 'published';

export interface CmsQuestion {
  id: number;
  subject: CmsSubject;
  examType: ExamType;
  /** Practice questions only: the exam they're written for (missing = every exam). */
  target?: string;
  /** Post-UTME only: the school's short name, e.g. "UNILAG". */
  school?: string;
  year: number | null;
  topic: string;
  question: string;
  options: { label: string; text: string }[];
  correctAnswer: string;
  explanation: string;
  /** Where the answer came from — AI-suggested answers need a human check. */
  answerSource: 'paper' | 'ai' | 'manual';
  source: string;
  status: Status;
  needsReview: boolean;
  reviewNote: string;
  /** A diagram the question needs (Biology, Physics…): an uploaded image (/uploads/…, or a data URL in demo mode). */
  image?: string;
  imageAlt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CmsNews extends NewsItem {
  status: Status;
  /** When the news watcher found it online: a draft waiting to be checked. */
  foundAt?: string;
}

export interface CmsCourse {
  id: string;
  /** UTME: the course. WAEC/NECO/GCE: the class (Science, Arts, Commercial). */
  name: string;
  /** UTME: the faculty. Empty for school-cert classes. */
  faculty: string;
  /** UTME: four subjects, English first. Others: the class's subjects. */
  subjects: string[];
  note: string;
  exam: CourseExam;
}

export interface Activity {
  at: string;
  text: string;
}

interface CmsState {
  version: 1;
  questions: CmsQuestion[];
  news: CmsNews[];
  courses: CmsCourse[];
  /** JAMB faculty practice sets: one subject combination per faculty. */
  facultySets: FacultySet[];
  activity: Activity[];
}

const KEY = 'itutor-cms-v1';
const now = () => new Date().toISOString();

const seedSets = () => FACULTY_SET_SEED.map((f) => ({ ...f, subjects: [...f.subjects] }));

const seed = (): CmsState => ({
  version: 1,
  questions: DIAGNOSTIC_QUESTIONS.map((q) => ({
    id: q.id,
    subject: q.subject as CmsSubject,
    examType: 'UTME',
    year: null,
    topic: q.topic,
    question: q.question,
    options: q.options,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation,
    answerSource: 'paper',
    source: 'i-Tutor starter bank',
    status: 'published',
    needsReview: false,
    reviewNote: '',
    createdAt: '2026-09-01T09:00:00.000Z',
    updatedAt: '2026-09-01T09:00:00.000Z',
  })),
  news: NEWS.map((n) => ({ ...n, status: 'published' as Status })),
  courses: COURSE_SEED.map((c) => ({ ...c, subjects: [...c.subjects] })),
  facultySets: seedSets(),
  activity: [{ at: now(), text: 'Content store created with the starter questions and news.' }],
});

const load = (): CmsState => {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CmsState;
      if (parsed.version === 1 && Array.isArray(parsed.questions)) {
        if (!Array.isArray(parsed.courses)) parsed.courses = COURSE_SEED.map((c) => ({ ...c, subjects: [...c.subjects] }));
        // Older saves: health courses split across "Medicine"/"Pharmacy", and
        // every course was JAMB (no exam field, no WAEC/NECO/GCE classes).
        parsed.courses = parsed.courses.map((c) => ({
          ...c,
          exam: c.exam ?? 'UTME',
          faculty: c.faculty === 'Medicine' || c.faculty === 'Pharmacy' ? 'Medicine & Health' : c.faculty,
        }));
        if (!parsed.courses.some((c) => c.exam !== 'UTME')) {
          parsed.courses.push(...COURSE_SEED.filter((c) => c.exam !== 'UTME').map((c) => ({ ...c, subjects: [...c.subjects] })));
        }
        if (!Array.isArray(parsed.facultySets)) parsed.facultySets = seedSets();
        return parsed;
      }
    }
  } catch {
    /* corrupt or blocked storage — fall back to seed */
  }
  return seed();
};

let state: CmsState = typeof window === 'undefined' ? seed() : load();
const listeners = new Set<() => void>();

// Live: the database owns the questions. What this browser had saved stays
// aside (and stays in storage) until an admin uploads it.
let browserQuestions: CmsQuestion[] = [];
if (isLive) {
  browserQuestions = state.questions;
  state = { ...state, questions: [] };
}
let questionsReady = !isLive;

const save = () => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(isLive ? { ...state, questions: browserQuestions } : state));
  } catch {
    /* quota or blocked — keep working in memory */
  }
};

const commit = (next: CmsState, activity?: string) => {
  state = activity
    ? { ...next, activity: [{ at: now(), text: activity }, ...next.activity].slice(0, 40) }
    : next;
  save();
  listeners.forEach((l) => l());
};

// Keep tabs in sync (admin in one tab, student view in another).
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      const next = load();
      state = isLive ? { ...next, questions: state.questions } : next;
      listeners.forEach((l) => l());
    }
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/* ------------------------------------------------------------------ Hooks */

export const useCms = () => useSyncExternalStore(subscribe, () => state);

/** The questions held in this browser (demo mode's whole bank). */
export const localQuestions = () => state.questions;

/** False until the live question bank (admins) or the paper index (students) has loaded; always true in demo mode. */
export const useQuestionsReady = () => useSyncExternalStore(subscribe, () => questionsReady);

/* ------------------------------------------------------------ Live sync */

const errorListeners = new Set<(message: string) => void>();
/** Hear about changes the server refused (the admin shows them as a toast). */
export const onCmsError = (fn: (message: string) => void) => {
  errorListeners.add(fn);
  return () => {
    errorListeners.delete(fn);
  };
};
const report = (message: string) => errorListeners.forEach((fn) => fn(message));

let syncScope: 'student' | 'admin' = 'student';

/** Live: load what the pages need. A signed-in admin gets the whole bank;
    students get the paper index (a few KB) and fetch questions as they open
    them (fetchQuestions), instead of the whole bank (about 2 MB). */
export function syncQuestions(scope: 'student' | 'admin' = syncScope): Promise<void> {
  if (!isLive) return Promise.resolve();
  syncScope = scope;
  void syncNews(scope);
  if (scope === 'student') return syncIndex();
  // The practice bank isn't loaded whole: students get random sets, and
  // Admin → Practice questions pages through it (services/practice).
  // The whole bank is about 2 MB: on slow mobile data it needs more than the
  // usual 20 seconds, and one more try before giving up.
  const fetchBank = () => api<CmsQuestion[]>(scope === 'admin' ? '/api/admin/questions?bank=past' : '/api/questions', { timeout: 120_000 });
  return fetchBank()
    .catch(() => new Promise<void>((r) => window.setTimeout(r, 3000)).then(fetchBank))
    .then((rows) => {
      questionsReady = true;
      state = { ...state, questions: rows };
      listeners.forEach((l) => l());
    })
    .catch((error: Error) => {
      questionsReady = true;
      listeners.forEach((l) => l());
      report(error.message);
    });
}

/* ------------------------------------------------- Students: index + slices */

/** One paper with published questions: what the pages count and list. */
export interface PaperInfo {
  exam: string;
  subject: string;
  year: number | null;
  school: string;
  count: number;
}

let paperIndex: PaperInfo[] | null = null;
/** The bank's version (from the index): it goes in each question address, so
    a changed bank means new addresses and nobody is shown an old copy. */
let bankVersion = '';

function syncIndex(): Promise<void> {
  // Not "/api/questions/index": Vercel's clean addresses redirect any address
  // ending in /index (to /api/questions, the whole bank). vercel.json sends
  // this one to the server's index. Talking to the server directly (npm run
  // dev:live, or VITE_API_DIRECT) there's no Vercel in between, so ask for the
  // server's own address, which every server version has.
  const path = API_BASE ? '/api/questions/index' : '/api/question-papers';
  const get = () => api<{ version: string; papers: PaperInfo[] }>(path, { timeout: 30_000 });
  return get()
    .catch(() => new Promise<void>((r) => window.setTimeout(r, 3000)).then(get))
    .then((index) => {
      // Anything else (a redirect to the whole bank, an old server) isn't an index: the pages fall back.
      if (!index || !Array.isArray(index.papers)) throw new Error('The question list couldn’t be loaded. Please refresh.');
      paperIndex = index.papers;
      bankVersion = typeof index.version === 'string' ? index.version : '';
    })
    .catch((error: Error) => report(error.message))
    .finally(() => {
      questionsReady = true;
      listeners.forEach((l) => l());
    });
}

/** The same lines worked out from questions held here (demo mode, or an admin's whole bank). */
let derived: { from: CmsQuestion[]; rows: PaperInfo[] } | null = null;
const indexFrom = (questions: CmsQuestion[]): PaperInfo[] => {
  if (derived?.from === questions) return derived.rows;
  const rows = new Map<string, PaperInfo>();
  for (const q of questions) {
    if (q.status !== 'published' || q.examType === PRACTICE) continue;
    const key = [q.examType, q.subject, q.year ?? 0, q.school ?? ''].join('|');
    const row = rows.get(key) ?? { exam: q.examType, subject: q.subject, year: q.year, school: q.school ?? '', count: 0 };
    row.count += 1;
    rows.set(key, row);
  }
  derived = { from: questions, rows: [...rows.values()] };
  return derived.rows;
};

const currentIndex = () => paperIndex ?? (state.questions.length || !isLive ? indexFrom(state.questions) : null);

/** Every paper with published questions, or null while it loads. */
export const usePaperIndex = (): PaperInfo[] | null => useSyncExternalStore(subscribe, currentIndex);

/** Published questions in these papers, from the rows. */
export const countIn = (rows: PaperInfo[] | null, match: Partial<Pick<PaperInfo, 'exam' | 'subject' | 'school'>> & { year?: number | null }) =>
  (rows ?? [])
    .filter((r) => (match.exam === undefined || r.exam === match.exam) && (match.subject === undefined || r.subject === match.subject) && (match.school === undefined || r.school === match.school) && (match.year === undefined || r.year === match.year))
    .reduce((n, r) => n + r.count, 0);

export interface QuestionFilter {
  exam: string;
  subject?: string;
  year?: number | null;
  school?: string;
}

const slices = new Map<string, Promise<CmsQuestion[]>>();

/** Published questions for one exam (and subject, year, school): only what a page needs. */
export function fetchQuestions(f: QuestionFilter): Promise<CmsQuestion[]> {
  const match = (q: CmsQuestion) =>
    q.status === 'published' && q.examType === f.exam && (!f.subject || q.subject === f.subject) && (!f.year || q.year === f.year) && (!f.school || q.school === f.school);
  // Demo mode, or an admin who has the whole bank already.
  if (!isLive || state.questions.length) return Promise.resolve(state.questions.filter(match));
  const params = new URLSearchParams({ exam: f.exam });
  if (f.subject) params.set('subject', f.subject);
  if (f.year) params.set('year', String(f.year));
  if (f.school) params.set('school', f.school);
  if (bankVersion) params.set('v', bankVersion);
  const key = params.toString();
  let slice = slices.get(key);
  if (!slice) {
    slice = api<CmsQuestion[]>(`/api/questions?${key}`, { timeout: 60_000 });
    // A failed download is tried again next time, not remembered.
    slice.catch(() => slices.delete(key));
    slices.set(key, slice);
  }
  return slice;
}

/** The questions for a filter, fetched when it changes. null filter: nothing yet. */
export function useQuestions(f: QuestionFilter | null): { questions: CmsQuestion[]; loading: boolean; error: string; retry: () => void } {
  const key = f ? JSON.stringify([f.exam, f.subject ?? '', f.year ?? 0, f.school ?? '']) : '';
  const [result, setResult] = useState<{ key: string; questions: CmsQuestion[]; error: string }>({ key: '', questions: [], error: '' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!f) return;
    let on = true;
    fetchQuestions(f)
      .then((questions) => on && setResult({ key, questions, error: '' }))
      .catch((e: Error) => on && setResult({ key, questions: [], error: e.message }));
    return () => {
      on = false;
    };
    // The key stands for the filter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);
  const current = result.key === key;
  return {
    questions: current ? result.questions : [],
    loading: Boolean(f) && !current,
    error: current ? result.error : '',
    retry: () => {
      setResult((r) => ({ ...r, key: '' }));
      setAttempt((n) => n + 1);
    },
  };
}

/** The server takes at most 5000 ids per request: big selections (e.g. a whole exam) go in batches of 1000, one after another. */
const inBatches = async (ids: number[], send: (part: number[]) => Promise<unknown>) => {
  for (let i = 0; i < ids.length; i += 1000) await send(ids.slice(i, i + 1000));
};

/** Live: send a change to the server. If it's refused, say why and reload what the server has. */
/* ------------------------------------------------------------- Live news
   The database owns the news: the website shows what's published there, and
   Admin → News edits it there (drafts included, and the drafts the news
   watcher finds online). Until anything is published, the starter articles stay. */

export function syncNews(scope: 'student' | 'admin' = syncScope): Promise<void> {
  if (!isLive) return Promise.resolve();
  return api<CmsNews[]>(scope === 'admin' ? '/api/admin/news' : '/api/news', { timeout: 30_000 })
    .then(async (rows) => {
      if (scope === 'student' && !rows.length) return;
      // First time on the server: it starts with the built-in articles the
      // site has been showing, so nothing disappears from the homepage.
      // Anything else saved only in this browser goes up as a DRAFT: it was
      // never on the live site, so the admin checks it before anyone sees it.
      if (scope === 'admin' && !rows.length && state.news.length) {
        const builtIn = new Set(NEWS.map((n) => n.id));
        rows = await Promise.all(
          state.news.map((n) =>
            api<CmsNews>(`/api/admin/news/${encodeURIComponent(n.id)}`, {
              method: 'PUT',
              body: toServerNews(builtIn.has(n.id) ? n : { ...n, status: 'draft' }),
            }),
          ),
        );
      }
      state = { ...state, news: rows };
      listeners.forEach((l) => l());
    })
    .catch(() => undefined);
}

const remote = (work: Promise<unknown>) => {
  work.catch((error: Error) => {
    report(error.message);
    void syncQuestions();
  });
};

/** A news change the server refused: say so and reload the news from the server. */
const remoteNews = (work: Promise<unknown>) => {
  work.then(() => undefined, (error: Error) => {
    report(error.message);
    void syncNews('admin');
  });
};

/** The fields the server's news form takes (not the id, nor when it was found). */
const toServerNews = ({ id: _id, foundAt: _found, ...n }: CmsNews) => n;

const bankKey = (q: Pick<CmsQuestion, 'examType' | 'subject' | 'question'>) => `${q.examType}|${q.subject}|${questionKey(q.question)}`;

/** Live: questions saved only in this browser, from before the site used the database. */
export const browserOnlyQuestions = () => {
  const onServer = new Set(state.questions.map(bankKey));
  return browserQuestions.filter((q) => !onServer.has(bankKey(q)));
};

/** Live: put this browser's questions into the database, keeping their draft/published state. */
export async function uploadBrowserQuestions(): Promise<{ uploaded: number; failed: number; error?: string }> {
  const papers = new Map<string, QuestionDraft[]>();
  for (const { id: _id, createdAt: _c, updatedAt: _u, ...draft } of browserOnlyQuestions()) {
    const key = [draft.examType, draft.subject, draft.year ?? 0, draft.school ?? ''].join('|');
    papers.set(key, [...(papers.get(key) ?? []), draft]);
  }
  let uploaded = 0;
  let failed = 0;
  let error: string | undefined;
  const send = async (batch: QuestionDraft[]) => {
    const rows = await api<CmsQuestion[]>('/api/admin/questions', { method: 'POST', body: batch, timeout: 60_000 });
    uploaded += rows.length;
  };
  for (const group of papers.values()) {
    for (let i = 0; i < group.length; i += 400) {
      const batch = group.slice(i, i + 400);
      try {
        await send(batch);
      } catch (e) {
        // That paper is already on the server: add the missing questions one by one.
        if ((e as { status?: number }).status === 409) {
          for (const one of batch) {
            try {
              await send([one]);
            } catch (inner) {
              failed += 1;
              error = (inner as Error).message;
            }
          }
        } else {
          failed += batch.length;
          error = (e as Error).message;
        }
      }
    }
  }
  await syncQuestions('admin');
  if (!failed) {
    browserQuestions = [];
    save();
  }
  return { uploaded, failed, error };
}

/** Published questions in the four CBT subjects, shaped for the exam engine. */
export const toExamQuestion = (q: CmsQuestion): DiagnosticQuestion => ({
  id: q.id,
  subject: q.subject,
  topic: q.topic || 'General',
  question: q.question,
  options: q.options,
  correctAnswer: q.correctAnswer,
  explanation: q.explanation,
  ...(q.image ? { image: q.image, imageAlt: q.imageAlt } : {}),
  // A past question says where it's from, the way past-question books do: "(JAMB 2020)".
  ...(q.examType !== PRACTICE && q.year
    ? { source: `${q.school ? `${q.school} ` : ''}${EXAM_LABEL[q.examType] ?? q.examType} ${q.year}` }
    : {}),
});

export const EXAM_SUBJECTS = ['English', 'Mathematics', 'Physics', 'Chemistry'];

/* -------------------------------------------------- One paper per year */

/** A paper is one subject + exam + year. Each may only be added once. */
export const paperQuestions = (
  questions: CmsQuestion[],
  subject: string,
  examType: ExamType,
  year: number | null,
  school = '',
) =>
  year === null
    ? []
    : questions.filter(
        (q) =>
          q.subject === subject &&
          q.examType === examType &&
          q.year === year &&
          // Post-UTME papers are per school.
          (!needsSchool(examType) || (q.school ?? '') === school),
      );

export const paperSize = (...args: Parameters<typeof paperQuestions>) => paperQuestions(...args).length;

/** Exam types that already have a paper for this subject and year. */
export const takenExams = (questions: CmsQuestion[], subject: string, year: number | null, school = '') =>
  EXAM_TYPES.filter((t) => paperSize(questions, subject, t, year, school) > 0);

/** Comparable form of a question, so re-pasted copies are recognised. */
export const questionKey = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/* ---------------------------------------------------------------- Actions */

let idCounter = Date.now();
const nextId = () => (idCounter += 1);

export type QuestionDraft = Omit<CmsQuestion, 'id' | 'createdAt' | 'updatedAt'>;

export const cms = {
  addQuestions(drafts: QuestionDraft[], label: string) {
    const stamp = now();
    const added = drafts.map((d) => ({ ...d, id: nextId(), createdAt: stamp, updatedAt: stamp }));
    commit({ ...state, questions: [...added, ...state.questions] }, label);
    if (isLive && drafts.length) {
      // Shown at once; swapped for the saved rows (with their real ids) when the server answers.
      const temp = new Set(added.map((q) => q.id));
      remote(
        api<CmsQuestion[]>('/api/admin/questions', { method: 'POST', body: drafts, timeout: 60_000 }).then((rows) =>
          commit({ ...state, questions: [...rows, ...state.questions.filter((q) => !temp.has(q.id))] }),
        ),
      );
    }
    return added.length;
  },

  /** Checks the super admin password before a paper replacement starts. */
  async checkSuperPassword(password: string) {
    if (!password) throw new Error('Enter the super admin password to confirm.');
    if (isLive) await api('/api/admin/questions/replace/check', { method: 'POST', body: { password } });
  },

  /** Swaps a paper's questions for new ones (e.g. test questions for the real
      paper). The old ones are deleted for good, so the server needs the super
      admin's password, and the bank only changes once the server agrees.
      Rejects (wrong password, network) leave everything as it was. */
  async replacePaper(oldIds: number[], drafts: QuestionDraft[], label: string, password: string) {
    const old = new Set(oldIds);
    if (!isLive) {
      if (!password) throw new Error('Enter the super admin password to confirm.');
      const stamp = now();
      const added = drafts.map((d) => ({ ...d, id: nextId(), createdAt: stamp, updatedAt: stamp }));
      commit({ ...state, questions: [...added, ...state.questions.filter((q) => !old.has(q.id))] }, label);
      return added.length;
    }
    const rows = await api<CmsQuestion[]>('/api/admin/questions/replace', {
      method: 'POST',
      body: { password, ids: oldIds, questions: drafts },
      timeout: 60_000,
    });
    commit({ ...state, questions: [...rows, ...state.questions.filter((q) => !old.has(q.id))] }, label);
    return rows.length;
  },

  updateQuestion(id: number, patch: Partial<CmsQuestion>) {
    commit({
      ...state,
      questions: state.questions.map((q) => (q.id === id ? { ...q, ...patch, updatedAt: now() } : q)),
    });
    if (isLive) {
      remote(
        api<CmsQuestion>(`/api/admin/questions/${id}`, { method: 'PATCH', body: patch }).then((row) =>
          commit({ ...state, questions: state.questions.map((q) => (q.id === id ? row : q)) }),
        ),
      );
    }
  },

  setStatus(ids: number[], status: Status) {
    const set = new Set(ids);
    commit(
      {
        ...state,
        questions: state.questions.map((q) =>
          set.has(q.id) ? { ...q, status, needsReview: status === 'published' ? false : q.needsReview, updatedAt: now() } : q,
        ),
      },
      `${status === 'published' ? 'Published' : 'Unpublished'} ${ids.length} question${ids.length === 1 ? '' : 's'}.`,
    );
    if (isLive && ids.length) remote(inBatches(ids, (part) => api('/api/admin/questions/status', { method: 'POST', body: { ids: part, status } })));
  },

  deleteQuestions(ids: number[]) {
    const set = new Set(ids);
    commit(
      { ...state, questions: state.questions.filter((q) => !set.has(q.id)) },
      `Deleted ${ids.length} question${ids.length === 1 ? '' : 's'}.`,
    );
    if (isLive && ids.length) remote(inBatches(ids, (part) => api('/api/admin/questions', { method: 'DELETE', body: { ids: part } })));
  },

  saveNews(item: CmsNews) {
    const exists = state.news.some((n) => n.id === item.id);
    const news = exists ? state.news.map((n) => (n.id === item.id ? item : n)) : [item, ...state.news];
    news.sort((a, b) => b.date.localeCompare(a.date));
    commit({ ...state, news }, `${exists ? 'Updated' : 'Added'} news: “${item.title}”.`);
    if (isLive) remoteNews(api(`/api/admin/news/${encodeURIComponent(item.id)}`, { method: 'PUT', body: toServerNews(item) }));
  },

  deleteNews(id: string) {
    const item = state.news.find((n) => n.id === id);
    commit({ ...state, news: state.news.filter((n) => n.id !== id) }, `Deleted news: “${item?.title ?? id}”.`);
    if (isLive) remoteNews(api(`/api/admin/news/${encodeURIComponent(id)}`, { method: 'DELETE' }));
  },

  publishNews(ids: string[]) {
    const set = new Set(ids);
    commit(
      { ...state, news: state.news.map((n) => (set.has(n.id) ? { ...n, status: 'published' as Status } : n)) },
      `Published ${ids.length} news article${ids.length === 1 ? '' : 's'}.`,
    );
    if (isLive && ids.length) remoteNews(api('/api/admin/news/publish', { method: 'POST', body: { ids } }));
  },

  /** Record something done outside the content store (e.g. an email sent). */
  log(text: string) {
    commit({ ...state }, text);
  },

  saveCourse(course: CmsCourse) {
    const exists = state.courses.some((c) => c.id === course.id);
    const courses = exists ? state.courses.map((c) => (c.id === course.id ? course : c)) : [...state.courses, course];
    courses.sort((a, b) => a.name.localeCompare(b.name));
    commit({ ...state, courses }, `${exists ? 'Updated' : 'Added'} course: ${course.name}.`);
  },

  deleteCourse(id: string) {
    const course = state.courses.find((c) => c.id === id);
    commit({ ...state, courses: state.courses.filter((c) => c.id !== id) }, `Deleted course: ${course?.name ?? id}.`);
  },

  saveFacultySet(set: FacultySet) {
    const facultySets = state.facultySets.some((f) => f.faculty === set.faculty)
      ? state.facultySets.map((f) => (f.faculty === set.faculty ? set : f))
      : [...state.facultySets, set];
    commit({ ...state, facultySets }, `Updated ${set.faculty} faculty practice: ${set.subjects.join(', ')}.`);
  },

  exportJson: () => JSON.stringify(state, null, 2),

  importJson(raw: string) {
    const parsed = JSON.parse(raw) as CmsState;
    if (parsed.version !== 1 || !Array.isArray(parsed.questions) || !Array.isArray(parsed.news)) {
      throw new Error('This file is not an i-Tutor backup.');
    }
    if (!Array.isArray(parsed.courses)) parsed.courses = COURSE_SEED.map((c) => ({ ...c, subjects: [...c.subjects] }));
    if (!Array.isArray(parsed.facultySets)) parsed.facultySets = seedSets();
    commit(parsed, 'Restored content from a backup file.');
  },

  reset() {
    commit(seed(), 'Reset to the starter content.');
  },
};
