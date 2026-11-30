import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Clock3, Copy, ListChecks, ShieldCheck, Sparkles } from 'lucide-react';
import type { UserProfile } from '../../types';
import { tutorById } from '../../data/tutors';
import { googleEnabled, googleSignIn } from '../../services/auth';
import { countOpen, getExamLink, lengthText, startExamLink } from '../../services/exam-links';
import type { ExamLinkInfo, Sitting } from '../../services/exam-links';
import { useCredits } from '../../services/credits';
import { GoogleSignInButton } from '../screens/web/shared';
import { BrandMark } from './BrandMark';
import { ExamReview } from './ExamReview';
import { LinkExamRoom } from './LinkExamRoom';
import { JoinWhatsApp } from './JoinWhatsApp';
import { ShareScore } from './ShareScore';

/* /take/<code>: an exam link an admin shared. Sign in with Google, sit the
   exam once, then the score, the corrections with the AI, a review of
   i-Tutor, and an invitation to set up the account. */

interface Props {
  code: string;
  profile: UserProfile;
  /** Signed in here: load the account into the app. */
  onSignedIn: () => void;
  onSignOut: () => Promise<void>;
  onSetUp: () => void;
  onDashboard: () => void;
  onHome: () => void;
  onUpgrade: () => void;
}

/** Google refuses to sign in inside the browsers built into these apps. */
const inAppBrowser = () => /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview|Snapchat|Line\/|; wv\)/i.test(navigator.userAgent);

const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="take">
    <div className="take__brand">
      <BrandMark />
    </div>
    <section className="take__card">{children}</section>
    <p className="take__foot">Not affiliated with JAMB</p>
  </div>
);

