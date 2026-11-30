import { api } from './api';
import type { DiagnosticQuestion } from '../types';

/* Exam links (backend routes/exam-links.ts and routes/admin/exam-links.ts):
   a JAMB-format exam behind a link, taken once with a Google account. The
   server keeps the clock and the answer key until the exam is handed in. */

export interface ExamLinkInfo {
  title: string;
  group: string;
  subjects: Array<{ subject: string; questions: number }>;
  total: number;
  minutes: number;
  closed: boolean;
  closesAt: string | null;
  /** Null when nobody is signed in. */
  me: {
    name: string;
    /** Signed in with Google (needed to start). */
    google: boolean;
    /** 'used': this account took its one exam on another link. */
    state: 'new' | 'running' | 'done' | 'used';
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
  result?: { correct: number; total: number; score: number; timeUp: boolean; perSubject: SubjectScore[] };
}

export const getExamLink = (code: string) => api<ExamLinkInfo>(`/api/exam-links/${encodeURIComponent(code)}`);

/** Starts the exam; or, when it was started before, carries on or shows the result. */
export const startExamLink = (code: string) => api<Sitting>(`/api/exam-links/${encodeURIComponent(code)}/start`, { method: 'POST', body: {}, timeout: 40_000 });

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
  once: 'ever' | 'link';
  closesAt: string | null;
  createdBy: string;
  createdAt: string;
  finished: number;
  running: number;
  average: number | null;
  best: number | null;
}

export interface ExamLinkResult {
  id: string;
  name: string;
  email: string;
  photo: string;
  gender: 'female' | 'male' | '';
  setUp: boolean;
  newStudent: boolean;
  status: 'running' | 'done';
  timeUp: boolean;
  answered: number;
  total: number;
  correct: number;
  score: number;
  perSubject: SubjectScore[];
  startedAt: string;
  submittedAt: string | null;
}

export const linkAddress = (code: string) => `${window.location.origin}/take/${code}`;

export const listExamLinks = () => api<AdminExamLink[]>('/api/admin/exam-links');

export const createExamLink = (link: { title: string; group: string; subjects: string[]; once: 'ever' | 'link'; closesAt: string | null }) =>
  api<{ id: string; code: string }>('/api/admin/exam-links', { method: 'POST', body: link });

export const updateExamLink = (id: string, patch: { title?: string; open?: boolean; closesAt?: string | null }) =>
  api<void>(`/api/admin/exam-links/${id}`, { method: 'PATCH', body: patch });

export const deleteExamLink = (id: string) => api<void>(`/api/admin/exam-links/${id}`, { method: 'DELETE' });

export const examLinkResults = (id: string) => api<ExamLinkResult[]>(`/api/admin/exam-links/${id}/results`);
