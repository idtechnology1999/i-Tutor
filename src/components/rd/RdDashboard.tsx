import React, { useEffect, useState } from 'react';
import type { UserProfile } from '../../types';
import type { ProgressSummary } from '../../services/progress';
import { RdIcon } from './RdIcon';

/* The redesigned JAMB dashboard (prototype: the student dashboard). Every
   number comes from the student's own profile and saved practice; where there
   is nothing yet, it says so instead of showing a made-up figure. */

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAY = 86_400_000;

/** The exam month from the profile ("April", "April 2026"): its 1st, the next one to come. */
function examStart(examMonth: string, now = new Date()): Date | null {
  const text = examMonth.toLowerCase();
  const month = MONTHS.findIndex((m) => text.includes(m));
  if (month < 0) return null;
  const year = Number(text.match(/\b(20\d\d)\b/)?.[1]);
  if (year) return new Date(year, month, 1);
  const thisYear = new Date(now.getFullYear(), month, 1);
  // This month or later this year; otherwise next year's.
  return month >= now.getMonth() ? thisYear : new Date(now.getFullYear() + 1, month, 1);
}

const subjectCode = (s: string) => (s === 'Mathematics' ? 'x²' : s.slice(0, 2));

const ago = (iso: string) => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / DAY);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

/** This week, Monday first, as yyyy-mm-dd in Nigerian time (the streak's days are too). */
const lagosDay = (d: Date) => new Date(d.getTime() + 3600_000).toISOString().slice(0, 10);
const thisWeek = (now = new Date()) => {
  const today = new Date(now.getTime() + 3600_000);
  const monday = new Date(today.getTime() - ((today.getUTCDay() + 6) % 7) * DAY);
  return Array.from({ length: 7 }, (_, i) => new Date(monday.getTime() + i * DAY).toISOString().slice(0, 10));
};

interface OverviewProps {
  profile: UserProfile;
  summary: ProgressSummary | null;
  /** The predicted JAMB score from their practice, once there's enough of it. */
  projected: number | null;
  mySubjects: string[];
  subjectLabel: (s: string) => string;
  onLaunchCBT: (subject?: string, topic?: string) => void;
  onOpenSyllabus: () => void;
  onOpenTutor: () => void;
  onOpenCourse: () => void;
  onEditGoal: () => void;
}

