import React, { useEffect, useState } from 'react';
import type { UserProfile } from '../../types';
import type { AppView } from '../../lib/router';
import { pathForView } from '../../lib/router';
import { examLabel, isLiveExam } from '../../lib/exams';
import { examsOf } from '../../lib/student-exams';
import { useSiteStats } from '../../lib/site-stats';
import { isWhatsappChannel, publicWhatsappLink } from '../../services/whatsapp';
import { useCredits } from '../../services/credits';
import { usePublicPage } from '../../cms/usePage';
import { HOME_SLUG } from '../../services/pages';
import { shownBlocks } from '../../cms/render';
import { homeBlocks } from './RdHomeBlocks';
import { publicTeamShared } from '../../services/team';
import { RdIcon, RdLink, RdLogo } from './RdIcon';
import type { RdIconName } from './RdIcon';

/* The redesign's app frame (Figma Make prototype → "iTutor Redesign"): a
   sidebar on desktop (collapsible to icons), a top bar, a tab bar on phones
   and the "Ask i-Tutor AI" button. Every page that isn't the exam, sign-up or
   setup sits inside it; pages without a new design keep their own look. */

interface Props {
  activeView: AppView;
  /** A signed-in student (live), or demo mode's sample student. */
  signedIn: boolean;
  profile: UserProfile;
  isTutorOpen: boolean;
  onToggleTutor: () => void;
  onLogOut: () => void;
  children: React.ReactNode;
}

interface NavItem {
  label: string;
  short: string;
  to: string;
  icon: RdIconName;
  views: AppView[];
  isNew?: boolean;
  /** Opens outside the site, in a new tab. */
  external?: boolean;
}

