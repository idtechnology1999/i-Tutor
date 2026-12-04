import React, { useEffect, useRef, useState } from 'react';
import { OnboardingStepsContext } from './onboarding-context';
import { screenText, useScreenText } from '../../../cms/screens';
import { googleClientId, googleEnabled } from '../../../services/auth';
import { image as readImage, imageStyle, mediaSrc } from '../../../cms/read';
import { useSiteStats } from '../../../lib/site-stats';
import { RdIcon, RdLink, RdLogo } from '../../rd/RdIcon';
import {
  CheckIcon,
  ShieldCheckIcon,
  LockIcon,
  CloudCheckIcon,
} from '../../Icons';

export interface FormFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  valid?: boolean;
  children: React.ReactNode;
}

/** Label + control + helper/error text, with the error wired up via aria. */
export const FormField: React.FC<FormFieldProps> = ({
  id,
  label,
  hint,
  error,
  valid,
  children,
}) => (
  <div className="form-field">
    <div className="form-field__head">
      <label className="form-field__label" htmlFor={id}>
        {label}
      </label>
      {/* The tick sits in the label row so nothing below moves when it
          appears — a shift there made the submit button dodge clicks. */}
      {valid ? (
        <span className="form-field__ok" id={`${id}-ok`}>
          <CheckIcon size={13} />
          {id === 'phoneOrEmail' ? 'Looks good' : 'Verified'}
        </span>
      ) : hint ? (
        <span className="form-field__hint">{hint}</span>
      ) : null}
    </div>
    {children}
    {error ? (
      <p className="form-field__error" id={`${id}-error`} role="alert">
        {error}
      </p>
    ) : null}
  </div>
);

interface GoogleCredentialResponse {
  credential?: string;
  error?: string;
}

interface GoogleIdentity {
  initialize(options: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    ux_mode: 'popup' | 'redirect';
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      theme: 'outline';
      size: 'large';
      width: number;
      text: 'signin_with' | 'signup_with';
    },
  ): void;
}

type GoogleWindow = Window & { google?: { accounts: { id: GoogleIdentity } } };

let googleScript: Promise<void> | null = null;

function loadGoogleScript(): Promise<void> {
  if ((window as GoogleWindow).google?.accounts?.id) return Promise.resolve();
  if (googleScript) return googleScript;

  googleScript = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => {
        googleScript = null;
        reject(new Error('Google sign-in could not load. Try again.'));
      }, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.googleIdentity = 'true';
    script.onload = () => resolve();
    script.onerror = () => {
      googleScript = null;
      reject(new Error('Google sign-in could not load. Try again.'));
    };
    document.head.appendChild(script);
  });
  return googleScript;
}

