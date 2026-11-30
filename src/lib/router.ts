import { useCallback, useEffect, useState } from 'react';
import { withViewTransition } from './ui';

/**
 * Minimal History API router.
 *
 * The app has one entry point per view, so a full routing library is more
 * dependency than this needs. This maps a path to a view id, keeps the address
 * bar in sync, and handles back/forward via `popstate`.
 */

export type AppView =
  | 'home'
  | 'dashboard'
  | 'cbt'
  | 'syllabus'
  | 'setup'
  | 'upgrade'
  | 'admin'
  | 'course'
  | 'postutme'
  | 'classroom'
  // Account
  | 'signup'
  | 'otp'
  | 'login'
  | 'forgot'
  | 'reset'
  // Onboarding
  | 'track'
  | 'schoolcert'
  | 'subjects'
  | 'institution'
  | 'goals'
  | 'permissions'
  // An exam link an admin shared: /take/<code>.
  | 'take'
  // A page made in the CMS: every address the app doesn't know.
  | 'page';

export const VIEW_PATHS: Record<AppView, string> = {
  home: '/',
  cbt: '/exam',
  syllabus: '/syllabus',
  dashboard: '/dashboard',
  setup: '/profile',
  upgrade: '/upgrade',
  admin: '/admin',
  course: '/practice/course',
  postutme: '/post-utme',
  classroom: '/classroom',
  signup: '/register',
  otp: '/verify',
  login: '/login',
  forgot: '/forgot-password',
  reset: '/reset-password',
  track: '/onboarding/track',
  schoolcert: '/onboarding/school-exams',
  subjects: '/onboarding/subjects',
  institution: '/onboarding/institution',
  goals: '/onboarding/goals',
  permissions: '/onboarding/permissions',
  take: '/take',
  page: '/page',
};

export type AccountView =
  | 'signup'
  | 'otp'
  | 'login'
  | 'forgot'
  | 'reset'
  | 'track'
  | 'schoolcert'
  | 'subjects'
  | 'institution'
  | 'goals'
  | 'permissions';

const ACCOUNT_VIEWS: ReadonlySet<AppView> = new Set<AccountView>([
  'signup',
  'otp',
  'login',
  'forgot',
  'reset',
  'track',
  'schoolcert',
  'subjects',
  'institution',
  'goals',
  'permissions',
]);

const APP_VIEWS: ReadonlySet<AppView> = new Set<AppView>([
  'dashboard',
  'syllabus',
  'setup',
  'upgrade',
  'course',
  'postutme',
  'classroom',
]);

/** Signed-in pages that share the app navigation (tab bar on phones). */
export const isAppView = (view: AppView) => APP_VIEWS.has(view);

/** True for the registration and onboarding sequence (A04–A13). */
export const isAccountFlowView = (view: AppView): view is AccountView =>
  ACCOUNT_VIEWS.has(view);

const PATH_VIEWS: Record<string, AppView> = Object.entries(VIEW_PATHS).reduce(
  (acc, [view, path]) => {
    acc[path] = view as AppView;
    acc[path.toLowerCase()] = view as AppView;
    return acc;
  },
  {} as Record<string, AppView>,
);

/** Legacy / hand-typed variants we still answer to, so old links keep working. */
const ALIASES: Record<string, AppView> = {
  // The exam's result and AI review: same view, its own address (see EXAM_RESULT_PATH).
  '/exam/result': 'cbt',
  '/cbt': 'cbt',
  '/cbt-simulation': 'cbt',
  '/cbt_simulation': 'cbt',
  '/cbt_simulation.html': 'cbt',
  '/cbt_simulation/': 'cbt',
  '/cbt_simulayion': 'cbt',
  '/index.html': 'home',
  '/home': 'home',
  '/portal': 'dashboard',
  // The profile page's old address.
  '/setup': 'setup',
  '/premium': 'upgrade',
  '/courses': 'course',
  '/postutme': 'postutme',
  '/post-utme/': 'postutme',
  '/course': 'course',
  '/dashboard/admin': 'admin',
  '/billing': 'upgrade',
  '/pay': 'upgrade',
  '/sign-up': 'signup',
  '/signup': 'signup',
  '/register/': 'signup',
  '/signin': 'login',
  '/sign-in': 'login',
  '/otp': 'otp',
  '/verify-code': 'otp',
  // The "Verify my email" button in emails (Admin → Notifications).
  '/verify-email': 'otp',
  '/password-reset': 'reset',
  '/track': 'track',
  '/subject': 'subjects',
  '/institution-course': 'institution',
  '/exam-goals': 'goals',
  '/onboarding/waec': 'schoolcert',
  '/exam-date-goals': 'goals',
  '/notifications': 'permissions',
  // The placement test was removed; its old addresses open the dashboard.
  '/placement': 'dashboard',
  '/onboarding/baseline': 'dashboard',
};

