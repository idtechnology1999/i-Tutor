import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { DiagnosticQuestion, UserProfile } from './types';
import { RdShell } from './components/rd/RdShell';
import { RdHome } from './components/rd/RdHome';
import { isLiveExam, liveExamNames, loadExams, useExams } from './lib/exams';
import { initMotion } from './lib/motion';
import { useRouter, pathForView, isAccountFlowView, isAppView, paperPathParts, slugify } from './lib/router';
import type { AppView } from './lib/router';
import { CmsContext } from './cms/read';
import { CreditWarning } from './components/web/CreditWarning';
import type { CmsEnv } from './cms/read';
import { syncQuestions } from './lib/cms';
import type { ExamType } from './lib/cms';
import { tutorById } from './data/tutors';
import { loadProfile, saveProfile } from './services/profile';
import { isLive } from './services/api';
import { examsOf, subjectsFor } from './lib/student-exams';
import { logOut } from './services/auth';
import { startEngagementTracking } from './services/engagement';
import { refreshPush, turnOffPush } from './services/push';
import { canUse, setCreditsPlan } from './services/credits';
import type { SolveRequest } from './data/tutors';
import { isChunkError, reloadForNewVersion } from './lib/stale-reload';

/* Each page's code downloads when it's first opened, so the homepage (what
   most visitors see first) loads quickly on slow mobile data. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any props, kept exact through M[K]
const page = <K extends string, M extends Record<K, React.ComponentType<any>>>(load: () => Promise<M>, name: K) =>
  lazy(() =>
    load().then(
      (m) => ({ default: m[name] }),
      (err) => {
        // Code from an older version of the site (left open across an update): reload once.
        if (isChunkError(err) && reloadForNewVersion()) return new Promise<never>(() => {});
        throw err;
      },
    ),
  );
const DashboardView = page(() => import('./components/web/DashboardView'), 'DashboardView');
const CBTExamView = page(() => import('./components/web/CBTExamView'), 'CBTExamView');
const SyllabusView = page(() => import('./components/web/SyllabusView'), 'SyllabusView');
const ProfileView = page(() => import('./components/web/ProfileView'), 'ProfileView');
const UpgradeView = page(() => import('./components/web/UpgradeView'), 'UpgradeView');
const AITutorDrawer = page(() => import('./components/web/AITutorDrawer'), 'AITutorDrawer');
const RegistrationFlow = page(() => import('./components/screens/web/RegistrationFlow'), 'RegistrationFlow');
const AdminApp = page(() => import('./components/admin/AdminApp'), 'AdminApp');
const CourseView = page(() => import('./components/web/CourseView'), 'CourseView');
const PostUtmeView = page(() => import('./components/web/PostUtmeView'), 'PostUtmeView');
const ClassroomView = page(() => import('./components/web/ClassroomView'), 'ClassroomView');
const TakeExamView = page(() => import('./components/web/TakeExamView'), 'TakeExamView');
const CmsPageView = page(() => import('./components/web/CmsPageView'), 'CmsPageView');

const PLAN_KEY = 'itutor-plan';
const TUTOR_KEY = 'itutor-tutor';

/* Demo mode only: with a backend, the plan comes from the server alone, so a
   "premium" left in this browser can never unlock another account. */
const storedPlan = (): UserProfile['plan'] => {
  if (isLive) return 'free';
  try {
    return window.localStorage.getItem(PLAN_KEY) === 'premium' ? 'premium' : 'free';
  } catch {
    return 'free';
  }
};

const storedTutor = () => {
  try {
    return window.localStorage.getItem(TUTOR_KEY) ?? undefined;
  } catch {
    return undefined;
  }
};

/* The sample student ("Amina") exists only for demo mode, where there is no
   server. On the live site everyone starts blank: visitors never see her, and
   a new student's sign-up isn't pre-filled with her choices. */
const SAMPLE_PROFILE: UserProfile = {
  fullName: 'Amina Chinedu',
  phoneOrEmail: '0801 234 5678',
  track: 'both',
  exams: ['UTME', 'Post-UTME'],
  selectedSubjects: ['English Language', 'Mathematics', 'Physics', 'Chemistry'],
  targetInstitution: 'University of Lagos (UNILAG)',
  targetInstitutionType: 'Federal',
  targetCourse: 'Medicine & Surgery',
  targetFaculty: 'College of Medicine',
  examMonth: 'April 2026',
  targetScore: 285,
  dailyCommitment: '1hour',
  notificationsEnabled: true,
  offlineCacheEnabled: true,
  diagnosticCompleted: true,
  diagnosticScore: 78,
  plan: 'free',
};

