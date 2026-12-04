import React, { useEffect, useState } from 'react';
import { BlockList } from '../../cms/render';
import type { CmsBlock } from '../../cms/types';
import { HOME_BLOCKS } from '../../cms/home';
import { usePublicPage } from '../../cms/usePage';
import { HOME_SLUG } from '../../services/pages';
import { CMS_SUBJECTS, useCms, usePaperIndex } from '../../lib/cms';
import { useExams } from '../../lib/exams';
import type { ExamInfo } from '../../lib/exams';
import { useSiteStats } from '../../lib/site-stats';
import { pathForView, slugify } from '../../lib/router';
import { image as readImage, imageStyle, mediaSrc } from '../../cms/read';
import type { NewsItem } from '../../data/news';
import { NewsReader } from '../web/NewsSection';
import { SiteFooter } from '../web/SiteFooter';
import { CourseFinder } from '../web/CourseFinder';
import { FINDER_NEVER } from '../web/HomePageView';
import { RdHeroSlider } from './RdHeroSlider';
import { RdIcon, RdLink, goToPath } from './RdIcon';

/* The redesigned homepage (prototype: the guest dashboard). Every number,
   exam, subject and news item on it is real. Below it, the homepage sections
   the redesign doesn't cover (features, pricing, team, FAQ, reviews…) keep
   their existing design and stay editable in /cms → Homepage. */

interface Props {
  signedIn: boolean;
  /** Start practising: the dashboard for a student; sign-up or log-in for a visitor. */
  onPractise: (exam?: string) => void;
}

/** Covered by the new design above, so left out of the CMS sections below. */
const REPLACED: ReadonlySet<CmsBlock['type']> = new Set(['hero', 'showcase', 'stats', 'news']);
const REVIEWS_BLOCK: CmsBlock = { id: 'home-reviews', type: 'reviews', data: { kicker: 'Student reviews', title: 'What students say about *i-Tutor.*', body: '' } };
const withReviews = (blocks: CmsBlock[]): CmsBlock[] => {
  if (blocks.some((b) => b.type === 'reviews')) return blocks;
  const at = blocks.findIndex((b) => b.type === 'pricing' || b.type === 'faq');
  return at < 0 ? [...blocks, REVIEWS_BLOCK] : [...blocks.slice(0, at), REVIEWS_BLOCK, ...blocks.slice(at)];
};

const EXAM_ORDER = ['UTME', 'WAEC', 'NECO', 'Post-UTME'];
const EXAM_LOGO: Record<string, string> = { UTME: 'jamb', WAEC: 'waec', NECO: 'neco' };
const EXAM_NOTE: Record<string, string> = { UTME: 'UTME past questions', WAEC: 'WASSCE practice', NECO: 'SSCE practice', 'Post-UTME': 'School screening' };
const TONES = ['orange', 'teal', 'blue', 'purple', 'green', 'yellow', 'rose', 'cyan'];
const NEWS_TONE: Record<string, string> = { Admissions: 'blue', 'Exam tips': 'orange', 'i-Tutor update': 'teal' };

const subjectCode = (s: string) => (s === 'Mathematics' ? 'x²' : s.slice(0, 2));
const subjectName = (s: string) => (s === 'English' ? 'Use of English' : s);