const COLLAPSED_KEY = 'itutor-rail-collapsed';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export const RdShell: React.FC<Props> = ({ activeView, signedIn, profile, isTutorOpen, onToggleTutor, onLogOut, children }) => {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  // The phone menu belongs to the page it was opened on, so changing page closes it.
  const [menuOn, setMenuOn] = useState<AppView | null>(null);
  const menuOpen = menuOn === activeView;
  const setMenuOpen = (open: boolean | ((was: boolean) => boolean)) =>
    setMenuOn((was) => ((typeof open === 'function' ? open(was === activeView) : open) ? activeView : null));
  const stats = useSiteStats();
  // The AI allowance (the old profile circle's ring): shown under the name.
  const credits = useCredits();
  // "Group": the WhatsApp link set in Admin → Settings → WhatsApp (hidden when none).
  const [whatsapp, setWhatsapp] = useState('');
  useEffect(() => {
    let live = true;
    void publicWhatsappLink().then((link) => live && setWhatsapp(link));
    return () => {
      live = false;
    };
  }, []);

  const toggleCollapsed = () =>
    setCollapsed((was) => {
      try {
        window.localStorage.setItem(COLLAPSED_KEY, was ? '0' : '1');
      } catch {
        /* remembered for this visit only */
      }
      return !was;
    });

  // The phone menu closes on Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOn(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const firstName = profile.fullName.split(' ')[0] || '';
  const initial = firstName.charAt(0).toUpperCase() || 'S';
  const isPremium = profile.plan === 'premium';
  const mainExam = examsOf(profile)[0];

  const nav: NavItem[] = [
    { label: 'Home', short: 'Home', to: signedIn ? pathForView('dashboard') : '/', icon: 'home', views: signedIn ? ['dashboard'] : ['home'] },
    // A timed practice exam, like the real CBT (the old menu's "JAMB Exam").
    { label: 'Practice exam', short: 'Exam', to: pathForView('cbt'), icon: 'clock', views: ['cbt'] },
    { label: 'Past questions', short: 'Questions', to: pathForView('syllabus'), icon: 'book', views: ['syllabus'] },
    { label: 'Classroom', short: 'Classroom', to: pathForView('classroom'), icon: 'classroom', views: ['classroom'] },
    ...(isLiveExam('Post-UTME')
      ? [{ label: 'Post-UTME', short: 'Post-UTME', to: pathForView('postutme'), icon: 'school' as const, views: ['postutme' as const], isNew: true }]
      : []),
    { label: 'My course', short: 'Course', to: pathForView('course'), icon: 'target', views: ['course'] },
    ...(whatsapp
      ? [{ label: isWhatsappChannel(whatsapp) ? 'Channel' : 'Group', short: 'Group', to: whatsapp, icon: 'whatsapp' as const, views: [], external: true }]
      : []),
    { label: 'News', short: 'News', to: '/#news', icon: 'news', views: [] },
  ];
  const phoneTabs: NavItem[] = [
    ...nav.filter((n) => !['news', 'target', 'whatsapp', 'school'].includes(n.icon)).slice(0, 4),
    ...(signedIn ? [{ label: 'Me', short: 'Me', to: pathForView('setup'), icon: 'user' as const, views: ['setup' as const] }] : []),
  ];
  const isActive = (item: NavItem) => item.views.includes(activeView);

  const rail = collapsed ? ' rail-collapsed' : '';
  const close = () => setMenuOpen(false);

  // "About i-Tutor": a link for each homepage section that is switched on in
  // /cms (switch a section off and its link goes too).
  const home = usePublicPage(HOME_SLUG);
  const onHome = new Set(
    home.status === 'ready' ? shownBlocks(homeBlocks(home.page.blocks)).map((b) => String(b.data.anchor ?? '').trim() || b.type) : [],
  );
  // The Team section only shows once someone is added in Admin → Team.
  const [hasTeam, setHasTeam] = useState(false);
  useEffect(() => {
    if (signedIn) return;
    let alive = true;
    void publicTeamShared().then((t) => alive && setHasTeam(t.length > 0));
    return () => {
      alive = false;
    };
  }, [signedIn]);
  const about = [
    { label: 'Features', to: '/#features', anchor: 'features' },
    { label: 'How it works', to: '/#how', anchor: 'how' },
    { label: 'Pricing', to: '/#pricing', anchor: 'pricing' },
    { label: 'Team', to: '/#team', anchor: 'team' },
  ].filter((item) => onHome.has(item.anchor) && (item.anchor !== 'team' || hasTeam));

  return (
    <div className="rd-shell">
      <div className="rd">
        <header className={`topbar${rail}`}>
          <div className="topbar-inner">
            <div className="mobile-brand">
              <RdLogo href={signedIn ? pathForView('dashboard') : '/'} />
            </div>
            <div className="topbar-title">
              <span className="rd-eyebrow">{signedIn && mainExam ? `${examLabel(mainExam)} preparation` : 'Exam preparation hub'}</span>
              <strong>
                {greeting()}, {signedIn && firstName ? firstName : 'future scholar'}
              </strong>
            </div>

            <div className="topbar-actions">
              {signedIn ? (
                <RdLink className="student-profile-button" to={pathForView('setup')}>
                  <span>{initial}</span>
                  <div>
                    <strong>{firstName || 'My profile'}</strong>
                    <small>
                      {credits
                        ? credits.plan === 'premium'
                          ? `Premium · ${credits.left} AI credits`
                          : credits.gift
                            ? `${credits.left} AI credits`
                            : `${credits.left} of ${credits.total} free AI prompts`
                        : isPremium
                          ? 'Premium · View profile'
                          : 'View profile'}
                    </small>
                  </div>
                  <RdIcon name="chevron" size={14} />
                </RdLink>
              ) : (
                <>
                  {activeView !== 'login' && (
                    <RdLink className="login-link" to={pathForView('login')}>
                      Log in
                    </RdLink>
                  )}
                  <RdLink className="primary-button small" to={pathForView('signup')}>
                    Get started
                  </RdLink>
                </>
              )}
              <button
                type="button"
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={menuOpen}
                className="icon-button menu-button"
                onClick={() => setMenuOpen((open) => !open)}
              >
                <RdIcon name={menuOpen ? 'close' : 'menu'} />
              </button>
            </div>
          </div>
        </header>

        <aside className={`sidebar${collapsed ? ' collapsed' : ''}${menuOpen ? ' open' : ''}`} aria-label="Main menu">
          <div className="sidebar-head">
            <RdLogo href={signedIn ? pathForView('dashboard') : '/'} />
            <div className="sidebar-controls">
              <button
                type="button"
                aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
                className="collapse-toggle"
                onClick={toggleCollapsed}
              >
                <RdIcon name="panel" size={19} />
              </button>
              <button type="button" aria-label="Close menu" className="icon-button sidebar-close" onClick={close}>
                <RdIcon name="close" />
              </button>
            </div>
          </div>

          <p className="nav-label">Explore</p>
          <nav className="main-nav">
            {nav.map((item) =>
              item.external ? (
                <a key={item.label} href={item.to} target="_blank" rel="noreferrer" data-label={item.label} onClick={close}>
                  <RdIcon name={item.icon} />
                  <span>{item.label}</span>
                </a>
              ) : (
              <RdLink
                key={item.label}
                to={item.to}
                onGo={close}
                className={isActive(item) ? 'active' : ''}
                aria-current={isActive(item) ? 'page' : undefined}
                data-label={item.label}
              >
                <RdIcon name={item.icon} />
                <span>{item.label}</span>
                {item.isNew && <span className="new-pill">New</span>}
              </RdLink>
              ),
            )}
          </nav>

          {!signedIn && about.length > 0 && (
            <>
              <p className="nav-label">About i-Tutor</p>
              <nav className="main-nav">
                {about.map((item) => (
                  <RdLink key={item.label} to={item.to} onGo={close} data-label={item.label}>
                    <RdIcon name="chevron" size={16} />
                    <span>{item.label}</span>
                  </RdLink>
                ))}
              </nav>
            </>
          )}

          <p className="nav-label">Your account</p>
          <nav className="main-nav">
            {!isPremium && (
              <RdLink to={pathForView('upgrade')} onGo={close} className={activeView === 'upgrade' ? 'active' : ''} data-label="Upgrade">
                <span className="nav-icon-premium">
                  <RdIcon name="sparkle" size={18} />
                </span>
                <span>Upgrade</span>
              </RdLink>
            )}
            {signedIn ? (
              <>
                <RdLink to={pathForView('setup')} onGo={close} className={activeView === 'setup' ? 'active' : ''} data-label="Profile">
                  <span className="avatar-small">{initial}</span>
                  <span>Profile</span>
                </RdLink>
              </>
            ) : (
              <>
                <RdLink to={pathForView('signup')} onGo={close} data-label="Create account">
                  <RdIcon name="check" />
                  <span>Create free account</span>
                </RdLink>
                <RdLink to={pathForView('login')} onGo={close} data-label="Log in">
                  <RdIcon name="user" />
                  <span>Log in</span>
                </RdLink>
              </>
            )}
          </nav>

          {/* Said once per screen: the dashboard and Upgrade page already offer Premium. */}
          {!isPremium && !(signedIn && (activeView === 'dashboard' || activeView === 'upgrade')) && (
            <div className="sidebar-card">
              <span className="sidebar-card-icon">
                <RdIcon name="sparkle" />
              </span>
              {signedIn ? (
                <>
                  <strong>Get your own AI tutor</strong>
                  <p>Premium gives you a personal tutor and more AI help on every question.</p>
                  <RdLink to={pathForView('upgrade')} onGo={close}>
                    Explore Premium <RdIcon name="arrow" size={16} />
                  </RdLink>
                </>
              ) : (
                <>
                  <strong>Save your progress</strong>
                  <p>A free account keeps your scores, weak topics and streak, with 5 free AI explanations.</p>
                  <RdLink to={pathForView('signup')} onGo={close}>
                    Create free account <RdIcon name="arrow" size={16} />
                  </RdLink>
                </>
              )}
            </div>
          )}

          {signedIn ? (
            <button type="button" className="sidebar-signout" data-label="Sign out" onClick={onLogOut}>
              <RdIcon name="logout" size={17} />
              <span>Sign out</span>
            </button>
          ) : (
            stats && (
              <div className="sidebar-foot">
                <span className="online-dot" />
                <span>{stats.questions} past questions with answers</span>
              </div>
            )
          )}
        </aside>

        {menuOpen && <button type="button" aria-label="Close menu" className="menu-overlay" onClick={close} />}
      </div>

      {/* The page. Redesigned sections wrap themselves in .rd; everything else keeps its own look. */}
      <main className={`rd-main${rail}`}>{children}</main>

      <div className="rd">
        {/* Classroom has its own AI teacher (and its own send button where this would sit). */}
        {activeView !== 'classroom' && (
        <button
          type="button"
          aria-label="Ask i-Tutor AI"
          aria-expanded={isTutorOpen}
          className="ai-button"
          onClick={onToggleTutor}
        >
          <span>
            <RdIcon name="sparkle" size={21} />
          </span>
          <strong>Ask i-Tutor AI</strong>
        </button>
        )}

        <nav className="mobile-nav" aria-label="Main" style={{ gridTemplateColumns: `repeat(${phoneTabs.length}, 1fr)` }}>
          {phoneTabs.map((item) => (
            <RdLink key={item.label} to={item.to} className={isActive(item) ? 'active' : ''} aria-current={isActive(item) ? 'page' : undefined}>
              <RdIcon name={item.icon} size={20} />
              <span>{item.short}</span>
            </RdLink>
          ))}
        </nav>
      </div>
    </div>
  );
};