const BLANK_PROFILE: UserProfile = {
  fullName: '',
  phoneOrEmail: '',
  track: 'jamb',
  exams: ['UTME'],
  selectedSubjects: [],
  targetInstitution: '',
  targetInstitutionType: 'Federal',
  targetCourse: '',
  targetFaculty: '',
  examMonth: '',
  targetScore: 0,
  dailyCommitment: '1hour',
  notificationsEnabled: false,
  offlineCacheEnabled: false,
  diagnosticCompleted: false,
  diagnosticScore: 0,
  plan: 'free',
};

const DEFAULT_PROFILE: UserProfile = isLive ? BLANK_PROFILE : SAMPLE_PROFILE;

const TITLES: Record<AppView, string> = {
  home: 'i-Tutor — JAMB practice that teaches',
  cbt: 'JAMB Exam — i-Tutor',
  syllabus: 'Past questions — i-Tutor',
  dashboard: 'Home — i-Tutor',
  setup: 'My profile — i-Tutor',
  upgrade: 'Upgrade — i-Tutor',
  admin: 'Admin — i-Tutor',
  course: 'Practise for your course — i-Tutor',
  postutme: 'Post-UTME by school — i-Tutor',
  classroom: 'My classroom — i-Tutor',
  signup: 'Create your account — i-Tutor',
  otp: 'Verify your contact — i-Tutor',
  login: 'Log in — i-Tutor',
  forgot: 'Reset your password — i-Tutor',
  reset: 'Set a new password — i-Tutor',
  track: 'Step 1 · Your exams — i-Tutor',
  schoolcert: 'Your class & subjects — i-Tutor',
  subjects: 'Step 2 · Subjects — i-Tutor',
  institution: 'Step 3 · Institution & course — i-Tutor',
  goals: 'Step 4 · Exam date & goal — i-Tutor',
  permissions: 'Step 5 · Reminders — i-Tutor',
  take: 'JAMB mock exam — i-Tutor',
  page: 'i-Tutor',
};

/** Pages only a signed-in student may open (live site). */
const STUDENT_ONLY: ReadonlySet<AppView> = new Set<AppView>(['dashboard', 'cbt', 'syllabus', 'classroom', 'course', 'postutme', 'upgrade', 'setup']);
/** Where a visitor was going before being asked to sign up or log in. */
const NEXT_KEY = 'itutor-after-login';

