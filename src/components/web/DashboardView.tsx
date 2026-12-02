import React, { useEffect, useState } from 'react';
import { PushPrompt } from './PushPrompt';
import { useCredits } from '../../services/credits';
import { CreditCard } from './CreditRing';
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  ClipboardCheck,
  Flame,
  MessageSquareText,
  Play,
  Target,
  GraduationCap,
  Landmark,
} from 'lucide-react';
import type { DiagnosticQuestion, UserProfile } from '../../types';
import { usePaperIndex } from '../../lib/cms';
import { JAMB_SUBJECTS, findInstitution } from '../../data/nigerian-curriculum';
import { refreshProgress, useProgress } from '../../services/progress';
import type { ExamType } from '../../lib/cms';
import type { StudentExam } from '../../types';
import { SCHOOL_CERT_EXAMS, defaultExam, examsOf, subjectsFor } from '../../lib/student-exams';
import { examLabel, isJambLike } from '../../lib/exams';
import { ExamRoom } from './ExamRoom';
import { PageBanner } from './PageBanner';
import type { TutorPersona } from '../../data/tutors';


type Subject = DiagnosticQuestion['subject'];

interface Props {
  profile: UserProfile;
  /** Start a practice exam; with a topic, 20 questions on just that topic. */
  onLaunchCBT: (subject?: Subject, topic?: string) => void;
  onOpenSyllabus: () => void;
  onOpenTutor: () => void;
  onUpgrade: () => void;
  onEditGoal: () => void;
  /** Exam setup (onboarding), for students who haven't chosen their exam yet. */
  onFinishSetup: () => void;
  onOpenCourse: () => void;
  /** The student's school's Post-UTME page. */
  onOpenPostUtme: () => void;
  /** Start a practice exam for one exam body (WAEC, NECO…). */
  onStartPractice: (practice: { name: string; subjects: string[]; exam: string }) => void;
  onOpenPastQuestions: (exam: ExamType) => void;
  /** Premium: the student's personal tutor. */
  tutor?: TutorPersona;
}


const TASKS = [
  { text: 'Physics: 20 questions on motion', subject: 'Physics' as Subject, done: true },
  { text: 'English: 15 vocabulary questions', subject: 'English' as Subject, done: true },
  { text: 'Chemistry: 15 questions on organic isomers', subject: 'Chemistry' as Subject, done: false },
];

// Plain-language level, always shown next to the colour.
const level = (pct: number) =>
  pct >= 80 ? { label: 'Strong', tone: 'good' } : pct >= 65 ? { label: 'Good', tone: 'ok' } : { label: 'Needs work', tone: 'weak' };

/** No exam chosen yet, or JAMB chosen with no subjects (the server's nudges use the same rule). */
const setupIncomplete = (p: UserProfile) => !p.exams?.length || (p.exams.includes('UTME') && !p.selectedSubjects.length);

