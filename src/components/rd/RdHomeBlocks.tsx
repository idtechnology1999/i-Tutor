import React, { createContext, useContext, useState } from 'react';
import type { BlockData, CmsBlock } from '../../cms/types';
import { image as readImage, items, mediaSrc, str, useCmsEnv } from '../../cms/read';
import { CMS_SUBJECTS, useCms, usePaperIndex } from '../../lib/cms';
import { useExams } from '../../lib/exams';
import type { ExamInfo } from '../../lib/exams';
import { useSiteStats } from '../../lib/site-stats';
import { pathForView, slugify } from '../../lib/router';
import type { NewsItem } from '../../data/news';
import { RdHeroSlider } from './RdHeroSlider';
import { RdIcon, RdLink } from './RdIcon';

/* The new homepage's own sections, as /cms blocks. On the homepage (the live
   page and its editor) these block types are drawn by the new design, in the
   order and with the on/off switches set in /cms:
     hero     → the slider (every slide edited in /cms)
     exams    → "Pick your exam" (a block of its own)
     subjects → "Past questions by subject" (a block of its own)
     news     → "Exam news"
     stats    → nothing (the slider and cards show the real numbers)
   Every other block keeps its own look (restyled in redesign-site.css). */

export interface RdHomeEnv {
  signedIn: boolean;
  /** Start practising (a visitor is asked to sign up first). */
  practise: (exam?: string) => void;
  openNews: (item: NewsItem) => void;
}

/** Set only on the homepage: there the blocks above use the new design. */
export const RdHomeContext = createContext<RdHomeEnv | null>(null);

const useHome = (): RdHomeEnv => {
  const home = useContext(RdHomeContext);
  const { run } = useCmsEnv();
  return home ?? { signedIn: false, practise: () => run('action:cbt'), openNews: () => undefined };
};

/* ------------------------------------------------------------ The slides */

/** The slides the homepage started with; the admin edits them from here. */
const startingSlides = (photo: unknown): BlockData[] => {
  const p = readImage(photo);
  return [
    {
      tab: 'JAMB CBT',
      title: 'JAMB past questions, timed like the real exam.',
      lead: '{questions} questions from {jambYears}. Sit a full mock on the clock, then see where every mark went.',
      image: p.src ? { focus: '50% 30%', ...p } : { src: '/images/student-cbt-focus.jpg', alt: 'A secondary-school student working at a computer in a school CBT lab', focus: '50% 30%' },
      primary: { label: 'Start a free mock exam', href: 'action:cbt' },
      secondary: { label: 'Browse past questions', href: '/syllabus' },
      when: 'always',
      off: false,
    },
    {
      tab: 'Post-UTME',
      title: 'Your school’s Post‑UTME, in one place.',
      lead: 'Past screening questions from {schools} universities, with timed practice for the school you chose.',
      image: { src: '/images/students-at-terminals.jpg', alt: 'Students working at computers in a school CBT lab', focus: '50% 40%' },
      primary: { label: 'Find my school', href: 'action:practise:Post-UTME' },
      secondary: { label: '', href: '' },
      when: 'Post-UTME',
      off: false,
    },
    {
      tab: 'Explanations',
      title: 'Got it wrong? See why, step by step.',
      lead: 'Every question has a worked answer. Still stuck? Ask the AI tutor to explain it another way.',
      image: { src: '/images/tutor-session.jpg', alt: 'A teacher helping students at a computer', focus: '50% 35%' },
      primary: { label: 'Try a question', href: '#sample' },
      secondary: { label: '', href: '' },
      when: 'always',
      off: false,
    },
    {
      tab: 'WAEC & NECO',
      title: 'WAEC and NECO practice, subject by subject.',
      lead: 'Objective questions for your final school exams, sorted by subject and year.',
      image: { src: '/images/cbt-lab-rows.jpg', alt: 'Rows of students sitting at desktop computers', focus: '50% 50%' },
      primary: { label: 'Start practising', href: 'action:practise:WAEC' },
      secondary: { label: '', href: '' },
      when: 'school',
      off: false,
    },
  ];
};

/** A homepage Hero saved before every slide was editable: the starting slides
    plus the admin's own (those marked "first" go in front), all editable now. */
const withSlides = (data: BlockData): BlockData => {
  if (data.slidesV2 === true) return data;
  const own = items(data.slides)
    .filter((d) => str(d.title).trim())
    .map(({ first, ...d }) => ({ when: 'always', off: false, ...d, _first: first === true }));
  const front = own.filter((d) => d._first).map(({ _first, ...d }) => d);
  const back = own.filter((d) => !d._first).map(({ _first, ...d }) => d);
  return { ...data, slides: [...front, ...startingSlides(data.image), ...back], slidesV2: true };
};

const REVIEWS_BLOCK: CmsBlock = { id: 'home-reviews', type: 'reviews', data: { kicker: 'Student reviews', title: 'What students say about *i-Tutor.*', body: '' } };

/**
 * The homepage's blocks as the new design reads them. A page saved before the
 * new sections were blocks is laid out the way the new homepage first looked:
 * slider, "Pick your exam", "Past questions by subject", "Exam news" (its old
 * switch was for the old news section), then the rest in the saved order.
 * The Hero's slides are filled in and "Student reviews" added before pricing.
 * The editor starts from the same list and saves it with the page.
 */