export function App() {
  const { view: activeView, path, navigate } = useRouter();
  const [profile, setProfile] = useState<UserProfile>(() => ({ ...DEFAULT_PROFILE, plan: storedPlan(), tutorId: storedTutor() }));
  // The demo profile is pre-filled, so onboarding has to be gated on whether a
  // candidate actually went through A04/A05 rather than on the profile being
  // non-empty.
  const [hasAccount, setHasAccount] = useState(false);
  // Live: whether we've asked the server who is signed in yet. Until then the
  // student pages show a loading screen, never the built-in sample profile.
  const [authChecked, setAuthChecked] = useState(!isLive);
  const [isTutorOpen, setIsTutorOpen] = useState(false);
  // The tutor drawer's code is fetched on first open and kept after that.
  const [tutorLoaded, setTutorLoaded] = useState(false);
  if (isTutorOpen && !tutorLoaded) setTutorLoaded(true);
  // Subject the student tapped before opening the exam (pre-selected in setup).
  const [examSubject, setExamSubject] = useState<DiagnosticQuestion['subject'] | undefined>();
  const [examCourse, setExamCourse] = useState<{ name: string; subjects: string[]; exam?: string; school?: string } | undefined>();
  const isCbt = activeView === 'cbt';
  const isAdmin = activeView === 'admin';
  // An exam link: its own full-screen page, like the exam.
  const isTake = activeView === 'take';
  const fullScreen = isCbt || isTake;
  const inApp = isAppView(activeView);
  // The redesign's frame (sidebar, top bar, phone tab bar) is around every page
  // except the exam and the sign-up / setup screens, which have their own layout.
  const inShell = !fullScreen && !isAccountFlowView(activeView);
  // Demo mode has its sample student; the live site needs a signed-in account.
  const signedIn = hasAccount || !isLive;

  // The site was opened straight on /exam (typed, bookmarked or refreshed): with
  // no unfinished exam to carry on, that goes to the dashboard, not a new exam.
  // Exams started from a button inside the site are unaffected.
  const [openedOnExam, setOpenedOnExam] = useState(isCbt);
  useEffect(() => {
    if (!isCbt) setOpenedOnExam(false);
  }, [isCbt]);
  const goTo = (view: AppView) => navigate(pathForView(view));

  // Student pages need a signed-in student on the live site: visitors are sent
  // to sign up (which links to log in), then brought back to the page they
  // wanted, e.g. /upgrade to pay. Demo mode keeps its sample student.
  const needsLogin = isLive && STUDENT_ONLY.has(activeView);
  const waitingForLogin = needsLogin && (!authChecked || !hasAccount);
  // Signing out from a student page: the page change to the homepage lands a
  // moment after "signed out" (it's animated), so for that moment it looks like
  // a visitor on a student page. They're leaving on purpose: no sign-up redirect.
  const signingOut = useRef(false);
  useEffect(() => {
    if (!STUDENT_ONLY.has(activeView)) signingOut.current = false;
  }, [activeView]);
  useEffect(() => {
    if (!needsLogin || !authChecked || hasAccount || signingOut.current) return;
    try {
      // A typed /exam isn't remembered: after signing up they land on the
      // dashboard, not straight in an exam. (An exam button inside the site is.)
      if (openedOnExam) window.sessionStorage.removeItem(NEXT_KEY);
      else window.sessionStorage.setItem(NEXT_KEY, window.location.pathname + window.location.search);
    } catch {
      /* storage blocked: they land on the dashboard instead */
    }
    navigate(pathForView('signup'), { replace: true });
  }, [needsLogin, authChecked, hasAccount, navigate, openedOnExam]);
  useEffect(() => {
    // Signed in and past sign-up/onboarding: back to where they were going.
    // (Not away from an exam link: signing in there is for that exam.)
    if (!hasAccount || isAccountFlowView(activeView) || activeView === 'take') return;
    let next = '';
    try {
      next = window.sessionStorage.getItem(NEXT_KEY) ?? '';
      window.sessionStorage.removeItem(NEXT_KEY);
    } catch {
      /* nothing saved */
    }
    if (next && next !== window.location.pathname + window.location.search) navigate(next, { replace: true });
  }, [hasAccount, activeView, navigate]);

  // The exams switched on in Admin → Settings → Exams (admins load all of them in AdminApp).
  const examList = useExams();
  useEffect(() => {
    if (!isAdmin) void loadExams();
  }, [isAdmin]);
  // A paper's address (/syllabus/jamb/english/2010, /past-questions/post-utme/unilag/…):
  // Past questions opens on that exam, school, subject and year.
  const paperLink = (() => {
    if (activeView !== 'syllabus') return null;
    const [examSlug, ...rest] = paperPathParts(path);
    const exam = examSlug ? examList.find((e) => slugify(e.label) === examSlug || slugify(e.id) === examSlug) : undefined;
    if (!exam) return null;
    const [school, subject, year] = exam.kind === 'school' ? rest : ['', ...rest];
    return { exam: exam.id as ExamType, school: school || undefined, subject: subject || undefined, year: Number(year) || undefined };
  })();
  // The profile page moved from /setup to /profile: old links show the new address.
  useEffect(() => {
    if (activeView === 'setup' && path.toLowerCase().replace(/\/+$/, '') === '/setup') navigate(pathForView('setup'), { replace: true });
  }, [activeView, path, navigate]);
  // Post-UTME switched off: its pages go back to the home page.
  const postUtmeOff = !isLiveExam('Post-UTME');
  useEffect(() => {
    if (postUtmeOff && activeView === 'postutme') navigate(pathForView('home'));
  }, [postUtmeOff, activeView, navigate]);
  const openTutor = () => setIsTutorOpen(true);
  const isPremium = profile.plan === 'premium';
  // The AI allowance ring follows the plan (and the account signed in).
  useEffect(() => {
    setCreditsPlan(isPremium);
  }, [isPremium, profile.phoneOrEmail]);
  const tutor = isPremium ? tutorById(profile.tutorId) : undefined;
  // "Solve this with my tutor": Premium opens a fresh session on that question.
  const [solve, setSolve] = useState<{ req?: SolveRequest; n: number } | null>(null);
  // Free students can ask too, from their 5 free prompts; the server takes the allowance.
  const solveWithTutor = (req: SolveRequest) => {
    // With nothing left the tutor opens on the subscribe / renew prompt instead.
    const allowed = canUse(req.mode === 'hint' ? 'hint' : 'explain');
    setSolve((prev) => (allowed ? { req, n: (prev?.n ?? 0) + 1 } : { n: (prev?.n ?? 0) + 1 }));
    setIsTutorOpen(true);
  };
  const solveLabel = isPremium ? `Solve with ${tutor?.name ?? 'my tutor'}` : 'Explain with AI';
  const askLabel = isPremium ? `Ask ${tutor?.name ?? 'my tutor'}` : 'Ask AI';
  const chooseTutor = (tutorId: string) => {
    handleUpdateProfile({ tutorId });
    try {
      window.localStorage.setItem(TUTOR_KEY, tutorId);
    } catch {
      /* not persisted when storage is blocked */
    }
  };
  // Weak-topic practice: one subject, one topic.
  const [examTopic, setExamTopic] = useState<string | undefined>();
  const launchExam = (subject?: DiagnosticQuestion['subject'], topic?: string) => {
    setExamSubject(subject);
    setExamTopic(subject ? topic : undefined);
    setExamCourse(undefined);
    goTo('cbt');
  };
  // Past questions opened from the Post-UTME page land on that school.
  const [pq, setPq] = useState<{ exam?: ExamType; school?: string }>({});
  const launchCourseExam = (course: { name: string; subjects: string[]; exam?: string; school?: string }) => {
    setExamSubject(undefined);
    setExamTopic(undefined);
    setExamCourse(course);
    goTo('cbt');
  };

  // The exam owns the whole screen: no site header, no footer, no exits
  // except its own (which ask first).
  useEffect(() => {
    document.documentElement.classList.toggle('is-cbt', fullScreen);
    document.body.classList.toggle('cbt-active', fullScreen);
    return () => {
      document.documentElement.classList.remove('is-cbt');
      document.body.classList.remove('cbt-active');
    };
  }, [fullScreen]);

  useEffect(() => {
    document.documentElement.classList.toggle('has-tabbar', inApp);
  }, [inApp]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => initMotion());
    return () => cancelAnimationFrame(frame);
  }, [activeView]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeView]);

  useEffect(() => {
    // CMS pages set their own title once loaded.
    // The home title names the exams that are switched on (Admin → Settings → Exams).
    if (activeView !== 'page') document.title = activeView === 'home' ? `i-Tutor — ${liveExamNames() || 'Exam'} practice that teaches` : TITLES[activeView];
  }, [activeView, examList]);

  const handleUpdateProfile = (updated: Partial<UserProfile>) => {
    setProfile((prev) => ({ ...prev, ...updated }));
    // With a backend, changes are saved to the student's account (demo: no-op).
    saveProfile(updated).catch(() => {
      /* kept locally; the next change retries */
    });
  };

  // With a backend, the signed-in student (incl. their real plan) comes from the server.
  const refreshProfile = () =>
    loadProfile()
      .then((me) => {
        if (me) {
          setProfile(me);
          setHasAccount(true);
          // A browser that allowed reminders (perhaps before verifying) stays linked to this account.
          void refreshPush();
        }
      })
      .finally(() => setAuthChecked(true));

  useEffect(() => {
    if (isLive) {
      // Clear any plan an older version saved in this browser.
      try {
        window.localStorage.removeItem(PLAN_KEY);
      } catch {
        /* storage blocked */
      }
    }
    void refreshProfile();
    // The admin loads its own copy (drafts too) when an admin signs in.
    if (!window.location.pathname.startsWith('/admin')) void syncQuestions('student');
  }, []);

  useEffect(() => {
    if (!isLive || !hasAccount || isAdmin) return;
    return startEngagementTracking();
  }, [hasAccount, isAdmin]);

  /** Signs out; resolves once the server has ended the session. */
  const forgetStudent = async () => {
    signingOut.current = true;
    // A shared phone or café computer must not keep getting this student's reminders.
    void turnOffPush();
    const ended = logOut().catch(() => {
      /* signed out locally either way */
    });
    setHasAccount(false);
    // Forget this student so the next person on this device starts clean.
    setProfile({ ...DEFAULT_PROFILE, plan: storedPlan() });
    await ended;
  };

  const activatePremium = () => {
    if (isLive) {
      // The server has confirmed the payment; read the plan back from it.
      void refreshProfile();
      return;
    }
    handleUpdateProfile({ plan: 'premium' });
    try {
      window.localStorage.setItem(PLAN_KEY, 'premium');
    } catch {
      /* not persisted when storage is blocked */
    }
  };

  // Buttons and links on CMS-built pages (the homepage included).
  const cmsEnv: CmsEnv = {
    editing: false,
    run: (href) => {
      // "Start a free mock" on the public pages opens the dashboard, like Log in
      // (visitors sign up first); the exam is started from there.
      if (href === 'action:cbt' || href.startsWith('action:practise:')) return goTo('dashboard');
      if (href === 'action:tutor') return openTutor();
      if (href.startsWith('action:')) return;
      if (/^(https?:|mailto:|tel:)/i.test(href)) {
        window.open(href, '_blank', 'noopener');
        return;
      }
      const [to, hash] = href.split('#');
      if (to) navigate(to);
      if (hash) window.setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' }), to ? 400 : 0);
    },
  };

  if (isAdmin)
    return (
      <Suspense fallback={<div className="page-loading" aria-busy="true" />}>
        <AdminApp path={path} navigate={navigate} onExit={() => goTo('home')} />
      </Suspense>
    );

  // A student page while we check who is signed in (or on the way to sign-up):
  // a plain loading screen, never the built-in sample student.
  if (waitingForLogin) return <div className="page-loading" aria-busy="true" />;

  const pages = (
        <Suspense fallback={<div className="page-loading" aria-busy="true" />}>
        {isCbt && (
          <CBTExamView
            onSolve={solveWithTutor}
            solveLabel={solveLabel}
            askLabel={askLabel}
            key={examCourse ? `${examCourse.exam ?? 'UTME'}-${examCourse.school ?? ''}-${examCourse.name}` : `${examSubject ?? 'any'}-${examTopic ?? ''}`}
            profile={profile}
            presetSubject={examSubject}
            presetTopic={examTopic}
            presetCourse={examCourse}
            onExit={() => {
              setExamSubject(undefined);
              setExamCourse(undefined);
              goTo('dashboard');
            }}
            onOpenTutor={openTutor}
            onUpgrade={() => goTo('upgrade')}
            onRoute={(to) => navigate(to, { replace: true })}
            canStartNew={!openedOnExam}
            onNothingToResume={() => navigate(pathForView('dashboard'), { replace: true })}
          />
        )}

        {isTake && (
          <TakeExamView
            key={path}
            code={path.replace(/^\/take\//i, '').toLowerCase()}
            profile={profile}
            onSignedIn={() => void refreshProfile()}
            onSignOut={forgetStudent}
            onSetUp={() => goTo('track')}
            onDashboard={() => goTo('dashboard')}
            onHome={() => goTo('home')}
            onUpgrade={() => goTo('upgrade')}
          />
        )}

        {activeView === 'home' && (
          <RdHome signedIn={signedIn} onPractise={(exam) => goTo(exam === 'Post-UTME' && isLiveExam('Post-UTME') ? 'postutme' : 'dashboard')} />
        )}

        {activeView === 'page' && <CmsPageView key={path} slug={path.replace(/^\/+|\/+$/g, '').toLowerCase()} onHome={() => goTo('home')} />}

        {activeView === 'dashboard' && (
          <DashboardView
            profile={profile}
            onLaunchCBT={launchExam}
            onOpenSyllabus={() => goTo('syllabus')}
            onOpenTutor={openTutor}
            onUpgrade={() => goTo('upgrade')}
            onEditGoal={() => goTo('setup')}
            onFinishSetup={() => goTo('track')}
            onOpenCourse={() => goTo('course')}
            onOpenPostUtme={() => goTo('postutme')}
            onStartPractice={launchCourseExam}
            tutor={tutor}
            onOpenPastQuestions={(exam) => {
              setPq({ exam });
              goTo('syllabus');
            }}
          />
        )}

        {activeView === 'syllabus' && (
          <SyllabusView
            onSolve={solveWithTutor}
            solveLabel={solveLabel}
            askLabel={askLabel}
            key={paperLink ? path : `${pq.exam ?? 'any'}-${pq.school ?? ''}`}
            onOpenTutor={openTutor}
            initialExam={paperLink?.exam ?? pq.exam}
            initialSchool={paperLink ? paperLink.school : pq.school}
            initialSubject={paperLink?.subject}
            initialYear={paperLink?.year}
            exams={examsOf(profile)}
            subjectsFor={(exam) => subjectsFor(profile, exam)}
            tutor={tutor}
            firstName={profile.fullName.split(' ')[0] || 'there'}
            onUpgrade={() => goTo('upgrade')}
          />
        )}

        {activeView === 'classroom' && (
          <ClassroomView profile={profile} isPremium={isPremium} tutor={tutor} onUpgrade={() => goTo('upgrade')} />
        )}

        {activeView === 'postutme' && (
          <PostUtmeView
            profile={profile}
            onStart={launchCourseExam}
            onBrowse={(school) => {
              setPq({ exam: 'Post-UTME', school });
              goTo('syllabus');
            }}
            onChangeSchool={() => goTo('setup')}
          />
        )}

        {activeView === 'course' && (
          <CourseView profile={profile} onStart={launchCourseExam} onUpdateProfile={handleUpdateProfile} />
        )}

        {activeView === 'upgrade' && (
          <UpgradeView
            profile={profile}
            onActivated={activatePremium}
            tutorId={profile.tutorId}
            onChooseTutor={chooseTutor}
            onOpenTutor={openTutor}
            onGoHome={() => goTo('dashboard')}
          />
        )}

        {activeView === 'setup' && (
          <ProfileView
            profile={profile}
            onUpdateProfile={handleUpdateProfile}
            onUpgrade={() => goTo('upgrade')}
            onLogOut={() => {
              // Home first: signing out on a students-only page would send them to sign up.
              goTo('home');
              void forgetStudent();
            }}
          />
        )}

        {isAccountFlowView(activeView) && (
          <RegistrationFlow
            view={activeView}
            profile={profile}
            hasAccount={hasAccount}
            onNavigate={goTo}
            onUpdateProfile={handleUpdateProfile}
            onAccountReady={() => {
              setHasAccount(true);
              // Signed in: load the real account (and its real plan) from the server.
              void refreshProfile();
            }}
            onFinish={() => goTo('dashboard')}
          />
        )}
        </Suspense>
  );

  return (
    <div className="app-container">
      <CmsContext.Provider value={cmsEnv}>
        {inShell ? (
          <RdShell
            activeView={activeView}
            signedIn={signedIn}
            profile={profile}
            isTutorOpen={isTutorOpen}
            onToggleTutor={() => setIsTutorOpen(!isTutorOpen)}
            onLogOut={() => {
              // Home first: signing out on a students-only page would send them to sign up.
              goTo('home');
              void forgetStudent();
            }}
          >
            {pages}
          </RdShell>
        ) : (
          <main>{pages}</main>
        )}
      </CmsContext.Provider>

      {/* Running-low notice for the AI allowance; not during a timed exam. */}
      {!fullScreen && <CreditWarning onUpgrade={() => goTo('upgrade')} />}

      {/* Its code loads the first time it opens, then it stays (keeping the chat). */}
      {tutorLoaded && (
      <Suspense fallback={null}>
      <AITutorDrawer
        key={solve?.n ?? 0}
        solve={solve?.req}
        tutor={tutor}
        isOpen={isTutorOpen}
        onClose={() => setIsTutorOpen(false)}
        isPremium={isPremium}
        onUpgrade={() => goTo('upgrade')}
        studentName={profile.fullName.split(' ')[0]}
        onNavigate={(view) => (view === 'cbt' ? launchExam() : goTo(view))}
      />
      </Suspense>
      )}

    </div>
  );
}

export default App;
