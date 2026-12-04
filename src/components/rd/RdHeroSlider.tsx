import React, { useEffect, useRef, useState } from 'react';
import type { ExamInfo } from '../../lib/exams';
import type { SiteStats } from '../../lib/site-stats';
import { pathForView } from '../../lib/router';
import type { BlockData } from '../../cms/types';
import { bool, image as readImage, imageStyle, isExternal, items, link, mediaSrc, safeHref, str, useCmsEnv } from '../../cms/read';
import { RdIcon, RdLink, goToPath } from './RdIcon';

/* The homepage hero: a few slides, one per thing i-Tutor does, each a real
   photo from the site with one plain sentence and one clear action. It moves
   on by itself every 7 seconds, stops while the mouse or keyboard is on it,
   and doesn't move at all for people who've asked for less motion. */

interface Slide {
  id: string;
  /** The tab under the slides. */
  tab: string;
  title: string;
  text: string;
  photo: { src: string; alt: string; position?: string; style?: React.CSSProperties };
  action: { label: string; go: () => void };
  more?: { label: string; to: string };
}

interface Props {
  signedIn: boolean;
  stats: SiteStats | null;
  exams: ExamInfo[];
  /** The homepage photo set in /cms (the live site's). */
  heroPhoto: { src: string; alt: string; style?: React.CSSProperties };
  /** The slides added in /cms (Hero block → "Homepage slider: your slides"). */
  extra?: unknown;
  onPractise: (exam?: string) => void;
}

const EVERY = 7000;