export const TakeExamView: React.FC<Props> = ({ code, profile, onSignedIn, onSignOut, onSetUp, onDashboard, onHome, onUpgrade }) => {
  const [info, setInfo] = useState<ExamLinkInfo | null>(null);
  const [sitting, setSitting] = useState<Sitting | null>(null);
  const [error, setError] = useState('');
  /** Came back to a link they've already taken: the score, then the invitation. */
  const [returning, setReturning] = useState(false);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [school, setSchool] = useState('');
  const [copied, setCopied] = useState(false);
  const [blocked] = useState(inAppBrowser);
  const credits = useCredits();

  const load = useCallback(async () => {
    setError('');
    try {
      const next = await getExamLink(code);
      // Already under way, or finished: straight back into it.
      if (next.me?.google && next.me.state !== 'new') {
        setReturning(next.me.state === 'done');
        setSitting(await startExamLink(code));
      }
      setInfo(next);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [code]);

  useEffect(() => {
    void load();
  }, [load]);

  // Counted only when the link is real.
  const real = Boolean(info);
  useEffect(() => {
    if (real) countOpen(code);
  }, [real, code]);

  useEffect(() => {
    if (info) document.title = `${info.title} — i-Tutor`;
  }, [info]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [sitting?.status]);

  const onGoogle = (credential: string) => {
    setBusy(true);
    setProblem('');
    googleSignIn(credential)
      .then(() => {
        onSignedIn();
        return load();
      })
      .catch((e: Error) => setProblem(e.message))
      .finally(() => setBusy(false));
  };

  const start = () => {
    setBusy(true);
    setProblem('');
    startExamLink(code, school.trim())
      .then(setSitting)
      .catch((e: Error) => setProblem(e.message))
      .finally(() => setBusy(false));
  };

  const switchAccount = () => {
    setBusy(true);
    setProblem('');
    onSignOut()
      .then(load)
      .finally(() => setBusy(false));
  };

  const copy = () => {
    navigator.clipboard
      ?.writeText(window.location.href)
      .then(() => setCopied(true))
      .catch(() => undefined);
  };

  if (error) {
    return (
      <Shell>
        <h1>We couldn’t open this exam</h1>
        <p className="take__lead">{error}</p>
        <div className="take__actions">
          <button type="button" className="ui-btn ui-btn--primary ui-btn--lg ui-btn--block" onClick={() => void load()}>
            Try again
          </button>
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--block" onClick={onHome}>
            Visit i-Tutor
          </button>
        </div>
      </Shell>
    );
  }

  if (!info) return <div className="page-loading" aria-busy="true" />;

  const name = info.me?.name || profile.fullName;

  if (sitting?.status === 'running') {
    return <LinkExamRoom key={sitting.id} title={info.title} name={name} sitting={sitting} onDone={setSitting} onLeave={onHome} />;
  }

  /* ---------------------------------------------------------------- Result */
  if (sitting) {
    const setUp = profile.selectedSubjects.length > 0;
    return (
      <ExamReview
        title={info.title}
        questions={sitting.questions}
        subjects={info.subjects.map((s) => s.subject)}
        answers={sitting.answers}
        firstName={name.split(' ')[0] || 'there'}
        timeUp={sitting.result?.timeUp ?? false}
        estimate={sitting.result?.score}
        tutor={profile.plan === 'premium' ? tutorById(profile.tutorId) : undefined}
        onExit={setUp ? onDashboard : onHome}
        backLabel={setUp ? 'Go to my dashboard' : 'Visit i-Tutor'}
        onUpgrade={onUpgrade}
        askRating
        asideFirst={returning}
        share={
          <>
            {/* A closed link can't be taken, so there's nothing to challenge friends with. */}
            {sitting.result && !info.closed && <ShareScore title={info.title} score={sitting.result.score} url={`${window.location.origin}/take/${code}`} />}
            {sitting.whatsapp && <JoinWhatsApp link={sitting.whatsapp} />}
          </>
        }
        aside={
          <section className="ui-card take-next">
            <div>
              <h2>{returning ? 'You’ve already taken this exam' : setUp ? 'Keep practising on i-Tutor' : `Well done, ${name.split(' ')[0] || 'there'}. Keep going!`}</h2>
              {returning && sitting.result && (
                <p className="take-next__score">
                  You scored <b>{sitting.result.score}</b> out of 400. Each exam link can be taken once.
                </p>
              )}
              <p>
                {credits && credits.plan === 'free'
                  ? `You have ${credits.left} of ${credits.total} free AI explanations to use on the questions you missed. `
                  : ''}
                {setUp
                  ? 'Unlimited free practice exams and past questions are waiting on your dashboard.'
                  : 'Set up your account on i-Tutor for unlimited free practice exams and past questions, and see your weak topics.'}
              </p>
            </div>
            <div className="take-next__actions">
              <button type="button" className="ui-btn ui-btn--primary" onClick={setUp ? onDashboard : onSetUp}>
                {setUp ? 'Go to my dashboard' : 'Set up my account'} <ArrowRight size={18} aria-hidden />
              </button>
              <button type="button" className="ui-btn ui-btn--ghost" onClick={onHome}>
                Explore our website
              </button>
            </div>
          </section>
        }
      />
    );
  }

  /* ------------------------------------------------------- Before the exam */
  const me = info.me;

  return (
    <Shell>
      {info.group && <p className="take__group">{info.group}</p>}
      <h1>{info.title}</h1>
      <p className="take__lead">{info.format === 'short' ? 'A quick JAMB mock at the real exam’s pace.' : 'A full exam in the real JAMB format.'} Take it free, see your score out of 400, and learn from every question you miss.</p>

      <ul className="take__facts">
        <li>
          <Clock3 size={18} aria-hidden /> <b>{lengthText(info)}</b>
        </li>
        <li>
          <ListChecks size={18} aria-hidden /> <b>{info.total} questions</b>
        </li>
        <li>
          <ShieldCheck size={18} aria-hidden /> <b>One attempt</b>
        </li>
        <li>
          <Sparkles size={18} aria-hidden /> <b>AI corrections after</b>
        </li>
      </ul>

      <ul className="take__subjects">
        {info.subjects.map((s) => (
          <li key={s.subject}>
            <span>{s.subject}</span>
            <b>{s.questions} questions</b>
          </li>
        ))}
      </ul>

      {problem && (
        <p className="take__problem" role="alert">
          {problem}
        </p>
      )}

      {info.closed ? (
        <div className="take__actions">
          <p className="take__notice">This exam has closed. You can still practise for JAMB on i-Tutor.</p>
          <button type="button" className="ui-btn ui-btn--primary ui-btn--lg ui-btn--block" onClick={onHome}>
            Visit i-Tutor
          </button>
        </div>
      ) : me?.google ? (
        <div className="take__actions">
          <p className="take__notice">
            The clock starts when you press Start and doesn’t stop, even if you close the page. Your answers save as you go. The i-Tutor team sees your name, email, school and score, and may email you about your result.
          </p>
          <label className="take__school">
            <span>Your school (optional)</span>
            <input value={school} maxLength={100} onChange={(e) => setSchool(e.target.value)} placeholder="e.g. Queen’s College, Lagos" autoComplete="organization" />
          </label>
          <button type="button" className="ui-btn ui-btn--primary ui-btn--lg ui-btn--block" onClick={start} disabled={busy}>
            {busy ? 'Preparing your questions…' : 'Start exam'}
          </button>
          <button type="button" className="take__switch" onClick={switchAccount} disabled={busy}>
            Not {me.name.split(' ')[0]}? Use another account
          </button>
        </div>
      ) : blocked ? (
        <div className="take__actions">
          <p className="take__notice">Google sign-in doesn’t work inside this app. Tap the menu (⋮ or ⋯) and choose “Open in browser”, or copy the link and open it in Chrome or Safari.</p>
          <button type="button" className="ui-btn ui-btn--primary ui-btn--lg ui-btn--block" onClick={copy}>
            <Copy size={18} aria-hidden /> {copied ? 'Link copied' : 'Copy the link'}
          </button>
        </div>
      ) : (
        <div className="take__actions">
          <p className="take__notice">{me ? 'Continue with Google to take this exam.' : 'Continue with your Google account to begin. No form to fill in.'}</p>
          {googleEnabled ? (
            <div className="take__google">
              <GoogleSignInButton mode="login" busy={busy} onCredential={onGoogle} />
            </div>
          ) : (
            <p className="take__problem">Google sign-in isn’t available right now. Please try again later.</p>
          )}
        </div>
      )}
    </Shell>
  );
};