/** Opens over the dashboard every visit until the exam is set up. "Later" closes it for this visit. */
const SetupModal: React.FC<{ firstName: string; onGo: () => void; onLater: () => void }> = ({ firstName, onGo, onLater }) => {
  const goRef = React.useRef<HTMLButtonElement>(null);
  useEffect(() => {
    goRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onLater();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onLater]);
  return (
    <div className="setup-modal" role="presentation" onClick={onLater}>
      <div
        className="setup-modal__box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="setup-modal__icon" aria-hidden>
          <ClipboardCheck size={28} />
        </span>
        <h2 id="setup-modal-title">{firstName ? `${firstName}, continue setting up your exam` : 'Continue setting up your exam'}</h2>
        <p>Choose your exam and subjects so i-Tutor can build your practice plan. It takes about a minute.</p>
        <button ref={goRef} type="button" className="setup-modal__go" onClick={onGo}>
          Set up my exam
        </button>
        <button type="button" className="setup-modal__later" onClick={onLater}>
          Later
        </button>
      </div>
    </div>
  );
};

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export const DashboardView: React.FC<Props> = ({
  profile,
  onLaunchCBT,
  onOpenSyllabus,
  onOpenTutor,
  onUpgrade,
  onFinishSetup,
  onOpenCourse,
  onOpenPostUtme,
  onStartPractice,
  onOpenPastQuestions,
  onEditGoal,
  tutor,
}) => {
  // One "room" per exam the student chose; tabs switch between them.
  const exams = examsOf(profile);
  const [room, setRoom] = useState<StudentExam>(exams[0] ?? defaultExam());
  const current = exams.includes(room) ? room : (exams[0] ?? defaultExam());
  const papers = usePaperIndex();
  // The student's real subjects (English plus the three they chose) and how
  // their practice has gone, from results saved on this device.
  const mySubjects = [
    'English',
    ...profile.selectedSubjects.map((s) => (s === 'English Language' ? 'English' : s)).filter((s) => s !== 'English'),
  ].slice(0, 4);
  // Progress saved on the account (or this browser when signed out): scores,
  // weak topics, streak and the predicted JAMB score.
  const summary = useProgress();
  useEffect(() => {
    void refreshProgress();
  }, []);
  const subjectSummary = (s: string) => summary?.subjects.find((x) => x.subject === s);
  const streak = summary?.streak;
  const prediction = summary?.prediction;
  const subjectLabel = (s: string) => (s === 'English' ? 'Use of English' : (JAMB_SUBJECTS.find((j) => j.name === s)?.label ?? s));
  // The school picked at registration sets the student's Post-UTME.
  const school = findInstitution(profile.targetInstitution);
  const schoolPapers = school ? (papers ?? []).filter((p) => p.exam === 'Post-UTME' && p.school === school.shortName) : [];
  const schoolSubjects = [...new Set(schoolPapers.map((p) => p.subject))];
  const schoolCount = schoolPapers.reduce((n, p) => n + p.count, 0);
  const firstName = profile.fullName.split(' ')[0] || 'there';
  const [showSetupModal, setShowSetupModal] = useState(true);
  const closeSetupModal = React.useCallback(() => setShowSetupModal(false), []);
  // The predicted score once each subject has enough answers; until then the starting test's estimate.
  const predicted = prediction?.score ?? null;
  const projected = predicted ?? Math.round(160 + (profile.diagnosticScore / 100) * 200);
  const gap = profile.targetScore - projected;
  const doneCount = TASKS.filter((t) => t.done).length;
  const nextTask = TASKS.find((t) => !t.done);
  const isPremium = profile.plan === 'premium';
  const credits = useCredits();

  return (
    <div className="ui-page dash">
      {/* ------------------------------------------------------------ Hello */}
      <PageBanner
        image="/images/jamb-student-laptop.jpg"
        imageAlt="A young student concentrating on his laptop"
        focus="60% 12%"
        eyebrow={
          <>
            <Flame size={15} aria-hidden />{' '}
            {streak?.current
              ? `${streak.current}-day streak${streak.today ? '' : ' · practise today to keep it'}`
              : 'Start your streak today'}
          </>
        }
        title={
          <>
            {greeting()}, <span>{firstName}</span>
          </>
        }
        lead={`Your target is ${profile.targetScore}. One practice a day keeps you on track.`}
        aside={
          <button type="button" className="lp-btn lp-btn--primary" onClick={() => onLaunchCBT()}>
            Start a practice exam
          </button>
        }
      />

      {setupIncomplete(profile) && showSetupModal && (
        <SetupModal firstName={profile.fullName.split(' ')[0] ?? ''} onGo={onFinishSetup} onLater={closeSetupModal} />
      )}

      {setupIncomplete(profile) && (
        <div className="setup-due" role="region" aria-label="Finish setting up">
          <span className="setup-due__icon" aria-hidden>
            <ClipboardCheck size={22} />
          </span>
          <div className="setup-due__body">
            <strong>Continue setting up your account</strong>
            <p>Choose your exam and subjects so i-Tutor can build your practice plan. It takes about a minute.</p>
          </div>
          <button type="button" className="setup-due__go" onClick={onFinishSetup}>
            Set up my exam
          </button>
        </div>
      )}

      <PushPrompt
        closable
        title="Turn on study reminders"
        text="Get a short pop-up on this device when it’s time to practise, like a message. Free, and you can turn it off any time."
      />

      {exams.length > 1 && (
        <nav className="dash__rooms" role="tablist" aria-label="Your exams">
          {exams.map((e) => (
            <button
              key={e}
              type="button"
              role="tab"
              aria-selected={current === e}
              className={current === e ? 'is-on' : ''}
              onClick={() => setRoom(e)}
            >
              {examLabel(e)}
            </button>
          ))}
        </nav>
      )}

      {current === 'UTME' && (
        <>
      {/* --------------------------------------------------- Today (primary) */}
      <section className="dash__today">
        <div className="dash__today-top">
          <span className="dash__label">Today’s practice</span>
          <span className="dash__count">
            {doneCount} of {TASKS.length} done
          </span>
        </div>
        <div className="dash__bar" aria-hidden>
          <i style={{ width: `${(doneCount / TASKS.length) * 100}%` }} />
        </div>

        {nextTask ? (
          <>
            <h2 className="dash__next">{nextTask.text}</h2>
            <p className="dash__next-sub">About 15 minutes. Finish it to keep your streak.</p>
            <button
              type="button"
              className="ui-btn ui-btn--light ui-btn--lg"
              onClick={() => onLaunchCBT(nextTask.subject)}
            >
              <Play size={18} aria-hidden /> Start now
            </button>
          </>
        ) : (
          <h2 className="dash__next">All done for today. Well done!</h2>
        )}

        <ul className="dash__tasks">
          {TASKS.map((t) => (
            <li key={t.text} className={t.done ? 'is-done' : ''}>
              <span className="dash__tick" aria-hidden>
                {t.done && <Check size={13} />}
              </span>
              {t.text}
            </li>
          ))}
        </ul>
      </section>

      {/* ----------------------------------------------------- Quick actions */}
      <nav className="dash__actions" aria-label="Quick actions">
        <button type="button" onClick={() => onLaunchCBT()}>
          <span className="dash__action-icon dash__action-icon--exam" aria-hidden>
            JAMB
          </span>
          <strong>JAMB Exam</strong>
          <small>Timed, like the real CBT</small>
        </button>
        <button type="button" onClick={onOpenSyllabus}>
          <span className="dash__action-icon">
            <BookOpenCheck size={22} aria-hidden />
          </span>
          <strong>Past questions</strong>
          <small>Try and check answers</small>
        </button>
        <button type="button" onClick={onOpenTutor}>
          <span className="dash__action-icon">
            <MessageSquareText size={22} aria-hidden />
          </span>
          <strong>Ask the tutor</strong>
          <small>Get help with any question</small>
        </button>
        <button type="button" onClick={onOpenCourse}>
          <span className="dash__action-icon">
            <GraduationCap size={22} aria-hidden />
          </span>
          <strong>Practise for my course</strong>
          <small>{profile.targetCourse || 'Pick your course'}</small>
        </button>
      </nav>

      <div className="dash__cols">
        {/* ------------------------------------------------------- Score */}
        <section className="ui-card dash__score">
          <h3>
            <Target size={18} aria-hidden /> Your score
          </h3>
          <div className="dash__score-row">
            <div>
              <span className="dash__big">{projected}</span>
              <span className="dash__of">/ 400</span>
              <p>
                {predicted !== null && prediction
                  ? `At this rate (about ${prediction.low}–${prediction.high})`
                  : 'Estimate from your starting test'}
              </p>
            </div>
            <div className="dash__goal">
              <span className="dash__big dash__big--muted">{profile.targetScore}</span>
              <p>Your goal</p>
            </div>
          </div>
          <div className="dash__meter" aria-hidden>
            <i style={{ width: `${Math.min(100, (projected / 400) * 100)}%` }} />
            <b style={{ left: `${(profile.targetScore / 400) * 100}%` }} />
          </div>
          <p className={`dash__verdict ${gap > 0 ? 'is-behind' : 'is-ahead'}`}>
            {gap > 0
              ? `${gap} more marks to reach your goal for ${profile.targetCourse}.`
              : `You’re above your goal for ${profile.targetCourse}. Keep it up.`}
          </p>
          {prediction && predicted === null && (
            <p className="dash__hint">
              Answer at least 10 questions in {prediction.needMore.map(subjectLabel).join(', ')} to see your predicted JAMB score from your practice.
            </p>
          )}
        </section>

        {/* ---------------------------------------------------- Subjects */}
        <section className="ui-card dash__subjects">
          <h3>My subjects</h3>
          <ul>
            {mySubjects.map((s) => {
              const p = subjectSummary(s);
              const mastery = p?.accuracy ?? null;
              const l = mastery === null ? null : level(mastery);
              const weak = p?.weakTopic ? p.topics.find((t) => t.topic === p.weakTopic) : undefined;
              return (
                <li key={s}>
                  <div className="dash__subj-top">
                    <strong>{subjectLabel(s)}</strong>
                    {l && <span className={`ui-chip ui-chip--${l.tone}`}>{l.label}</span>}
                  </div>
                  <div className={`dash__subj-bar${l ? ` is-${l.tone}` : ''}`} aria-hidden>
                    <i style={{ width: `${mastery ?? 0}%` }} />
                  </div>
                  <div className="dash__subj-foot">
                    <span>{mastery === null ? 'Not started yet' : `${mastery}% · ${p?.answered ?? 0} questions answered`}</span>
                    <button type="button" onClick={() => onLaunchCBT(s)}>
                      Practise <ArrowRight size={14} aria-hidden />
                    </button>
                  </div>
                  {/* Weak-topic practice: the topic they miss most. */}
                  {weak && (
                    <button type="button" className="dash__weak" onClick={() => onLaunchCBT(s, weak.topic)}>
                      You got {weak.correct} of {weak.total} in <b>{weak.topic}</b>. Practise 20 on it <ArrowRight size={14} aria-hidden />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

        </>
      )}

      {current === 'Post-UTME' && (
        <>
      {/* ------------------------------------------------- Your Post-UTME */}
      <section className="dash__pu">
        <span className="dash__pu-icon">
          <Landmark size={24} aria-hidden />
        </span>
        <div className="dash__pu-text">
          <span className="dash__label">Your Post-UTME</span>
          <h2>{school ? `${school.name} (${school.shortName})` : 'Choose your school'}</h2>
          <p>
            {!school
              ? 'Each school sets its own Post-UTME. Pick yours to practise its past questions.'
              : schoolCount
                ? `${schoolCount} past question${schoolCount === 1 ? '' : 's'} ready · ${schoolSubjects.join(', ')}`
                : `${school.shortName} past questions are coming soon. Meanwhile, keep practising for JAMB.`}
          </p>
        </div>
        <button type="button" className="ui-btn ui-btn--primary dash__pu-btn" onClick={onOpenPostUtme}>
          {school && schoolCount ? `Practise ${school.shortName} Post-UTME` : school ? 'See Post-UTME' : 'Choose school'}
          <ArrowRight size={18} aria-hidden />
        </button>
      </section>

        </>
      )}

      {/* WAEC, NECO… and any exam added in Admin → Settings → Exams (JAMB has its own room above). */}
      {current !== 'UTME' && (SCHOOL_CERT_EXAMS.includes(current) || isJambLike(current)) && (
        <ExamRoom
          key={current}
          exam={current}
          cert={
            isJambLike(current)
              ? // Like JAMB: English plus their three subjects (none yet: it asks them to choose).
                (() => {
                  const subjects = subjectsFor(profile, current);
                  return subjects ? { className: '', subjects } : undefined;
                })()
              : profile.schoolCert
          }
          onStart={onStartPractice}
          onPastQuestions={onOpenPastQuestions}
          onEdit={onEditGoal}
        />
      )}

      {/* ------------------------------------------------- Personal tutor */}
      {isPremium && (
        <section className="dash__mytutor">
          {tutor ? (
            <span className={`tutor-avatar tutor-avatar--${tutor.id}`} aria-hidden>
              {tutor.name.charAt(0)}
            </span>
          ) : (
            <span className="tutor-avatar" aria-hidden>
              ?
            </span>
          )}
          <div>
            <strong>{tutor ? `${tutor.name}, your personal tutor` : 'Choose your personal tutor'}</strong>
            <p>
              {tutor
                ? `${tutor.style}. Stuck on a question? Tap “Solve with ${tutor.name}” under it.`
                : 'Pick the AI tutor who’ll help you solve every question.'}
            </p>
          </div>
          <button type="button" className="ui-btn ui-btn--primary" onClick={tutor ? onOpenTutor : onUpgrade}>
            {tutor ? `Ask ${tutor.name}` : 'Choose tutor'}
          </button>
        </section>
      )}

      {/* ------------------------------------------- AI credits and upgrade
          Last on the page: practice comes first. For free accounts this card
          is also the one upgrade prompt (the header has the Upgrade button). */}
      <CreditCard credits={credits} onUpgrade={onUpgrade} />
    </div>
  );
};
