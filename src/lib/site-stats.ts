import { useEffect, useState } from 'react';
import { api, isLive } from '../services/api';
import { EXAM_LABEL, PRACTICE, useCms, useQuestionsReady } from './cms';
import type { CmsQuestion } from './cms';

/* Real numbers for the website, counted from the published question bank
   (already loaded for past questions and exams). CMS text can use them:

     {questions}  published past questions (not the AI practice bank)  1,234
     {jambYears}  oldest–newest JAMB year                              2005–2025
     {years}      how many years of papers                             12
     {subjects}   subjects with questions                              9
     {exams}      exams with questions                                 4
     {examNames}  those exams                                          JAMB, WAEC, NECO
     {schools}    Post-UTME schools with questions                     6
     {students}   students who have signed up (verified accounts)     3,210
*/

export type SiteStats = Record<'questions' | 'jambYears' | 'years' | 'subjects' | 'exams' | 'examNames' | 'schools' | 'students', string>;

const number = (n: number) => n.toLocaleString('en-NG');

export function siteStats(bank: CmsQuestion[], students: number | null = null): SiteStats {
  const past = bank.filter((q) => q.status === 'published' && q.examType !== PRACTICE);
  const jamb = [...new Set(past.filter((q) => q.examType === 'UTME').map((q) => q.year).filter((y): y is number => !!y))].sort((a, b) => a - b);
  const exams = [...new Set(past.map((q) => q.examType))];
  return {
    questions: number(past.length),
    jambYears: !jamb.length ? '—' : jamb.length === 1 ? String(jamb[0]) : `${jamb[0]}–${jamb[jamb.length - 1]}`,
    years: number(new Set(past.map((q) => q.year).filter(Boolean)).size),
    subjects: number(new Set(past.map((q) => q.subject)).size),
    exams: number(exams.length),
    examNames: exams.map((e) => EXAM_LABEL[e] ?? e).join(', ') || '—',
    schools: number(new Set(past.filter((q) => q.school).map((q) => q.school)).size),
    students: students === null ? '—' : number(students),
  };
}

/* The numbers come from /api/stats: a few hundred bytes counted by the server,
   instead of waiting for the whole question bank (about 2 MB, which on a slow
   phone could take long enough to fail and show 0). The last numbers are kept
   on this device, so a repeat visit shows them at once. An older server that
   only counts students: the numbers come from the bank, once it's loaded. */

interface ServerNumbers {
  questions?: number;
  jambYears?: [number, number] | null;
  years?: number;
  subjects?: number;
  exams?: number;
  examNames?: string[];
  schools?: number;
  students: number;
}

const SAVED = 'itutor-site-stats';

const fromServer = (n: ServerNumbers): SiteStats | null =>
  typeof n.questions === 'number' && n.questions > 0
    ? {
        questions: number(n.questions),
        jambYears: !n.jambYears ? '—' : n.jambYears[0] === n.jambYears[1] ? String(n.jambYears[0]) : `${n.jambYears[0]}–${n.jambYears[1]}`,
        years: number(n.years ?? 0),
        subjects: number(n.subjects ?? 0),
        exams: number(n.exams ?? 0),
        examNames: n.examNames?.join(', ') || '—',
        schools: number(n.schools ?? 0),
        students: number(n.students),
      }
    : null;

const savedStats = (): SiteStats | null => {
  try {
    return JSON.parse(window.localStorage.getItem(SAVED) ?? 'null') as SiteStats | null;
  } catch {
    return null;
  }
};

/* Fetched once per visit and shared. */
let numbersOnce: Promise<ServerNumbers | null> | null = null;
const loadNumbers = () =>
  (numbersOnce ??= isLive
    ? api<ServerNumbers>('/api/stats', { timeout: 15_000 }).catch(() => null)
    : Promise.resolve(null));

/** The live numbers, or null while they're still on their way (shown as "—", never 0). */
export function useSiteStats(): SiteStats | null {
  const { questions } = useCms();
  const ready = useQuestionsReady();
  const [server, setServer] = useState<ServerNumbers | null>(null);
  const [saved] = useState(savedStats);
  useEffect(() => {
    let on = true;
    void loadNumbers().then((n) => {
      if (on) setServer(n);
    });
    return () => {
      on = false;
    };
  }, []);

  const counted = server ? fromServer(server) : null;
  useEffect(() => {
    if (!counted) return;
    try {
      window.localStorage.setItem(SAVED, JSON.stringify(counted));
    } catch {
      /* not kept: the next visit waits for the numbers again */
    }
  }, [counted]);
  if (counted) return counted;
  // An empty bank means it didn't load (the live site always has questions): not "0".
  const fromBank = ready && questions.length ? siteStats(questions, server?.students ?? null) : null;
  return fromBank ?? saved;
}

const TOKEN = /\{(questions|jambYears|years|subjects|exams|examNames|schools|students)\}/g;

/** Text with its {tokens} replaced (a dash while the bank loads). */
export const fillStats = (text: string, stats: SiteStats | null) => text.replace(TOKEN, (_, key: keyof SiteStats) => (stats ? stats[key] : '—'));