export const RdHeroSlider: React.FC<Props> = ({ signedIn, stats, exams, heroPhoto, extra, onPractise }) => {
  const { run } = useCmsEnv();
  // A CMS button: in-site pages without a reload, other sites in a new tab,
  // "action:…" (e.g. start a mock) through the app.
  const follow = (raw: string) => {
    const href = safeHref(raw);
    if (!href) return;
    if (href === 'action:cbt') return onPractise('UTME');
    if (href.startsWith('action:')) return run(href);
    if (isExternal(href)) return void window.open(href, '_blank', 'noopener');
    // "#news", or "/#news" while already on the homepage: scroll to it.
    const hash = href.startsWith('#') ? href.slice(1) : href.startsWith('/#') && window.location.pathname === '/' ? href.slice(2) : '';
    if (hash) return document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    goToPath(href);
  };
  const added = items(extra)
    .filter((d) => str(d.title).trim())
    .map((d: BlockData, i): Slide & { first: boolean } => {
      const im = readImage(d.image);
      const main = link(d.primary);
      const second = link(d.secondary);
      return {
        id: `cms-${i}`,
        tab: str(d.tab).trim() || str(d.title).split(' ').slice(0, 2).join(' '),
        title: str(d.title).trim(),
        text: str(d.lead).trim(),
        photo: { src: im.src ? mediaSrc(im.src) : mediaSrc('/images/cbt-lab-rows.jpg'), alt: im.alt, style: imageStyle(im) },
        action: { label: main.label || 'Find out more', go: () => follow(main.href) },
        ...(second.label && second.href ? { more: { label: second.label, to: second.href } } : {}),
        first: bool(d.first),
      };
    });
  const on = (id: string) => exams.some((e) => e.id === id && e.enabled);
  const known = (v?: string) => v && v !== '—' && v !== '0';
  const questions = known(stats?.questions) ? stats!.questions : '';
  const years = known(stats?.jambYears) ? stats!.jambYears : '';
  const schools = known(stats?.schools) ? stats!.schools : '';

  const builtIn: Slide[] = [
    {
      id: 'jamb',
      tab: 'JAMB CBT',
      title: 'JAMB past questions, timed like the real exam.',
      text: `${questions ? `${questions} questions` : 'Real past questions'}${years ? ` from ${years}` : ''}. Sit a full mock on the clock, then see where every mark went.`,
      photo: { ...heroPhoto, position: '50% 30%' },
      action: { label: signedIn ? 'Start a mock exam' : 'Start a free mock exam', go: () => onPractise('UTME') },
      more: { label: 'Browse past questions', to: pathForView('syllabus') },
    },
    ...(on('Post-UTME')
      ? [
          {
            id: 'post-utme',
            tab: 'Post-UTME',
            title: 'Your school’s Post‑UTME, in one place.',
            text: `Past screening questions${schools ? ` from ${schools} ${schools === '1' ? 'university' : 'universities'}` : ' by university'}, with timed practice for the school you chose.`,
            photo: { src: mediaSrc('/images/students-at-terminals.jpg'), alt: 'Students working at computers in a school CBT lab', position: '50% 40%' },
            action: { label: 'Find my school', go: () => onPractise('Post-UTME') },
          },
        ]
      : []),
    {
      id: 'tutor',
      tab: 'Explanations',
      title: 'Got it wrong? See why, step by step.',
      text: 'Every question has a worked answer. Still stuck? Ask the AI tutor to explain it another way.',
      photo: { src: mediaSrc('/images/tutor-session.jpg'), alt: 'A teacher helping students at a computer', position: '50% 35%' },
      action: { label: 'Try a question', go: () => document.getElementById('sample')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) },
    },
    ...(on('WAEC') || on('NECO')
      ? [
          {
            id: 'school-cert',
            tab: [on('WAEC') && 'WAEC', on('NECO') && 'NECO'].filter(Boolean).join(' & '),
            title: `${[on('WAEC') && 'WAEC', on('NECO') && 'NECO'].filter(Boolean).join(' and ')} practice, subject by subject.`,
            text: 'Objective questions for your final school exams, sorted by subject and year.',
            photo: { src: mediaSrc('/images/cbt-lab-rows.jpg'), alt: 'Rows of students sitting at desktop computers', position: '50% 50%' },
            action: { label: 'Start practising', go: () => onPractise(on('WAEC') ? 'WAEC' : 'NECO') },
          },
        ]
      : []),
  ];
  const slides: Slide[] = [...added.filter((a) => a.first), ...builtIn, ...added.filter((a) => !a.first)];

  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const [still] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const count = slides.length;
  const current = Math.min(at, count - 1);

  // A hidden tab doesn't move on: it waits another round instead.
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (held || still || count < 2) return;
    const t = window.setTimeout(() => {
      if (document.visibilityState === 'visible') setAt((i) => (i + 1) % count);
      else setRound((r) => r + 1);
    }, EVERY);
    return () => window.clearTimeout(t);
  }, [at, round, held, still, count]);

  // Swipe on phones.
  const touch = useRef<number | null>(null);
  const onTouchEnd = (x: number) => {
    if (touch.current === null) return;
    const dx = x - touch.current;
    touch.current = null;
    if (Math.abs(dx) < 40) return;
    setAt((i) => (i + (dx < 0 ? 1 : count - 1)) % count);
  };

  return (
    <section
      className={`rd-hero${held || still ? ' is-held' : ''}`}
      aria-roledescription="carousel"
      aria-label="What i-Tutor does"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setHeld(false)}
      onTouchStart={(e) => (touch.current = e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => onTouchEnd(e.changedTouches[0]?.clientX ?? 0)}
    >
      {slides.map((s, i) => (
        <div
          key={s.id}
          className={`rd-hero__slide${i === current ? ' is-on' : ''}`}
          role="group"
          aria-roledescription="slide"
          aria-label={`${i + 1} of ${count}: ${s.tab}`}
          aria-hidden={i !== current}
          inert={i !== current}
        >
          <img
            className="rd-hero__photo"
            src={s.photo.src}
            alt={s.photo.alt}
            style={{ objectPosition: s.photo.position, ...s.photo.style }}
            width={1600}
            height={900}
            loading={i === 0 ? 'eager' : 'lazy'}
            fetchPriority={i === 0 ? 'high' : 'low'}
          />
          <div className="rd-hero__copy">
            {i === 0 ? <h1>{s.title}</h1> : <h2>{s.title}</h2>}
            <p>{s.text}</p>
            <div className="rd-hero__actions">
              <button type="button" className="rd-hero__go" onClick={s.action.go}>
                {s.action.label} <RdIcon name="arrow" size={18} />
              </button>
              {s.more &&
                (isExternal(s.more.to) ? (
                  <a className="rd-hero__more" href={s.more.to} target="_blank" rel="noreferrer noopener">
                    {s.more.label}
                  </a>
                ) : (
                  <RdLink className="rd-hero__more" to={safeHref(s.more.to) || '/'}>
                    {s.more.label}
                  </RdLink>
                ))}
            </div>
          </div>
        </div>
      ))}

      {count > 1 && (
        <div className="rd-hero__tabs" role="tablist" aria-label="Choose a slide">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={i === current}
              className={i === current ? 'is-on' : ''}
              onClick={() => setAt(i)}
            >
              <span className="rd-hero__bar" aria-hidden>
                <i key={i === current ? `run-${at}` : 'idle'} style={{ animationDuration: `${EVERY}ms` }} />
              </span>
              {s.tab}
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
