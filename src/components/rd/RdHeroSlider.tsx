import React, { useEffect, useRef, useState } from 'react';
import type { ExamInfo } from '../../lib/exams';
import type { SiteStats } from '../../lib/site-stats';
import type { BlockData } from '../../cms/types';
import { image as readImage, imageStyle, isExternal, items, link, mediaSrc, safeHref, str, useCmsEnv } from '../../cms/read';
import { RdIcon, goToPath } from './RdIcon';

/* The homepage hero: a few slides, one per thing i-Tutor does, each a real
   photo with one plain sentence and one clear action. Every slide is edited
   in /cms → Homepage → Hero (see homeSlides for the starting set). It moves
   on by itself every 7 seconds, stops while the mouse or keyboard is on it,
   and doesn't move at all for people who've asked for less motion. */

interface Props {
  signedIn: boolean;
  stats: SiteStats | null;
  exams: ExamInfo[];
  /** The Hero block's data (slides already filled in by homeSlides). */
  data: BlockData;
  onPractise: (exam?: string) => void;
}

const EVERY = 7000;

/** Live numbers in a slide's text; a gap (not "—") while they load or are unknown. */
const fill = (text: string, stats: SiteStats | null) =>
  text
    .replace(/\{(questions|jambYears|years|subjects|exams|examNames|schools|students)\}/g, (_, k: keyof SiteStats) => {
      const v = stats?.[k];
      return v && v !== '—' && v !== '0' ? v : '';
    })
    // "from  universities" → "from universities" when a number is missing.
    .replace(/ {2,}/g, ' ')
    .replace(/ ([.,])/g, '$1')
    .trim();

export const RdHeroSlider: React.FC<Props> = ({ signedIn, stats, exams, data, onPractise }) => {
  const { run, editing } = useCmsEnv();
  const on = (id: string) => exams.some((e) => e.id === id && e.enabled);
  const shows = (when: string) =>
    !when || when === 'always' ? true : when === 'school' ? on('WAEC') || on('NECO') : on(when);

  // A button: start practice, scroll on the homepage, other pages without a
  // reload, other sites in a new tab. Nothing happens inside the editor.
  const follow = (raw: string) => {
    if (editing) return;
    const href = safeHref(raw);
    if (!href) return;
    if (href === 'action:cbt') return onPractise('UTME');
    if (href.startsWith('action:practise:')) return onPractise(href.slice('action:practise:'.length));
    if (href.startsWith('action:')) return run(href);
    if (isExternal(href)) return void window.open(href, '_blank', 'noopener');
    const hash = href.startsWith('#') ? href.slice(1) : href.startsWith('/#') && window.location.pathname === '/' ? href.slice(2) : '';
    if (hash) {
      const to = document.getElementById(hash);
      // The section is switched off in /cms: start practice instead of doing nothing.
      return to ? to.scrollIntoView({ behavior: 'smooth', block: 'start' }) : onPractise('UTME');
    }
    goToPath(href);
  };

  const slides = items(data.slides)
    .filter((d) => str(d.title).trim() && d.off !== true && shows(str(d.when)))
    .map((d, i) => {
      const im = readImage(d.image);
      const main = link(d.primary);
      const second = link(d.secondary);
      // "Start a free mock exam" reads oddly to someone already signed in.
      const label = signedIn && main.href === 'action:cbt' ? main.label.replace(/\bfree\s+/i, '') : main.label;
      return {
        id: `s${i}`,
        tab: str(d.tab).trim() || str(d.title).split(' ').slice(0, 2).join(' '),
        title: str(d.title).trim(),
        text: fill(str(d.lead), stats),
        photo: { src: mediaSrc(im.src || '/images/cbt-lab-rows.jpg'), alt: im.alt, style: { objectPosition: '50% 35%', ...imageStyle(im) } },
        action: main.label ? { label, href: main.href } : null,
        more: second.label && second.href ? second : null,
      };
    });

  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const [still] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const count = slides.length;
  const current = Math.min(at, Math.max(0, count - 1));
  const paused = held || still || editing;

  // A hidden tab doesn't move on: it waits another round instead.
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (paused || count < 2) return;
    const t = window.setTimeout(() => {
      if (document.visibilityState === 'visible') setAt((i) => (i + 1) % count);
      else setRound((r) => r + 1);
    }, EVERY);
    return () => window.clearTimeout(t);
  }, [at, round, paused, count]);

  // Swipe on phones.
  const touch = useRef<number | null>(null);
  const onTouchEnd = (x: number) => {
    if (touch.current === null) return;
    const dx = x - touch.current;
    touch.current = null;
    if (Math.abs(dx) < 40 || count < 2) return;
    setAt((i) => (i + (dx < 0 ? 1 : count - 1)) % count);
  };

  if (!count) return editing ? <p className="cms-missing">The slider has no slides switched on. Add or switch on a slide.</p> : null;

  return (
    <section
      className={`rd-hero${paused ? ' is-held' : ''}`}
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
            style={s.photo.style}
            width={1600}
            height={900}
            loading={i === 0 ? 'eager' : 'lazy'}
            fetchPriority={i === 0 ? 'high' : 'low'}
          />
          <div className="rd-hero__copy">
            {i === 0 ? <h1>{s.title}</h1> : <h2>{s.title}</h2>}
            {s.text && <p>{s.text}</p>}
            {(s.action || s.more) && (
              <div className="rd-hero__actions">
                {s.action && (
                  <button type="button" className="rd-hero__go" onClick={() => follow(s.action!.href)}>
                    {s.action.label} <RdIcon name="arrow" size={18} />
                  </button>
                )}
                {s.more && (
                  <a
                    className="rd-hero__more"
                    href={safeHref(s.more.href).startsWith('action:') ? '#' : safeHref(s.more.href) || '/'}
                    {...(isExternal(s.more.href) ? { target: '_blank', rel: 'noreferrer noopener' } : {})}
                    onClick={(e) => {
                      // Other sites open normally in a new tab; everything else through follow().
                      if (isExternal(s.more!.href) && !editing) return;
                      e.preventDefault();
                      follow(s.more!.href);
                    }}
                  >
                    {s.more.label}
                  </a>
                )}
              </div>
            )}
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
              onClick={(e) => {
                e.stopPropagation();
                setAt(i);
              }}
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
