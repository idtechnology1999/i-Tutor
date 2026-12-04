import React, { useEffect, useState } from 'react';
import { PushPrompt } from './PushPrompt';
import { useCredits } from '../../services/credits';
import { CreditCard } from './CreditRing';
import { ArrowRight, ClipboardCheck, Landmark } from 'lucide-react';
import type { DiagnosticQuestion, UserProfile } from '../../types';
import { usePaperIndex } from '../../lib/cms';
import { JAMB_SUBJECTS, findInstitution } from '../../data/nigerian-curriculum';
import { refreshProgress, useProgress } from '../../services/progress';
import type { ExamType } from '../../lib/cms';
import type { StudentExam } from '../../types';
import { SCHOOL_CERT_EXAMS, defaultExam, examsOf, subjectsFor } from '../../lib/student-exams';
import { examLabel, isJambLike } from '../../lib/exams';
import { ExamRoom } from './ExamRoom';
import { RdIcon } from '../rd/RdIcon';
import { PracticeModal, RdOverview } from '../rd/RdDashboard';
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
  const prediction = summary?.prediction;
  const subjectLabel = (s: string) => (s === 'English' ? 'Use of English' : (JAMB_SUBJECTS.find((j) => j.name === s)?.label ?? s));
  // The school picked at registration sets the student's Post-UTME.
  const school = findInstitution(profile.targetInstitution);
  const schoolPapers = school ? (papers ?? []).filter((p) => p.exam === 'Post-UTME' && p.school === school.shortName) : [];
  const schoolSubjects = [...new Set(schoolPapers.map((p) => p.subject))];
  const schoolCount = schoolPapers.reduce((n, p) => n + p.count, 0);
  const firstName = profile.fullName.split(' ')[0] || 'there';
  const [showSetupModal, setShowSetupModal] = useState(true);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const closeSetupModal = React.useCallback(() => setShowSetupModal(false), []);
  // The predicted score once each subject has enough answers; until then the starting test's estimate.
  const predicted = prediction?.score ?? null;
  const isPremium = profile.plan === 'premium';
  const credits = useCredits();

  return (
    <div className="ui-page dash rd-dash">
      {/* ------------------------------------------------- Redesign: heading */}
      <div className="rd">
        <section className="student-page-heading">
          <div>
            <h1>Welcome back{firstName !== 'there' ? `, ${firstName}` : ''}.</h1>
            <p>Your {examLabel(current)} preparation, in one place.</p>
          </div>
          <button type="button" className="primary-button" onClick={() => setPracticeOpen(true)}>
            Start practice <RdIcon name="arrow" size={18} />
          </button>
        </section>
      </div>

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
        <RdOverview
          profile={profile}
          summary={summary}
          projected={predicted}
          mySubjects={mySubjects}
          subjectLabel={subjectLabel}
          onLaunchCBT={onLaunchCBT}
          onOpenSyllabus={onOpenSyllabus}
          onOpenTutor={onOpenTutor}
          onOpenCourse={onOpenCourse}
          onEditGoal={onEditGoal}
        />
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

      {/* Reminders: offered after the practice content, not above it. */}
      <PushPrompt
        closable
        title="Turn on study reminders"
        text="Get a short pop-up on this device when it’s time to practise, like a message. Free, and you can turn it off any time."
      />

      {/* ------------------------------------------- AI credits and upgrade
          Last on the page: practice comes first. For free accounts this card
          is also the one upgrade prompt (the header has the Upgrade button). */}
      <CreditCard credits={credits} onUpgrade={onUpgrade} />

      <div className="rd">
        <footer className="student-footer">
          <span>Progress updates automatically as you practise.</span>
          <a href="/#faq">Need help?</a>
        </footer>
        {practiceOpen && (
          <PracticeModal
            subjects={mySubjects}
            subjectLabel={subjectLabel}
            onClose={() => setPracticeOpen(false)}
            onStart={(subject) => {
              setPracticeOpen(false);
              onLaunchCBT(subject || undefined);
            }}
          />
        )}
      </div>
    </div>
  );
};