const ago = (iso: string) => {
  const days = Math.round((Date.now() - new Date(`${iso}T12:00:00`).getTime()) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const SEEN_THIS_VISIT = 'itutor-course-finder-visit';
const finderDue = () => {
  try {
    return window.localStorage.getItem(FINDER_NEVER) !== '1' && window.sessionStorage.getItem(SEEN_THIS_VISIT) !== '1';
  } catch {
    return true;
  }
};

export const RdHome: React.FC<Props> = ({ signedIn, onPractise }) => {
  const stats = useSiteStats();
  const exams = useExams();
  const papers = usePaperIndex();
  const { news } = useCms();
  const page = usePublicPage(HOME_SLUG);
  const [prompt, setPrompt] = useState<{ exam?: string } | null>(null);
  const [reading, setReading] = useState<NewsItem | null>(null);
  const [allNews, setAllNews] = useState(false);
  const [finder, setFinder] = useState(false);

  // The course finder pops up a few seconds in, once per visit (as before),
  // but never on top of something the visitor has open (a news story, a menu…).
  useEffect(() => {
    if (signedIn || !finderDue()) return;
    let t = 0;
    const show = () => {
      if (document.querySelector('[aria-modal="true"], [role="dialog"]')) {
        t = window.setTimeout(show, 3000);
        return;
      }
      setFinder(true);
      try {
        window.sessionStorage.setItem(SEEN_THIS_VISIT, '1');
      } catch {
        /* ignore */
      }
    };
    t = window.setTimeout(show, 5000);
    return () => window.clearTimeout(t);
  }, [signedIn]);

  useEffect(() => {
    if (!prompt) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPrompt(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prompt]);

  const practise = (exam?: string) => (signedIn ? onPractise(exam) : setPrompt({ exam }));

  // The four exam cards: on (Admin → Settings → Exams) opens it; off says "Soon".
  const examCards = EXAM_ORDER.map((id) => exams.find((e) => e.id === id)).filter((e): e is ExamInfo => !!e);

  // JAMB subjects that have published questions, most questions first.
  const jamb = exams.find((e) => e.kind === 'jamb' && e.enabled);
  const perSubject = new Map<string, number>();
  for (const p of papers ?? []) if (p.exam === (jamb?.id ?? 'UTME')) perSubject.set(p.subject, (perSubject.get(p.subject) ?? 0) + p.count);
  const subjects = (perSubject.size ? [...perSubject.keys()].sort((a, b) => (perSubject.get(b) ?? 0) - (perSubject.get(a) ?? 0)) : CMS_SUBJECTS).slice(0, 8);
  const subjectHref = (s: string) => `/past-questions/${slugify(jamb?.label ?? 'JAMB')}/${slugify(s)}`;

  const published = news.filter((n) => n.status === 'published');
  const shownNews = allNews ? published : published.slice(0, 3);

  const saved = page.status === 'ready' ? page.page.blocks : HOME_BLOCKS;
  // The hero photo is the one set for the homepage in /cms (the live site's),
  // so the two never differ. Until the page loads: the live site's photo.
  const heroImage = readImage(page.status === 'ready' ? page.page.blocks.find((b) => b.type === 'hero')?.data.image : undefined);
  const heroSrc = heroImage.src ? mediaSrc(heroImage.src) : '/images/student-cbt-focus.jpg';
  const heroAlt = heroImage.src ? heroImage.alt : 'A secondary-school student working at a computer in a school CBT lab';
  const rest = withReviews(saved).filter((b) => !REPLACED.has(b.type));

  return (
    <>
      <div className="rd rd-home">
      {!signedIn && (
        <section className="guest-note">
          <div>
            <span className="guest-icon">
              <RdIcon name="lock" size={16} />
            </span>
            <p>
              <strong>You’re exploring as a guest.</strong> Create a free account to save your progress and see your results.
            </p>
          </div>
          <RdLink to={pathForView('signup')} className="rd-guest-cta">
            Create free account <RdIcon name="arrow" size={16} />
          </RdLink>
        </section>
      )}

      <RdHeroSlider
        signedIn={signedIn}
        stats={stats}
        exams={exams}
        heroPhoto={{ src: heroSrc, alt: heroAlt, style: heroImage.src ? imageStyle(heroImage) : undefined }}
        extra={page.status === 'ready' ? page.page.blocks.find((b) => b.type === 'hero')?.data.slides : undefined}
        onPractise={practise}
      />

      <section className="section-block exam-section">
        <div className="section-heading">
          <div>
            <h2>Pick your exam</h2>
          </div>
          {examCards.some((e) => !e.enabled) && <span className="section-note">More exams are coming soon</span>}
        </div>

        <div className="exam-grid">
          {examCards.map((exam, index) => (
            <button
              type="button"
              key={exam.id}
              className={`exam-card ${EXAM_LOGO[exam.id] ? `ex-${EXAM_LOGO[exam.id]}` : 'post-utme'}`}
              onClick={() => (exam.enabled ? practise(exam.id) : undefined)}
              aria-disabled={!exam.enabled || undefined}
            >
              {index === 0 && exam.enabled && <span className="exam-badge">Most popular</span>}
              <span className={`exam-logo${EXAM_LOGO[exam.id] ? '' : ' post-utme-logo'}`}>
                {EXAM_LOGO[exam.id] ? <img alt={`${exam.label} logo`} src={`/images/exams/${EXAM_LOGO[exam.id]}.png`} /> : <RdIcon name="school" size={25} />}
              </span>
              <span className="exam-copy">
                <strong>{exam.id === 'Post-UTME' ? 'Post-UTME' : `${exam.label} CBT`}</strong>
                <small>{EXAM_NOTE[exam.id] ?? exam.name}</small>
              </span>
              {exam.enabled ? (
                <span className="round-arrow">
                  <RdIcon name="arrow" size={18} />
                </span>
              ) : (
                <span className="soon">Soon</span>
              )}
            </button>
          ))}
        </div>
      </section>

      <section className="content-grid">
        <div className="section-block subjects-panel">
          <div className="section-heading compact">
            <div>
              <h2>Past questions by subject</h2>
            </div>
            <RdLink className="view-link" to={pathForView('syllabus')}>
              View all <RdIcon name="chevron" size={15} />
            </RdLink>
          </div>
          <div className="subject-grid">
            {subjects.map((s, i) => (
              <RdLink to={subjectHref(s)} key={s}>
                <span className={`subject-icon ${TONES[i % TONES.length]}`}>{subjectCode(s)}</span>
                <span>{subjectName(s)}</span>
                <RdIcon name="chevron" size={15} />
              </RdLink>
            ))}
          </div>
        </div>

        <aside className="quick-panel">
          <h2>Got 10 minutes?</h2>
          <p>Answer a short set of timed questions and get your score straight away.</p>
          <div className="quick-stats">
            <span>
              <RdIcon name="clock" size={17} /> Timed
            </span>
            <span>
              <RdIcon name="chart" size={17} /> Instant score
            </span>
          </div>
          <button type="button" onClick={() => practise('UTME')}>
            Begin quick test <RdIcon name="arrow" size={18} />
          </button>
          <div className="quick-pattern" />
        </aside>
      </section>

      {published.length > 0 && (
        <section className="section-block news-section" id="news">
          <div className="section-heading compact">
            <div>
              <h2>Exam news</h2>
            </div>
            {published.length > 3 && (
              <button type="button" className="view-link" onClick={() => setAllNews((v) => !v)}>
                {allNews ? 'Show fewer' : 'See all news'} <RdIcon name="arrow" size={16} />
              </button>
            )}
          </div>
          <div className="news-grid">
            {shownNews.map((item) => (
              <button type="button" className="rd-news-card" key={item.id} onClick={() => setReading(item)}>
                <div className={`news-art ${NEWS_TONE[item.category] ?? 'teal'}`}>
                  {item.image ? <img src={mediaSrc(item.image)} alt="" loading="lazy" decoding="async" /> : <RdIcon name="news" size={26} />}
                </div>
                <div className="news-copy">
                  <span>{item.category}</span>
                  <h3>{item.title}</h3>
                  <small>
                    {ago(item.date)} · {item.readMinutes} min read
                  </small>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      </div>

      {/* The rest of the homepage: existing design, edited in /cms. */}
      {page.status !== 'loading' && rest.length > 0 && (
        <div className="lp rd-lp">
          <BlockList blocks={rest} />
        </div>
      )}
      <div className="lp rd-lp">
        <SiteFooter />
      </div>

      {reading && <NewsReader item={reading} onClose={() => setReading(null)} />}
      {finder && <CourseFinder onClose={() => setFinder(false)} startHref="/dashboard" />}

      {prompt && (
        <div className="rd">
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setPrompt(null)}>
          <section
            aria-labelledby="rd-login-title"
            aria-modal="true"
            className="login-modal"
            onMouseDown={(event) => event.stopPropagation()}
            role="dialog"
          >
            <button type="button" aria-label="Close" className="modal-close" onClick={() => setPrompt(null)}>
              <RdIcon name="close" size={19} />
            </button>
            <span className="modal-icon">
              <RdIcon name="sparkle" size={26} />
            </span>
            <h2 id="rd-login-title">Ready to start practising?</h2>
            <p>Log in or create a free account to save your answers, track your progress and get AI explanations.</p>
            <button type="button" className="primary-button modal-primary" onClick={() => goToPath(pathForView('signup'))}>
              Create free account <RdIcon name="arrow" size={18} />
            </button>
            <button type="button" className="modal-login" onClick={() => goToPath(pathForView('login'))}>
              I already have an account
            </button>
            <small>Free to start. No card needed.</small>
          </section>
        </div>
        </div>
      )}
    </>
  );
};