export const GoogleSignInButton: React.FC<{
  mode: 'signup' | 'login';
  busy?: boolean;
  onCredential: (credential: string) => void;
}> = ({ mode, busy = false, onCredential }) => {
  const holder = useRef<HTMLDivElement>(null);
  const credentialHandler = useRef(onCredential);
  const [error, setError] = useState('');

  useEffect(() => {
    credentialHandler.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!googleEnabled || !googleClientId) return;
    let cancelled = false;
    void loadGoogleScript()
      .then(() => {
        const identity = (window as GoogleWindow).google?.accounts?.id;
        if (cancelled || !identity || !holder.current) return;
        identity.initialize({
          client_id: googleClientId,
          ux_mode: 'popup',
          callback: (response) => {
            if (response.error) setError('Google sign-in was cancelled. Try again.');
            else if (response.credential) credentialHandler.current(response.credential);
            else setError('Google sign-in did not return an account. Try again.');
          },
        });
        identity.renderButton(holder.current, {
          theme: 'outline',
          size: 'large',
          width: 320,
          text: mode === 'signup' ? 'signup_with' : 'signin_with',
        });
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  if (!googleEnabled || !googleClientId) return null;
  return (
    <>
      <div ref={holder} className="google-button" aria-busy={busy ? 'true' : undefined} />
      {error ? <p className="form-field__error" role="alert">{error}</p> : null}
    </>
  );
};

interface AuthShellProps {
  eyebrow: string;
  title: string;
  lede?: string;
  aside: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  narrow?: boolean;
  /** Split-screen layout: form on the left, a full-height photo on the right. */
  photo?: boolean;
  /** Its id in the CMS (cms/screens.ts), so an admin can change the text. */
  screen?: string;
  /** Values for {placeholders} in that text. */
  vars?: Record<string, string | number | undefined>;
}

/**
 * The account screens (sign up, log in, code, password) in the redesign's
 * split layout: a story panel with a real i-Tutor photo on the left, the form
 * on the right. The text is still editable in /cms → Screens. `aside` (the old
 * photo panel) is kept for the CMS editor's previews but no longer shown here.
 */
export const AuthShell: React.FC<AuthShellProps> = ({
  eyebrow,
  title,
  lede,
  children,
  footer,
  screen,
  vars,
}) => {
  const cms = useScreenText(screen);
  const stats = useSiteStats();
  const shownLede = screenText(cms.lede, lede ?? '', vars);
  return (
    <div className="rd rd-auth" data-screen={screen}>
      <div className="auth-page">
        <section className="auth-story">
          <div className="auth-logo">
            <RdLogo invert />
          </div>
          <div className="auth-story-content">
            <span className="auth-story-label">Built for focused preparation</span>
            <h1>
              Your next best score starts with the <em>right practice.</em>
            </h1>
            <p>Work through real exam questions, understand every answer and see exactly where to improve.</p>
            <div className="auth-proof">
              <span>
                <RdIcon name="check" size={16} />
              </span>
              <div>
                <strong>Practice that feels like the real exam</strong>
                <small>Timed CBT sessions, clear explanations and useful progress insights.</small>
              </div>
            </div>
          </div>
          {stats && (
            <div className="auth-question-preview">
              <div>
                <span>Ready for you</span>
                <b>Past questions with answers</b>
              </div>
              <strong>{stats.questions}</strong>
            </div>
          )}
        </section>

        <section className="auth-form-side">
          <div className="auth-mobile-logo">
            <RdLogo />
          </div>
          <RdLink className="auth-back" to="/">
            <RdIcon name="arrow" size={17} /> Back to home
          </RdLink>
          <div className="auth-form-wrap">
            <span className="section-kicker">{screenText(cms.eyebrow, eyebrow, vars)}</span>
            <h2>{screenText(cms.title, title, vars)}</h2>
            {shownLede ? <p>{shownLede}</p> : null}
            {children}
            {footer ? <div className="auth__foot rd-auth-foot">{footer}</div> : null}
            <p className="auth-secure">
              <RdIcon name="lock" size={14} /> Your information is encrypted and securely stored.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};

export const TrustList: React.FC<{ items: string[] }> = ({ items }) => (
  <ul className="auth__trust">
    {items.map((item) => (
      <li key={item}>
        <CheckIcon size={14} />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

export const DefaultAside: React.FC<{
  heading: string;
  body: string;
  points: string[];
  footnote?: React.ReactNode;
}> = ({ heading, body, points, footnote }) => (
  <div className="auth__panel">
    <h2 className="auth__panel-title">{heading}</h2>
    <p className="auth__panel-body">{body}</p>
    <TrustList items={points} />
    <dl className="auth__facts">
      <div>
        <dt>
          <LockIcon size={14} /> Passwords
        </dt>
        <dd>Hashed with a per-account salt. Never readable by us.</dd>
      </div>
      <div>
        <dt>
          <ShieldCheckIcon size={14} /> Verification
        </dt>
        <dd>
          A one-time code confirms your email before the account opens.
        </dd>
      </div>
      <div>
        <dt>
          <CloudCheckIcon size={14} /> Your data
        </dt>
        <dd>
          Study records stay on your device and in your own candidate portal.
        </dd>
      </div>
    </dl>
    {footnote ? <div className="auth__panel-footnote">{footnote}</div> : null}
  </div>
);

/**
 * Photo panel for the split-screen account pages: real photographs of
 * Nigerian students (credits in src/services/pages.ts, SITE_IMAGES).
 */
export const PhotoAside: React.FC<{
  src: string;
  alt: string;
  caption: string;
  /** Who took the built-in photo, e.g. "Photo: Roman Odintsov on Pexels". */
  credit?: string;
  stats?: Array<{ value: string; label: string }>;
  /** A small card carved into the photo's top-right corner. */
  badge?: { label: string; value: string; note: string };
  /** Its screen's id in the CMS: an admin can change the photo, caption and card. */
  screen?: string;
}> = ({ src, alt, caption, credit, stats, badge, screen }) => {
  const cms = useScreenText(screen);
  const picked = readImage(cms.image);
  const card =
    cms.showBadge === false
      ? undefined
      : badge && {
          label: screenText(cms.badgeLabel, badge.label),
          value: screenText(cms.badgeValue, badge.value),
          note: screenText(cms.badgeNote, badge.note),
        };
  return (
  <figure className="auth-photo">
    <img
      src={picked.src ? mediaSrc(picked.src) : src}
      alt={picked.src ? picked.alt : alt}
      style={picked.src ? imageStyle(picked) : undefined}
      width={1280}
      height={960}
      decoding="async"
    />
    {card ? (
      <div className="lp-carve-corner auth-photo__badge" aria-hidden>
        <span className="lp-hero__score-label">{card.label}</span>
        <span className="lp-hero__score-value">{card.value}</span>
        <span className="lp-hero__score-delta">{card.note}</span>
      </div>
    ) : null}
    <figcaption className="auth-photo__caption">
      <p>{screenText(cms.caption, caption)}</p>
      {stats ? (
        <dl className="auth-photo__stats">
          {stats.map((stat) => (
            <div key={stat.label}>
              <dt>{stat.value}</dt>
              <dd>{stat.label}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {/* The credit is for the built-in photos only. */}
      {!picked.src && credit && <span className="auth-photo__credit">{credit}</span>}
    </figcaption>
  </figure>
  );
};

/** Segmented progress rail for the onboarding sequence. */
export const StepRail: React.FC<{
  current: number;
  steps: string[];
  total: number;
}> = ({ current, steps, total }) => (
  <div className="step-rail">
    <div className="step-rail__head">
      <span>
        Step {current} of {total}
      </span>
      <span className="step-rail__pct">
        {Math.round((current / total) * 100)}% complete
      </span>
    </div>
    <ol className="step-rail__list">
      {steps.map((label, index) => {
        const position = index + 1;
        const state =
          position < current
            ? 'done'
            : position === current
              ? 'current'
              : 'todo';
        return (
          <li key={label} className={`step-rail__item is-${state}`}>
            <span className="step-rail__dot">
              {state === 'done' ? <CheckIcon size={12} /> : position}
            </span>
            <span className="step-rail__label">{label}</span>
          </li>
        );
      })}
    </ol>
  </div>
);

const ONBOARDING_STEPS = [
  'Your exams',
  'Subjects',
  'Institution & course',
  'Date & goal',
  'Permissions',
  'Baseline',
];

interface OnboardingShellProps {
  step: number;
  title: string;
  lede: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
  /** Defaults to the six onboarding step names. */
  steps?: string[];
  /** Its id in the CMS (cms/screens.ts), so an admin can change the text. */
  screen?: string;
  /** Values for {placeholders} in that text. */
  vars?: Record<string, string | number | undefined>;
}

export const ONBOARDING_TOTAL = ONBOARDING_STEPS.length;

/**
 * Page frame for the setup steps, in the redesign's layout: a sidebar with the
 * steps on the left, the step in the middle. Each step's content is unchanged.
 */
export const OnboardingShell: React.FC<OnboardingShellProps> = ({
  step,
  title,
  lede,
  children,
  aside,
  steps = ONBOARDING_STEPS,
  screen,
  vars,
}) => {
  const cms = useScreenText(screen);
  const note = useScreenText('onboarding');
  const flow = React.useContext(OnboardingStepsContext);
  const labels = flow?.labels ?? steps;
  const current = flow?.current ?? step;
  return (
    <div className="rd rd-onboard">
      <div className="onboarding-page">
        <aside className="onboarding-sidebar">
          <RdLogo href="/dashboard" invert />
          <div className="onboarding-side-copy">
            <span>Quick setup</span>
            <h2>A useful plan without a long questionnaire.</h2>
            <p>
              {screenText(
                note.railNote,
                'Answers here calibrate your question bank. You can change any of this later in Settings.',
              )}
            </p>
          </div>
          <ol className="onboarding-progress">
            {labels.map((label, index) => {
              const position = index + 1;
              return (
                <li className={position === current ? 'active' : position < current ? 'complete' : ''} key={label}>
                  <span>{position < current ? <RdIcon name="check" size={14} /> : position}</span>
                  <div>
                    <small>Step {position}</small>
                    <strong>{label}</strong>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="onboarding-help">
            <RdIcon name="lock" size={15} />
            You can change any of this later from your profile.
          </div>
        </aside>

        <section className="onboarding-main">
          <header className="onboarding-mobile-head">
            <RdLogo href="/dashboard" />
            <span>
              {current} of {labels.length}
            </span>
          </header>
          <div className="onboarding-mobile-progress">
            <span style={{ width: `${(current / labels.length) * 100}%` }} />
          </div>

          <RdLink className="onboarding-exit" to="/dashboard">
            Skip setup
          </RdLink>

          <div className="onboarding-content">
            <div className="onboarding-heading">
              <span className="section-kicker">
                Step {current} of {labels.length}
              </span>
              <h1>{screenText(cms.title, title, vars)}</h1>
              <p>{screenText(cms.lede, lede, vars)}</p>
            </div>
            <div className="rd-step-body">
              {children}
              {aside ? <aside className="onboard__aside rd-step-aside">{aside}</aside> : null}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

/** Consistent footer/back row for every step in a sequence. */
export const StepActions: React.FC<{
  onBack?: () => void;
  backLabel?: string;
  children: React.ReactNode;
  note?: string;
}> = ({ onBack, backLabel = 'Back', children, note }) => (
  <div className="step-actions">
    {onBack ? (
      <button type="button" className="step-actions__back" onClick={onBack}>
        {backLabel}
      </button>
    ) : (
      <span />
    )}
    <div className="step-actions__main">
      {children}
      {note ? <p className="step-actions__note">{note}</p> : null}
    </div>
  </div>
);
