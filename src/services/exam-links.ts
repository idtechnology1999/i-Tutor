import { api } from './api';
import type { DiagnosticQuestion } from '../types';

/* Exam links (backend routes/exam-links.ts and routes/admin/exam-links.ts):
   a JAMB-format exam behind a link, taken once with a Google account. The
   server keeps the clock and the answer key until the exam is handed in. */

export type ExamFormat = 'full' | 'short';

export interface ExamLinkInfo {
  title: string;
  group: string;
  format: ExamFormat;
  subjects: Array<{ subject: string; questions: number }>;
  total: number;
  /** Missing from a server without its update: use `minutes`. */
  seconds?: number;
  minutes: number;
  closed: boolean;
  closesAt: string | null;
  /** Null when nobody is signed in. */
  me: {
    name: string;
    /** Signed in with Google (needed to start). */
    google: boolean;
    /** On this link: each link can be taken once. */
    state: 'new' | 'running' | 'done';
  } | null;
}

export interface SubjectScore {
  subject: string;
  correct: number;
  total: number;
  score: number;
}

export interface Sitting {
  id: string;
  status: 'running' | 'done';
  secondsLeft: number;
  answers: Record<string, string>;
  /** Answers and explanations are empty until it's done. */
  questions: DiagnosticQuestion[];
  /** Once it's done: the WhatsApp group or channel to join, or ''. */
  whatsapp?: string;
  result?: { correct: number; total: number; score: number; timeUp: boolean; perSubject: SubjectScore[] };
}

export const getExamLink = (code: string) => api<ExamLinkInfo>(`/api/exam-links/${encodeURIComponent(code)}`);

/** Counts this device once as having opened the link. */
export function countOpen(code: string) {
  const key = `itutor-link-opened-${code}`;
  try {
    if (window.localStorage.getItem(key)) return;
    window.localStorage.setItem(key, '1');
  } catch {
    return; // storage blocked: not counted, rather than counted on every visit
  }
  void api(`/api/exam-links/${encodeURIComponent(code)}/open`, { method: 'POST', body: {} }).catch(() => undefined);
}

/** Starts the exam; or, when it was started before, carries on or shows the result. */
export const startExamLink = (code: string, school = '') =>
  api<Sitting>(`/api/exam-links/${encodeURIComponent(code)}/start`, { method: 'POST', body: { school }, timeout: 40_000 });

export const saveSitting = (id: string, answers: Record<string, string>) =>
  api<void>(`/api/exam-links/attempts/${id}/answers`, { method: 'PUT', body: { answers } });

export const submitSitting = (id: string, answers: Record<string, string>) =>
  api<Sitting>(`/api/exam-links/attempts/${id}/submit`, { method: 'POST', body: { answers }, timeout: 40_000 });

/* ------------------------------------------------------------------ Admin */

export interface AdminExamLink {
  id: string;
  code: string;
  title: string;
  group: string;
  subjects: string[];
  open: boolean;
  /** Switched off, or past its closing time. */
  closed: boolean;
  closesAt: string | null;
  createdBy: string;
  createdAt: string;
  format: ExamFormat;
  total: number;
  /** Missing from a server without its update: use `minutes`. */
  seconds?: number;
  minutes: number;
  /** Devices that opened it. */
  opens: number;
  finished: number;
  running: number;
  average: number | null;
  best: number | null;
}

export interface LinkStudent {
  id: string;
  name: string;
  email: string;
  photo: string;
  gender: 'female' | 'male' | '';
  /** What they typed before starting (optional). */
  school: string;
  /** The university and course on their profile, when set up. */
  target: string;
  course: string;
  setUp: boolean;
  newStudent: boolean;
  premium: boolean;
  status: 'running' | 'done';
  timeUp: boolean;
  minutes: number;
  answered: number;
  total: number;
  correct: number;
  score: number;
  perSubject: SubjectScore[];
  weak: Array<{ subject: string; topic: string; missed: number }>;
  /** After starting this exam. */
  aiUsed: number;
  practised: number;
  minutesOnSite: number;
  review: { rating: number; text: string } | null;
  lastActiveAt: string;
  otherLinks: Array<{ title: string; score: number | null }>;
  messages: Array<{ subject: string; text: string; status: 'sending' | 'sent' | 'failed'; sentBy: string; at: string }>;
  startedAt: string;
  submittedAt: string | null;
}

export interface LinkReport {
  opens: number;
  started: number;
  finished: number;
  setUp: number;
  reviewed: number;
  usedAi: number;
  average: number | null;
  best: number | null;
  subjects: Array<{ subject: string; average: number }>;
  schools: Array<{ school: string; students: number; average: number | null }>;
  students: LinkStudent[];
}

/** "2 hours", "43 min 20 sec" */
export const lengthText = ({ seconds, minutes }: { seconds?: number; minutes: number }) => {
  const all = seconds ?? minutes * 60;
  if (all % 3600 === 0) return `${all / 3600} hour${all === 3600 ? '' : 's'}`;
  const rest = all % 60;
  return rest ? `${Math.floor(all / 60)} min ${rest} sec` : `${all / 60} minutes`;
};

export const linkAddress = (code: string) => `${window.location.origin}/take/${code}`;

export const listExamLinks = () => api<AdminExamLink[]>('/api/admin/exam-links');

export const createExamLink = (link: { title: string; group: string; subjects: string[]; format: ExamFormat; closesAt: string | null }) =>
  api<{ id: string; code: string; format?: ExamFormat }>('/api/admin/exam-links', { method: 'POST', body: link });

export const updateExamLink = (id: string, patch: { title?: string; open?: boolean; closesAt?: string | null }) =>
  api<void>(`/api/admin/exam-links/${id}`, { method: 'PATCH', body: patch });

export const deleteExamLink = (id: string) => api<void>(`/api/admin/exam-links/${id}`, { method: 'DELETE' });

export const examLinkReport = (id: string) => api<LinkReport>(`/api/admin/exam-links/${id}/report`, { timeout: 40_000 });

export type Tone = 'encourage' | 'congratulate' | 'advise';

/** The AI drafts an email about the result ({name} and {score} are filled in when it's sent). */
export const draftMessage = (id: string, body: { attemptIds: string[]; note: string; tone: Tone }) =>
  api<{ subject: string; text: string }>(`/api/admin/exam-links/${id}/draft`, { method: 'POST', body, timeout: 60_000 });

export const sendMessage = (id: string, body: { attemptIds: string[]; subject: string; text: string }) =>
  api<{ sent: number; failed: number; queued: number; skipped: number }>(`/api/admin/exam-links/${id}/message`, { method: 'POST', body, timeout: 60_000 });
