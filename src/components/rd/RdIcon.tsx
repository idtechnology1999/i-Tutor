import React from 'react';

/* Icons and logo for the redesign (from the Figma Make prototype in
   "iTutor Redesign"). The styles are in styles/redesign.css, under .rd. */

export type RdIconName =
  | 'home'
  | 'book'
  | 'classroom'
  | 'school'
  | 'search'
  | 'bell'
  | 'arrow'
  | 'clock'
  | 'chart'
  | 'sparkle'
  | 'lock'
  | 'menu'
  | 'close'
  | 'check'
  | 'chevron'
  | 'play'
  | 'news'
  | 'whatsapp'
  | 'mail'
  | 'user'
  | 'eye'
  | 'panel'
  | 'target'
  | 'logout';

const PATHS: Record<RdIconName, React.ReactNode> = {
  home: (
    <>
      <path d="m3 11 9-7 9 7" />
      <path d="M5.5 9.5V20h13V9.5M9.5 20v-6h5v6" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H11v16H6.5A2.5 2.5 0 0 0 4 21.5z" />
      <path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H13v16h4.5a2.5 2.5 0 0 1 2.5 2.5z" />
    </>
  ),
  classroom: (
    <>
      <path d="M4 4h16v11H4zM8 20h8M12 15v5" />
      <path d="m9 8 2 2 4-4" />
    </>
  ),
  school: (
    <>
      <path d="m3 10 9-5 9 5-9 5z" />
      <path d="M7 13.5V18h10v-4.5M21 10v6" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m16 16 5 5" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </>
  ),
  arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  sparkle: (
    <>
      <path d="m12 3 1.2 3.8L17 8l-3.8 1.2L12 13l-1.2-3.8L7 8l3.8-1.2z" />
      <path d="m18.5 14 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8zM5 14l.6 1.4L7 16l-1.4.6L5 18l-.6-1.4L3 16l1.4-.6z" />
    </>
  ),
  lock: (
    <>
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  check: <path d="m5 12 4 4L19 6" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  play: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m10 8 6 4-6 4z" />
    </>
  ),
  news: <path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" />,
  whatsapp: (
    <>
      <path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.4-4A8 8 0 1 1 20 11.5Z" />
      <path d="M9 8.5c.2 2.8 2 4.7 5 5.5M9.2 8.2l1.3-.4.8 2-1 .7M14.1 12.8l.8-.9 2 1-.4 1.3" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  panel: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16m5-11-3 3 3 3" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  logout: <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4" />,
};

export const RdIcon: React.FC<{ name: RdIconName; size?: number }> = ({ name, size = 20 }) => (
  <svg aria-hidden="true" fill="none" height={size} viewBox="0 0 24 24" width={size}>
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8">
      {PATHS[name]}
    </g>
  </svg>
);

/** The i-Tutor mark (same as BrandMark and the favicon) with the name, in the redesign's style. */
export const RdLogo: React.FC<{ href?: string; onClick?: () => void; invert?: boolean }> = ({ href = '/', onClick, invert }) => (
  <a
    className={`logo rd-logo${invert ? ' rd-logo--invert' : ''}`}
    href={href}
    onClick={(event) => {
      if (!onClick) return;
      event.preventDefault();
      onClick();
    }}
    aria-label="i-Tutor home"
  >
    <svg className="rd-logo__mark" width="34" height="34" viewBox="0 0 32 32" aria-hidden focusable="false">
      <rect width="32" height="32" rx="8" fill={invert ? '#FFFFFF' : '#17493f'} />
      <rect x="13.5" y="13" width="5" height="12" rx="1.3" fill={invert ? '#17493f' : '#FFFFFF'} />
      <circle cx="16" cy="8.5" r="2.8" fill="#C8853F" />
      <ellipse cx="16" cy="8" rx="0.6" ry="1.1" fill="#FFE29A" />
    </svg>
    <span className="logo-word">i-Tutor</span>
  </a>
);

/** Same-tab navigation for the app's own addresses (the router listens for popstate). */
export const goToPath = (path: string) => {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
};

/** A link to one of the app's pages: a real href (open in new tab works), routed in-app on click. */
export const RdLink: React.FC<React.AnchorHTMLAttributes<HTMLAnchorElement> & { to: string; onGo?: () => void }> = ({
  to,
  onGo,
  children,
  ...rest
}) => (
  <a
    {...rest}
    href={to}
    onClick={(event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      onGo?.();
      const [path, hash] = to.split('#');
      if (path && path !== window.location.pathname) goToPath(path);
      if (hash) window.setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' }), path && path !== window.location.pathname ? 450 : 0);
    }}
  >
    {children}
  </a>
);