export const homeBlocks = (blocks: CmsBlock[]): CmsBlock[] => {
  let out = blocks.map((b) => (b.type === 'hero' ? { ...b, data: withSlides(b.data) } : b));
  if (!out.some((b) => b.type === 'exams' || b.type === 'subjects')) {
    const news = out.find((b) => b.type === 'news');
    const rest = out.filter((b) => b.type !== 'news');
    const at = rest.findIndex((b) => b.type === 'hero') + 1;
    out = [
      ...rest.slice(0, at),
      { id: 'home-exams', type: 'exams', data: {} },
      { id: 'home-subjects', type: 'subjects', data: {} },
      news ? { ...news, hidden: false } : { id: 'home-news', type: 'news', data: {} },
      ...rest.slice(at),
    ];
  }
  if (!out.some((b) => b.type === 'reviews')) {
    const at = out.findIndex((b) => b.type === 'pricing' || b.type === 'faq');
    out = at < 0 ? [...out, REVIEWS_BLOCK] : [...out.slice(0, at), REVIEWS_BLOCK, ...out.slice(at)];
  }
  return out;
};

/* -------------------------------------------------------------- Sections */

const HeroSection: React.FC<{ d: BlockData }> = ({ d }) => {
  const { signedIn, practise } = useHome();
  const stats = useSiteStats();
  const exams = useExams();
  return <RdHeroSlider signedIn={signedIn} stats={stats} exams={exams} data={withSlides(d)} onPractise={practise} />;
};

const EXAM_ORDER = ['UTME', 'WAEC', 'NECO', 'Post-UTME'];
const EXAM_LOGO: Record<string, string> = { UTME: 'jamb', WAEC: 'waec', NECO: 'neco' };
const EXAM_NOTE: Record<string, string> = { UTME: 'UTME past questions', WAEC: 'WASSCE practice', NECO: 'SSCE practice', 'Post-UTME': 'School screening' };

const ExamsSection: React.FC = () => {
  const { practise } = useHome();
  const exams = useExams();
  // The four exam cards: on (Admin → Settings → Exams) opens it; off says "Soon".
  const cards = EXAM_ORDER.map((id) => exams.find((e) => e.id === id)).filter((e): e is ExamInfo => !!e);
  return (
    <section className="section-block exam-section">
      <div className="section-heading">
        <div>
          <h2>Pick your exam</h2>
        </div>
        {cards.some((e) => !e.enabled) && <span className="section-note">More exams are coming soon</span>}
      </div>
      <div className="exam-grid">
        {cards.map((exam, index) => (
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
  );
};

const TONES = ['orange', 'teal', 'blue', 'purple', 'green', 'yellow', 'rose', 'cyan'];
const subjectCode = (s: string) => (s === 'Mathematics' ? 'x²' : s.slice(0, 2));
const subjectName = (s: string) => (s === 'English' ? 'Use of English' : s);

const SubjectsSection: React.FC = () => {
  const { practise } = useHome();
  const exams = useExams();
  const papers = usePaperIndex();
  // JAMB subjects that have published questions, most questions first.
  const jamb = exams.find((e) => e.kind === 'jamb' && e.enabled);
  const perSubject = new Map<string, number>();
  for (const p of papers ?? []) if (p.exam === (jamb?.id ?? 'UTME')) perSubject.set(p.subject, (perSubject.get(p.subject) ?? 0) + p.count);
  const subjects = (perSubject.size ? [...perSubject.keys()].sort((a, b) => (perSubject.get(b) ?? 0) - (perSubject.get(a) ?? 0)) : CMS_SUBJECTS).slice(0, 8);
  const subjectHref = (s: string) => `/past-questions/${slugify(jamb?.label ?? 'JAMB')}/${slugify(s)}`;
  return (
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
  );
};

const NEWS_TONE: Record<string, string> = { Admissions: 'blue', 'Exam tips': 'orange', 'i-Tutor update': 'teal' };
const ago = (iso: string) => {
  const days = Math.round((Date.now() - new Date(`${iso}T12:00:00`).getTime()) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const NewsSection: React.FC = () => {
  const { openNews } = useHome();
  const { editing } = useCmsEnv();
  const { news } = useCms();
  const [all, setAll] = useState(false);
  const published = news.filter((n) => n.status === 'published');
  if (!published.length) return editing ? <p className="cms-missing">No published news yet: publish a story in Admin → News and it shows here.</p> : null;
  const shown = all ? published : published.slice(0, 3);
  return (
    <section className="section-block news-section" id="news">
      <div className="section-heading compact">
        <div>
          <h2>Exam news</h2>
        </div>
        {published.length > 3 && (
          <button type="button" className="view-link" onClick={() => setAll((v) => !v)}>
            {all ? 'Show fewer' : 'See all news'} <RdIcon name="arrow" size={16} />
          </button>
        )}
      </div>
      <div className="news-grid">
        {shown.map((item) => (
          <button type="button" className="rd-news-card" key={item.id} onClick={() => openNews(item)}>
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
  );
};

const StatsNote: React.FC = () => {
  const { editing } = useCmsEnv();
  return editing ? <p className="cms-missing">Numbers strip: not shown on the new homepage. You can delete this block.</p> : null;
};

/** The new design's version of a block, on the homepage. */
export const HOME_RENDERERS: Record<string, React.FC<{ d: BlockData }>> = {
  hero: HeroSection,
  exams: ExamsSection,
  subjects: SubjectsSection,
  news: NewsSection,
  stats: StatsNote,
};

/** Drawn by the new design everywhere (it has no older look). */
export const NEW_ONLY = new Set(['exams', 'subjects']);