export const RdOverview: React.FC<OverviewProps> = ({
  profile,
  summary,
  projected,
  mySubjects,
  subjectLabel,
  onLaunchCBT,
  onOpenSyllabus,
  onOpenTutor,
  onOpenCourse,
  onEditGoal,
}) => {
  const target = profile.targetScore || 0;
  const prediction = summary?.prediction ?? null;
  const start = examStart(profile.examMonth);
  const daysLeft = start ? Math.ceil((start.getTime() - Date.now()) / DAY) : null;
  const toTarget = projected !== null && target ? Math.min(100, Math.round((projected / target) * 100)) : null;

  const streak = summary?.streak;
  const week = thisWeek();
  const today = lagosDay(new Date());
  const practisedDays = new Set(streak?.days ?? []);
  const weekCount = week.filter((d) => practisedDays.has(d)).length;

  const subjectOf = (s: string) => summary?.subjects.find((x) => x.subject === s);
  // The subject practised most recently: where they stopped.
  const last = [...(summary?.subjects ?? [])].filter((s) => s.answered > 0).sort((a, b) => b.at.localeCompare(a.at))[0];
  const weakOnes = (summary?.subjects ?? []).filter((s) => s.weakTopic);
  const weakest = [...weakOnes].sort((a, b) => (a.accuracy ?? 100) - (b.accuracy ?? 100))[0];
  const recent = summary?.recent ?? [];

  return (
    <div className="rd">
      <section className="student-overview-grid">
        <article className="exam-countdown-card">
          <div className="countdown-copy">
            <span className="dashboard-card-label">
              <span className="live-dot" /> JAMB {start ? start.getFullYear() : 'UTME'}
            </span>
            <h2>
              {daysLeft === null
                ? 'When is your exam?'
                : daysLeft > 1
                  ? `About ${daysLeft} days until your exam`
                  : 'Your exam month is here'}
            </h2>
            <p>
              {daysLeft === null
                ? 'Add your exam month and target score to see your countdown.'
                : projected !== null && target && projected < target
                  ? `You’re about ${target - projected} marks from your target of ${target}.${weakest ? ` ${subjectLabel(weakest.subject)} is where you’ll gain most.` : ''}`
                  : projected !== null && target
                    ? `Your practice puts you at or above your target of ${target}. Keep it there.`
                    : 'Answer 10 questions in each subject and we’ll predict your score.'}
            </p>
            <div className="countdown-stats">
              <div>
                <small>Target score</small>
                <strong>{target || '—'}</strong>
                <span>/ 400</span>
              </div>
              <div>
                <small>Predicted score</small>
                <strong>{projected ?? '—'}</strong>
                <span>{projected !== null && prediction ? `About ${prediction.low}–${prediction.high}` : 'After 10 answers per subject'}</span>
              </div>
            </div>
            {daysLeft === null || !target ? (
              <button type="button" onClick={onEditGoal}>
                Set my exam goal <RdIcon name="arrow" size={17} />
              </button>
            ) : (
              <button type="button" onClick={() => onLaunchCBT()}>
                Continue practising <RdIcon name="arrow" size={17} />
              </button>
            )}
          </div>
          <div
            className="student-score-ring"
            style={{ background: `conic-gradient(#efa354 0 ${toTarget ?? 0}%, rgba(255, 255, 255, 0.12) ${toTarget ?? 0}% 100%)` }}
          >
            <div>
              <strong>{toTarget === null ? '—' : `${toTarget}%`}</strong>
              <small>Target progress</small>
            </div>
          </div>
        </article>

        <article className="daily-goal-card">
          <div className="daily-goal-head">
            <span>
              <RdIcon name="chart" size={19} />
            </span>
            <div>
              <small>This week</small>
              <strong>
                Practised {weekCount} of 7 days
              </strong>
            </div>
          </div>
          <div className="goal-progress">
            <span style={{ width: `${Math.round((weekCount / 7) * 100)}%` }} />
          </div>
          <p>{streak?.today ? 'You’ve practised today. Come back tomorrow to keep it going.' : 'Practise today to keep your streak going.'}</p>
          <div className="streak-row">
            {week.map((day, i) => (
              <span className={practisedDays.has(day) ? 'done' : day === today ? 'today' : ''} key={day} title={day}>
                {'MTWTFSS'[i]}
              </span>
            ))}
          </div>
          <strong className="streak-copy">
            {streak?.current ? `${streak.current}-day practice streak` : 'Start your streak today'}
            {streak?.best && streak.best > (streak.current ?? 0) ? ` · best ${streak.best}` : ''}
          </strong>
        </article>
      </section>

      <section className="student-main-grid">
        <div>
          <div className="dashboard-section-heading">
            <div>
              <h2>{last ? 'Pick up where you stopped' : 'Start here'}</h2>
            </div>
            <button type="button" className="rd-link-button" onClick={onOpenSyllabus}>
              Past questions
            </button>
          </div>
          {(() => {
            const subject = last?.subject ?? mySubjects[0] ?? 'English';
            const accuracy = last?.accuracy ?? null;
            return (
              <article className="continue-practice-card">
                <span className="continue-subject-icon">{subjectCode(subject)}</span>
                <div className="continue-copy">
                  <span>
                    {subjectLabel(subject)}
                    {last?.weakTopic ? ` · ${last.weakTopic}` : ''}
                  </span>
                  <h3>{last ? (last.weakTopic ? `Work on ${last.weakTopic}` : `Keep practising ${subjectLabel(subject)}`) : `Your first ${subjectLabel(subject)} practice`}</h3>
                  <div className="continue-progress">
                    <span style={{ width: `${accuracy ?? 0}%` }} />
                  </div>
                  <small>
                    {last ? `${accuracy ?? 0}% correct · ${last.answered} questions answered · ${ago(last.at)}` : 'Timed, like the real CBT, with answers explained.'}
                  </small>
                </div>
                <button type="button" onClick={() => onLaunchCBT(subject, last?.weakTopic || undefined)}>
                  {last ? 'Resume' : 'Start'} <RdIcon name="arrow" size={16} />
                </button>
              </article>
            );
          })()}

          <div className="dashboard-section-heading subject-progress-heading">
            <div>
              <h2>Your subjects</h2>
            </div>
          </div>
          <div className="performance-grid">
            {mySubjects.map((subject, index) => {
              const p = subjectOf(subject);
              const accuracy = p?.accuracy ?? null;
              return (
                <article key={subject}>
                  <div>
                    <span className={`performance-icon tone-${index % 4}`}>{subjectCode(subject)}</span>
                    <span className={`score-direction${accuracy !== null && accuracy < 50 ? ' is-weak' : ''}`}>
                      {accuracy === null ? 'Not started' : accuracy >= 80 ? 'Strong' : accuracy >= 50 ? 'Good' : 'Needs work'}
                    </span>
                  </div>
                  <h3>{subjectLabel(subject)}</h3>
                  <div className="performance-bar">
                    <span style={{ width: `${accuracy ?? 0}%` }} />
                  </div>
                  <p>
                    {accuracy === null ? (
                      <button type="button" className="rd-link-button" onClick={() => onLaunchCBT(subject)}>
                        Start practising
                      </button>
                    ) : (
                      <>
                        <strong>{accuracy}%</strong> correct · {p?.answered ?? 0} answered
                      </>
                    )}
                  </p>
                </article>
              );
            })}
          </div>
        </div>

        <aside className="student-side-column">
          <div className="dashboard-section-heading">
            <div>
              <h2>What to do next</h2>
            </div>
          </div>
          <div className="recommendation-list">
            <button type="button" onClick={() => onLaunchCBT()}>
              <span className="recommendation-icon orange">
                <RdIcon name="clock" size={18} />
              </span>
              <div>
                <strong>Take a timed practice exam</strong>
                <small>Like the real JAMB CBT</small>
              </div>
              <RdIcon name="chevron" size={16} />
            </button>
            {weakest ? (
              <button type="button" onClick={() => onLaunchCBT(weakest.subject, weakest.weakTopic)}>
                <span className="recommendation-icon teal">
                  <RdIcon name="chart" size={18} />
                </span>
                <div>
                  <strong>Review weak topics</strong>
                  <small>
                    {weakOnes.length} topic{weakOnes.length === 1 ? '' : 's'} need{weakOnes.length === 1 ? 's' : ''} your attention · {weakest.weakTopic}
                  </small>
                </div>
                <RdIcon name="chevron" size={16} />
              </button>
            ) : (
              <button type="button" onClick={onOpenSyllabus}>
                <span className="recommendation-icon teal">
                  <RdIcon name="book" size={18} />
                </span>
                <div>
                  <strong>Browse past questions</strong>
                  <small>Try them and check the answers</small>
                </div>
                <RdIcon name="chevron" size={16} />
              </button>
            )}
            <button type="button" onClick={onOpenTutor}>
              <span className="recommendation-icon purple">
                <RdIcon name="sparkle" size={18} />
              </span>
              <div>
                <strong>Ask i-Tutor AI</strong>
                <small>Get help with a difficult question</small>
              </div>
              <RdIcon name="chevron" size={16} />
            </button>
            <button type="button" onClick={onOpenCourse}>
              <span className="recommendation-icon orange">
                <RdIcon name="target" size={18} />
              </span>
              <div>
                <strong>Practise for my course</strong>
                <small>{profile.targetCourse || 'Pick your course'}</small>
              </div>
              <RdIcon name="chevron" size={16} />
            </button>
          </div>

          <div className="recent-score-card">
            <div className="dashboard-section-heading">
              <div>
                <h2>Recent results</h2>
              </div>
            </div>
            {recent.length ? (
              recent.slice(0, 3).map((r) => (
                <div className="recent-result" key={`${r.at}-${r.title}`}>
                  <span className="result-score">{r.total ? Math.round((r.correct / r.total) * 100) : 0}%</span>
                  <div>
                    <strong>{r.title}</strong>
                    <small>
                      {r.correct} of {r.total} correct · {ago(r.at)}
                    </small>
                  </div>
                </div>
              ))
            ) : (
              <p>Your results will show here after your first practice.</p>
            )}
          </div>
        </aside>
      </section>
    </div>
  );
};

/** "Start a practice session": pick a subject (or all of them); the timed exam starts at once. */
export const PracticeModal: React.FC<{
  subjects: string[];
  subjectLabel: (s: string) => string;
  onClose: () => void;
  onStart: (subject: string) => void;
}> = ({ subjects, subjectLabel, onClose, onStart }) => {
  const [subject, setSubject] = useState('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        aria-modal="true"
        aria-labelledby="rd-practice-title"
        className="practice-modal"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
      >
        <button type="button" aria-label="Close practice setup" className="modal-close" onClick={onClose}>
          <RdIcon name="close" size={19} />
        </button>
        <h2 id="rd-practice-title">Start a practice session</h2>
        <p>Choose one subject or all of yours. The exam starts straight away, timed like the real CBT.</p>
        <label>
          <span>Subject</span>
          <select value={subject} onChange={(event) => setSubject(event.target.value)}>
            <option value="">All my subjects</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {subjectLabel(s)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="primary-button practice-submit" onClick={() => onStart(subject)}>
          Start the exam <RdIcon name="arrow" size={18} />
        </button>
      </section>
    </div>
  );
};