const normalise = (pathname: string) => {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.replace(/\/+$/, '') || '/';
  }
  return pathname;
};

/** `/A04_SIGNUP.html`, `/cbt_simulayion` and similar screen-file names. */
const SCREEN_IDS: Record<string, AppView> = {
  a01_splash: 'home',
  a02_onboarding: 'home',
  a03_welcome: 'home',
  a04_signup: 'signup',
  a05_otp: 'otp',
  a06_login: 'login',
  a07_forgot_pw: 'forgot',
  a08_reset_pw: 'reset',
  a09_exam_track: 'track',
  a10_subjects: 'subjects',
  a11_institution: 'institution',
  a12_goals: 'goals',
  a13_permissions: 'permissions',
  home_dashboard: 'dashboard',
};

/** /cms and everything under it: the CMS, inside the admin area. */
export const isCmsPath = (path: string) => /^\/cms(\/|$)/i.test(path);

export const pathForView = (view: AppView) => VIEW_PATHS[view];

/** "Post-UTME" → "post-utme": the same rule as the public pages (scripts/prerender.mjs). */
export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/* A past paper's address: /past-questions/<exam>[/<school>]/<subject>/<year>
   (the public pages for search engines) or the same under /syllabus (the app).
   Vercel serves the public page when one was built; otherwise, and from the
   public page's "Open in i-Tutor" button, the app opens Past questions there. */
const PAPER_PATH = /^\/(?:past-questions|syllabus)(?:\/(.*))?$/;
export const isPaperPath = (pathname: string) => PAPER_PATH.test(normalise(pathname).toLowerCase());
/** The parts after /past-questions or /syllabus: [exam, (school), subject, year], any of them missing. */
export const paperPathParts = (pathname: string) =>
  (PAPER_PATH.exec(normalise(pathname).toLowerCase())?.[1] ?? '').split('/').filter(Boolean);

/** The exam has two addresses: /exam while answering, /exam/result for the score and review. */
export const EXAM_RESULT_PATH = '/exam/result';
export const isExamResultPath = (pathname: string) => normalise(pathname).toLowerCase() === EXAM_RESULT_PATH;

export const viewForPath = (pathname: string): AppView => {
  const path = normalise(pathname).toLowerCase();
  const fromScreenId = SCREEN_IDS[path.replace(/^\/|\.html$/g, '')];
  if (fromScreenId) return fromScreenId;
  // Every /admin/... and /cms/... address belongs to the admin area.
  if (path === '/admin' || path.startsWith('/admin/') || path === '/cms' || path.startsWith('/cms/')) return 'admin';
  // /syllabus/jamb/english/2010 and /past-questions/…: Past questions on that paper.
  if (isPaperPath(path)) return 'syllabus';
  if (path.startsWith('/take/')) return 'take';
  return PATH_VIEWS[path] ?? ALIASES[path] ?? 'page';
};

export const useRouter = () => {
  const [path, setPath] = useState(() =>
    typeof window === 'undefined' ? '/' : normalise(window.location.pathname),
  );

  useEffect(() => {
    const onPopState = () =>
      withViewTransition(() => setPath(normalise(window.location.pathname)));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const next = normalise(to);
    if (next === normalise(window.location.pathname)) return;

    if (options?.replace) {
      window.history.replaceState({}, '', next);
    } else {
      window.history.pushState({}, '', next);
    }
    withViewTransition(() => setPath(next));
  }, []);

  return { path, view: viewForPath(path), navigate };
};

/**
 * Dev-only check so a mistyped path does not silently land on a CMS page.
 * Call it from the app shell; it is a no-op in production builds.
 */
export const assertRouteCovers = (paths: string[]): string[] => {
  if (!import.meta.env.DEV) return [];
  return paths.filter((path) => viewForPath(path) === 'page');
};
