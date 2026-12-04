import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Building2,
  ChartNoAxesColumnIncreasing,
  Check,
  CircleHelp,
  GraduationCap,
  Landmark,
  MessageSquareText,
} from 'lucide-react';
import { initMotion } from '../lib/motion';
import { allExams, examsKnown, isLiveExam, liveExamNames, useExams } from '../lib/exams';
import { useScrollProgress } from '../lib/ui';
import { CbtPreview, TutorPreview } from '../components/web/ProductPreviews';
import { ServiceSection } from '../components/web/ServiceSection';
import { NewsSection } from '../components/web/NewsSection';
import { ReviewsCarousel } from '../components/web/ReviewsCarousel';
import { PageBanner } from '../components/web/PageBanner';
import { SampleQuestion, ServiceVisual, TeamSection } from '../components/web/HomeWidgets';
import { BLOCK_DEFS } from './registry';
import { HOME_RENDERERS, NEW_ONLY, RdHomeContext } from '../components/rd/RdHomeBlocks';
import { bool, image, imageStyle, items, lines, link, mediaSrc, photoCredit, str, useCmsEnv } from './read';
import { nairaText, usePlanPrices } from '../services/plans';
import type { PlanPrices } from '../services/plans';
import { iconFor } from './icons';
import { Accent, CmsButton, Markdown } from './text';
import type { BlockData, CmsBlock } from './types';
import { fillStats, useSiteStats } from '../lib/site-stats';

/* How each block looks on the website. The site-section blocks are the
   homepage's own markup, so CMS pages match the rest of the site. */

type R = React.FC<{ d: BlockData; id?: string }>;

const arrow = <ArrowRight size={18} aria-hidden />;

/* Claims the site no longer makes. Pages saved in the page builder before they
   were dropped still hold them, so they're left out here:
   - offline study ("Works offline", "Does it work without data?"), which isn't offered;
   - "checked by two independent subject teachers": answers are worked out and
     explained, not reviewed by two teachers. */
const offlineClaim = (s: string) => /\boffline\b|without data|no connection/i.test(s);
const honestAnswer = (s: string) =>
  s
    // Name only the exams switched on in Admin → Settings → Exams.
    .replace(/From official JAMB, WAEC, NECO and institutional papers\./, () => `From real past ${liveExamNames() || 'JAMB'} papers.`)
    .replace(/JAMB, WAEC, NECO, GCE or Post-UTME — pick your exams/, 'Pick your exams')
    .replace(/Each one is transcribed, then checked by two independent subject teachers\./, 'Each one comes with its correct answer and an explanation of why.')
    .replace(
      /Transcribed from an official JAMB, WAEC, NECO or institutional paper and checked by two subject teachers before it goes live\./,
      'Taken from a real past JAMB paper, with the year shown, the correct answer and an explanation.',
    );
const PANELS = new Set(['mist', 'orange', 'orange-solid', 'ink']);

const Img: React.FC<{ v: unknown; className?: string; eager?: boolean; width?: number; height?: number }> = ({ v, className, eager, width, height }) => {
  const im = image(v);
  if (!im.src) return null;
  return (
    <img
      src={mediaSrc(im.src)}
      alt={im.alt}
      className={className}
      style={imageStyle(im)}
      width={width}
      height={height}
      loading={eager ? undefined : 'lazy'}
      fetchPriority={eager ? 'high' : undefined}
      decoding="async"
    />
  );
};

const Ticks: React.FC<{ v: unknown; className?: string }> = ({ v, className = 'lp-ticks' }) => {
  const list = lines(v);
  return list.length ? (
    <ul className={className}>
      {list.map((t, i) => (
        <li key={i}>
          <Check size={16} aria-hidden /> {t}
        </li>
      ))}
    </ul>
  ) : null;
};

/** The heading of a block: carved into the panel on panels, plain otherwise. */
const Head: React.FC<{ d: BlockData; panel: boolean; center?: boolean }> = ({ d, panel, center }) => {
  const k = str(d.kicker);
  const t = str(d.title);
  if (!k && !t) return null;
  const inner = (
    <>
      {k && <p className="lp-kicker">{k}</p>}
      {t && (
        <h2 className="lp-h2">
          <Accent text={t} />
        </h2>
      )}
    </>
  );
  if (panel) return <div className="lp-carve-head">{inner}</div>;
  return <header className={`lp-head cms-head${center ? ' lp-head--center' : ''}`}>{inner}</header>;
};

/** A section with one of the shared backgrounds. */
const Band: React.FC<{ bg: string; id?: string; className?: string; children: (panel: boolean) => React.ReactNode }> = ({
  bg,
  id,
  className = '',
  children,
}) => {
  if (PANELS.has(bg)) {
    return (
      <section className={`lp-section${bg === 'ink' ? ' lp-section--ink' : ''} ${className}`} id={id}>
        <div className={`lp-wrap lp-panel lp-panel--${bg}`}>
          <span className="lp-deco lp-deco--steps-b" aria-hidden />
          {children(true)}
        </div>
      </section>
    );
  }
  return (
    <section className={`lp-section${bg === 'tint' ? ' lp-section--tint' : ''} ${className}`} id={id}>
      <div className="lp-wrap">{children(false)}</div>
    </section>
  );
};

/* ------------------------------------------------------- Text & layout */

const BannerBlock: R = ({ d }) => {
  const im = image(d.image);
  const cta = link(d.cta);
  const cta2 = link(d.cta2);
  return (
    <div className="lp-hero cms-banner">
      <PageBanner
        image={mediaSrc(im.src || '/images/students-laptops.jpg')}
        imageAlt={im.alt}
        focus={im.focus}
        mirror={im.mirror}
        eyebrow={str(d.eyebrow) || undefined}
        title={<Accent text={str(d.title)} />}
        lead={str(d.lead) || undefined}
      >
        {(cta.label || cta2.label) && (
          <div className="lp-hero__actions cms-actions">
            <CmsButton link={cta} className="lp-btn lp-btn--primary" icon={arrow} />
            <CmsButton link={cta2} className="lp-btn lp-btn--quiet" />
          </div>
        )}
      </PageBanner>
    </div>
  );
};

const TextBlock: R = ({ d, id }) => {
  const center = str(d.align) === 'center';
  return (
    <Band bg={str(d.bg, 'plain')} id={id} className={center ? 'cms-center' : ''}>
      {(panel) => (
        <div className="cms-text">
          <Head d={d} panel={panel} center={center} />
          <Markdown text={str(d.body)} />
        </div>
      )}
    </Band>
  );
};

const SplitBlock: R = ({ d, id }) => (
  <Band bg={str(d.bg, 'plain')} id={id}>
    {(panel) => (
      <div className={`lp-split cms-split${bool(d.flip) ? ' is-flip' : ''}`}>
        <div className="lp-split__copy">
          <Head d={d} panel={panel} />
          {str(d.body) && <Markdown text={str(d.body)} className="lp-body" />}
          <Ticks v={d.ticks} />
          <CmsButton link={link(d.cta)} className="lp-btn lp-btn--primary" icon={arrow} />
        </div>
        <figure className="cms-split__media">
          <Img v={d.image} />
        </figure>
      </div>
    )}
  </Band>
);

const CardsBlock: R = ({ d, id }) => (
  <Band bg={str(d.bg, 'tint')} id={id}>
    {(panel) => (
      <>
        <Head d={d} panel={panel} />
        {str(d.body) && <p className="lp-body cms-intro">{str(d.body)}</p>}
        <ul className={`cms-cards cms-cards--${str(d.columns, '3')}`}>
          {items(d.items).map((c, i) => {
            const Icon = iconFor(c.icon);
            const pic = image(c.image);
            return (
              <li key={i} className="cms-card">
                {pic.src ? (
                  <Img v={c.image} className="cms-card__img" />
                ) : (
                  <span className="lp-feature__icon">
                    <Icon size={22} aria-hidden />
                  </span>
                )}
                <h3>{str(c.title)}</h3>
                {str(c.body) && <p>{str(c.body)}</p>}
                <CmsButton link={link(c.link)} className="lp-link" icon={<ArrowRight size={16} aria-hidden />} />
              </li>
            );
          })}
        </ul>
      </>
    )}
  </Band>
);

const ButtonsBlock: R = ({ d, id }) => (
  <section className="lp-section cms-buttons-band" id={id}>
    <div className={`lp-wrap lp-hero__actions cms-actions${str(d.align) === 'left' ? '' : ' is-center'}`}>
      <CmsButton link={link(d.primary)} className="lp-btn lp-btn--primary" icon={arrow} />
      <CmsButton link={link(d.secondary)} className="lp-btn lp-btn--outline" />
    </div>
  </section>
);

const SpacerBlock: R = ({ d, id }) => <div className={`cms-spacer is-${str(d.size, 'md')}`} id={id} aria-hidden />;

/* --------------------------------------------------------------- Media */

const ImageBlock: R = ({ d, id }) => {
  const size = str(d.size, 'wide');
  const caption = str(d.caption);
  return (
    <section className="lp-section cms-image-band" id={id}>
      <figure className={`cms-figure is-${size}`}>
        <Img v={d.image} />
        {caption && <figcaption>{caption}</figcaption>}
      </figure>
    </section>
  );
};

/** YouTube or Vimeo address → its privacy-friendly embed address. */
const embedUrl = (url: string) => {
  const yt = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/.exec(url);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vimeo = /vimeo\.com\/(?:video\/)?(\d+)/.exec(url);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return '';
};

const VideoBlock: R = ({ d, id }) => {
  const { editing } = useCmsEnv();
  const src = embedUrl(str(d.url));
  const caption = str(d.caption);
  if (!src) return editing ? <p className="cms-missing">Paste a YouTube or Vimeo link to show the video.</p> : null;
  return (
    <section className="lp-section cms-image-band" id={id}>
      <figure className="cms-figure is-wide">
        <div className="cms-video">
          <iframe
            src={src}
            title={caption || 'Video'}
            loading="lazy"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
          />
        </div>
        {caption && <figcaption>{caption}</figcaption>}
      </figure>
    </section>
  );
};

/* ------------------------------------------------------ Site sections */

const HeroBlock: R = ({ d, id }) => {
  const primary = link(d.primary);
  const secondary = link(d.secondary);
  const stats = useSiteStats();
  // Numbers on the photo must be live: a typed-in count ("2,400+ verified past
  // questions") would go stale or be wrong, so it shows the real count instead.
  const rawPill = str(d.pill);
  const typedNumber = /\d/.test(rawPill) && !/\{\w+\}/.test(rawPill);
  const pill = fillStats(typedNumber ? '{questions} past questions with answers' : rawPill, stats);
  return (
    <section className="lp-hero lp-hero--banner" id={id}>
      <div className="lp-banner">
        <div className="lp-banner__media" data-reveal="scale">
          <Img v={d.image} eager width={1280} height={960} />

          {/* Only live numbers ({questions}, {students}…): a typed-in figure
              like "268/400" would be invented, so it isn't shown. */}
          {bool(d.showStat) && /\{\w+\}/.test(str(d.statValue)) && (
            <div className="lp-carve-corner" aria-hidden>
              <span className="lp-hero__score-label">{fillStats(str(d.statLabel), stats)}</span>
              <span className="lp-hero__score-value">
                {fillStats(str(d.statValue), stats)}
                <small>{fillStats(str(d.statSuffix), stats)}</small>
              </span>
              <span className="lp-hero__score-delta">{fillStats(str(d.statDelta), stats)}</span>
            </div>
          )}

          <div className="lp-banner__join">
            {pill && <span className="lp-banner__pill">{pill}</span>}
            <div className="lp-banner__actions">
              <CmsButton link={secondary} className="lp-btn lp-banner__glass" />
              <CmsButton link={primary} className="lp-btn lp-btn--primary" icon={arrow} />
            </div>
          </div>
        </div>

        <div className="lp-banner__panel">
          {str(d.eyebrow) && (
            <div className="lp-carve-step">
              <span className="lp-carve-step__tag">
                <span className="lp-eyebrow__dot" aria-hidden />
                {str(d.eyebrow)}
              </span>
            </div>
          )}
          <h1 className="lp-hero__title" data-reveal data-reveal-delay={60}>
            <Accent text={str(d.title)} />
          </h1>
          {str(d.lead) && (
            <p className="lp-hero__lead" data-reveal data-reveal-delay={120}>
              {str(d.lead)}
            </p>
          )}
          {/* On phones the buttons can't sit on the photo, so they come here. */}
          <div className="lp-hero__actions lp-banner__mobile-cta">
            <CmsButton link={primary} className="lp-btn lp-btn--primary" icon={arrow} />
            <CmsButton link={secondary} className="lp-btn lp-btn--quiet" />
          </div>
        </div>
      </div>
    </section>
  );
};

const StatsBlock: R = ({ d, id }) => {
  // {questions}, {jambYears}… become real numbers from the question bank.
  const stats = useSiteStats();
  return (
    <section className="lp-proof" aria-label="At a glance" id={id}>
      <div className="lp-wrap lp-proof__grid">
        {items(d.items).map((s, i) => {
          const value = fillStats(str(s.value), stats);
          // "1,234" or "2,400+" counts up as it scrolls into view.
          const count = /^[\d,]+\+?$/.test(value) ? Number(value.replace(/[,+]/g, '')) : null;
          return (
            <div key={i}>
              {count ? (
                <b data-count={count} data-count-group="true" data-count-suffix={value.endsWith('+') ? '+' : ''}>
                  {value}
                </b>
              ) : (
                <b>{value}</b>
              )}
              <span>{fillStats(str(s.label), stats)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
};

const ShowcaseBlock: R = ({ d, id }) => (
  <section className="lp-showcase-carve" id={id}>
    <div className="lp-carve-photo">
      <Img v={d.image} width={1600} height={1200} />
      <div className="lp-carve-tl">
        {str(d.kicker) && <p className="lp-kicker">{str(d.kicker)}</p>}
        <h2 className="lp-h2">
          <Accent text={str(d.title)} />
        </h2>
        {str(d.text) && (
          <div className="lp-carve-tl lp-carve-tl--step">
            <p className="lp-carve-text">{str(d.text)}</p>
          </div>
        )}
      </div>
      <div className="lp-carve-br">
        <ul className="lp-carve-chips">
          {items(d.chips)
            .filter((c) => str(c.icon) !== 'offline' && !offlineClaim(str(c.label)))
            .map((c, i) => {
            const Icon = iconFor(c.icon);
            return (
              <li key={i}>
                <Icon size={16} aria-hidden /> {str(c.label)}
              </li>
            );
          })}
        </ul>
        <CmsButton link={link(d.cta)} className="lp-btn lp-btn--primary" icon={arrow} />
      </div>
    </div>
    {photoCredit(image(d.image).src, str(d.credit)) && <p className="lp-photo-credit">{photoCredit(image(d.image).src, str(d.credit))}</p>}
  </section>
);

const ServiceBlock: R = ({ d, id }) => {
  const { run, editing } = useCmsEnv();
  const cta = link(d.cta);
  const visual = str(d.visual, 'image');
  const panel = str(d.panel, 'orange');
  return (
    <ServiceSection
      id={id ?? ''}
      kicker={str(d.kicker)}
      title={<Accent text={str(d.title)} />}
      lead={str(d.lead)}
      when={str(d.when) || undefined}
      points={lines(d.points).filter((p) => !offlineClaim(p))}
      panel={(PANELS.has(panel) ? panel : 'orange') as 'orange'}
      deco={(['steps-a', 'steps-b', 'steps-c'].includes(str(d.deco)) ? str(d.deco) : 'steps-b') as 'steps-a'}
      flip={bool(d.flip)}
      cta={cta.label}
      onCta={() => !editing && cta.href && run(cta.href)}
    >
      {visual === 'image' ? <Img v={d.image} className="cms-service__img" /> : <ServiceVisual kind={visual} />}
    </ServiceSection>
  );
};

const SampleBlock: R = ({ d, id }) => {
  const { run, editing } = useCmsEnv();
  return (
    <section className="lp-section" id={id}>
      <div className="lp-wrap lp-panel lp-panel--mist lp-split">
        <span className="lp-deco lp-deco--steps-b" aria-hidden />
        <div className="lp-split__copy">
          <div className="lp-carve-head">
            {str(d.kicker) && (
              <p className="lp-kicker" data-reveal>
                {str(d.kicker)}
              </p>
            )}
            <h2 className="lp-h2" data-reveal data-reveal-delay={60}>
              <Accent text={str(d.title)} />
            </h2>
          </div>
          {str(d.body) && (
            <p className="lp-body" data-reveal data-reveal-delay={120}>
              {str(d.body)}
            </p>
          )}
          <Ticks v={d.ticks} />
        </div>
        <div data-reveal="scale" data-reveal-delay={100}>
          <SampleQuestion onOpenTutor={() => !editing && run('action:tutor')} />
        </div>
      </div>
    </section>
  );
};

const FeaturesBlock: R = ({ d, id }) => (
  <section className="lp-section lp-section--tint" id={id}>
    <div className="lp-wrap">
      <header className="lp-head">
        {str(d.kicker) && (
          <p className="lp-kicker" data-reveal>
            {str(d.kicker)}
          </p>
        )}
        <h2 className="lp-h2" data-reveal data-reveal-delay={60}>
          <Accent text={str(d.title)} />
        </h2>
      </header>

      <article className="lp-showcase">
        <div className="lp-showcase__copy">
          <div data-reveal>
            <span className="lp-feature__icon">
              <GraduationCap size={22} aria-hidden />
            </span>
            <h3>{str(d.cbtTitle)}</h3>
            <p>{str(d.cbtBody)}</p>
          </div>
          <div data-reveal data-reveal-delay={80}>
            <Ticks v={d.cbtTicks} />
            <CmsButton link={link(d.cbtLink)} className="lp-link" icon={<ArrowRight size={16} aria-hidden />} />
          </div>
        </div>
        <div className="lp-showcase__frame" data-reveal="scale" data-reveal-delay={60}>
          <CbtPreview />
        </div>
      </article>

      <article className="lp-feature lp-feature--flip">
        <figure className="lp-feature__media lp-feature__media--stage" data-reveal="scale">
          <Img v={d.tutorImage} width={1280} height={960} />
          <TutorPreview />
        </figure>
        <div className="lp-feature__copy" data-reveal data-reveal-delay={80}>
          <span className="lp-feature__icon">
            <MessageSquareText size={22} aria-hidden />
          </span>
          <h3>{str(d.tutorTitle)}</h3>
          <p>{str(d.tutorBody)}</p>
          <Ticks v={d.tutorTicks} />
          <CmsButton link={link(d.tutorLink)} className="lp-link" icon={<ArrowRight size={16} aria-hidden />} />
        </div>
      </article>

      <div className="lp-minis">
        <div className="lp-mini" data-reveal>
          <ChartNoAxesColumnIncreasing size={22} aria-hidden />
          <h4>{str(d.m1Title)}</h4>
          <p>{str(d.m1Body)}</p>
          <div className="lp-mastery" aria-hidden>
            <div>
              <span>Kinematics</span>
              <i style={{ ['--w' as string]: '82%' }} />
            </div>
            <div>
              <span>Electrolysis</span>
              <i style={{ ['--w' as string]: '46%' }} className="is-weak" />
            </div>
            <div>
              <span>Quadratics</span>
              <i style={{ ['--w' as string]: '67%' }} />
            </div>
          </div>
        </div>
        {offlineClaim(str(d.m2Title) + str(d.m2Body)) ? (
          // The old "Study without data" card: offline study isn't offered, so a true card stands in.
          <div className="lp-mini" data-reveal data-reveal-delay={70}>
            <BookOpenCheck size={22} aria-hidden />
            <h4>Every answer explained</h4>
            <p>Real JAMB past questions, each with the correct answer and a clear explanation of why.</p>
            <div className="lp-download" aria-hidden>
              <span>English · Maths · Sciences · Arts</span>
              <span className="lp-download__ok">
                <Check size={14} /> Answers explained
              </span>
            </div>
          </div>
        ) : (
          <div className="lp-mini" data-reveal data-reveal-delay={70}>
            <BookOpenCheck size={22} aria-hidden />
            <h4>{str(d.m2Title)}</h4>
            <p>{str(d.m2Body)}</p>
          </div>
        )}
        <div className="lp-mini" data-reveal data-reveal-delay={140}>
          <Building2 size={22} aria-hidden />
          <h4>{str(d.m3Title)}</h4>
          <p>{str(d.m3Body)}</p>
          <CmsButton link={link(d.m3Link)} className="lp-link" icon={<ArrowRight size={16} aria-hidden />} />
        </div>
      </div>
    </div>
  </section>
);

const StepsBlock: R = ({ d, id }) => {
  const panel = str(d.panel, 'orange-solid');
  return (
    <section className={`lp-section${panel === 'ink' ? ' lp-section--ink' : ''}`} id={id}>
      <div className={`lp-wrap lp-panel lp-panel--${PANELS.has(panel) ? panel : 'orange-solid'}`}>
        <span className="lp-deco lp-deco--steps-a" aria-hidden />
        <header className="lp-head">
          <Head d={d} panel />
        </header>
        <ol className="lp-steps">
          {items(d.items).map((step, index) => {
            const Icon = iconFor(step.icon);
            return (
              <li key={index} data-reveal data-reveal-delay={index * 70}>
                <span className="lp-steps__num">{String(index + 1).padStart(2, '0')}</span>
                <Icon size={22} aria-hidden />
                <h3>{str(step.title)}</h3>
                <p>{honestAnswer(str(step.body))}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
};

const TrustBlock: R = ({ d, id }) => (
  <section className="lp-section lp-section--ink" id={id}>
    <div className="lp-wrap lp-panel lp-panel--ink">
      <span className="lp-deco lp-deco--steps-c" aria-hidden />
      <header className="lp-head lp-head--split">
        <div>
          <Head d={d} panel />
        </div>
        {str(d.body) && (
          <p className="lp-body" data-reveal data-reveal-delay={120}>
            {str(d.body)}
          </p>
        )}
      </header>
      <div className="lp-trust">
        {items(d.cards).map((item, index) => {
          const Icon = iconFor(item.icon);
          const tone = ['green', 'blue', 'amber'].includes(str(item.tone)) ? str(item.tone) : 'green';
          return (
            <div className="lp-trust__card" key={index} data-reveal data-reveal-delay={index * 70}>
              <span className={`lp-badge lp-badge--${tone}`}>
                <Icon size={14} aria-hidden />
                {str(item.label)}
              </span>
              <p>{honestAnswer(str(item.body))}</p>
            </div>
          );
        })}
      </div>
    </div>
  </section>
);

const TableBlock: R = ({ d, id }) => (
  <section className="lp-section" id={id}>
    <div className="lp-wrap lp-panel lp-panel--mist lp-split lp-split--wide">
      <span className="lp-deco lp-deco--steps-b" aria-hidden />
      <div className="lp-split__copy">
        <Head d={d} panel />
        {str(d.body) && (
          <p className="lp-body" data-reveal data-reveal-delay={120}>
            {str(d.body)}
          </p>
        )}
        <CmsButton link={link(d.button)} className="lp-btn lp-btn--outline" />
      </div>
      <div className="lp-table" data-reveal="scale">
        {(str(d.badge) || str(d.note)) && (
          <div className="lp-table__head">
            {str(d.badge) && (
              <span className="lp-badge lp-badge--blue">
                <Landmark size={14} aria-hidden />
                {str(d.badge)}
              </span>
            )}
            {str(d.note) && <span className="lp-table__checked">{str(d.note)}</span>}
          </div>
        )}
        <table>
          <thead>
            <tr>
              <th scope="col">{str(d.col1)}</th>
              <th scope="col">{str(d.col2)}</th>
              <th scope="col" className="is-num">
                {str(d.col3)}
              </th>
            </tr>
          </thead>
          <tbody>
            {items(d.rows).map((r, i) => (
              <tr key={i}>
                <td>{str(r.c1)}</td>
                <td>{str(r.c2)}</td>
                <td className="is-num">{str(r.c3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  </section>
);

/* A plan's price follows Admin → Settings → Plans & prices: {monthlyPrice} and
   {quarterPrice} fill in, and the original typed "₦2,500" / "₦6,500" count as
   those too, so pages saved before prices were editable stay correct. */
const PlanPrice: React.FC<{ text: string }> = ({ text }) => {
  const prices = usePlanPrices();
  const t = text.trim();
  if (t === '₦2,500' || t === '₦2500') return <>{nairaText(prices.monthly)}</>;
  if (t === '₦6,500' || t === '₦6500') return <>{nairaText(prices.quarter)}</>;
  return <>{t.replace('{monthlyPrice}', nairaText(prices.monthly)).replace('{quarterPrice}', nairaText(prices.quarter))}</>;
};

/* The 3-month plan, added next to Premium when the page's plans don't include
   it (pages saved before it existed). Its price and saving follow Admin →
   Settings → Plans & prices. */
/* Plan lines that don't match what the plans give (pages saved earlier still
   hold them): each becomes the true line. Free gets 5 AI prompts in total and
   unlimited practice and mocks; Premium gets 300 AI credits a month, not
   unlimited AI or voice minutes; payments don't renew by themselves. */
const TRUE_PLAN_LINES: Record<string, string> = {
  'Two full CBT mocks a week': 'Unlimited JAMB mock exams',
  '5 tutor explanations a day': '5 free AI tutor prompts to try it',
  'Verified admission updates': 'Admission news and updates',
  'Unlimited CBT mocks': 'Everything in Free',
  'Unlimited tutor explanations': '300 AI tutor credits every month',
  '60 voice-tutor minutes a month': 'Voice lessons with your tutor',
  'Topic-level mastery reports': 'Progress on every subject and topic',
  'Personal weekly study plan': 'A daily practice plan',
};
/** The true line, with the credit numbers from Admin → Settings → Plans & prices. */
const trueLine = (line: string, p: PlanPrices) =>
  (TRUE_PLAN_LINES[line.trim()] ?? line)
    .replace(/^5 free AI tutor prompts/, `${p.freePrompts} free AI tutor prompts`)
    .replace(/^300 AI tutor credits every month/, `${p.monthlyCredits} AI tutor credits every month`);
const trueNote = (note: string) => note.replace('Cancel anytime.', 'No automatic charges: you choose when to renew.');

const isQuarterPlan = (p: BlockData) => /\{quarterPrice\}|₦\s?6,?500\b/.test(str(p.price)) || /3\s*months?|quarter/i.test(str(p.name));
const quarterPlan = (p: PlanPrices): BlockData => {
  const { monthly, quarter } = p;
  const saving = monthly * 3 - quarter;
  return {
    name: '3 months',
    price: '{quarterPrice}',
    period: '/ 3 months',
    note: saving > 0 ? `One payment for a full exam season. Save ${nairaText(saving)} against paying monthly.` : 'One payment for a full exam season.',
    features: ['Everything in Premium, for 3 months', `${p.quarterCredits} AI tutor credits to use any time in the 3 months`, 'Covers JAMB preparation to exam day'],
    cta: { label: 'Get 3 months', href: '/upgrade' },
    featured: false,
    tag: saving > 0 ? 'Best value' : '',
  };
};

const PricingBlock: R = ({ d, id }) => {
  const prices = usePlanPrices();
  const saved = items(d.plans);
  const featuredAt = saved.findIndex((p) => bool(p.featured));
  const plans = saved.some(isQuarterPlan)
    ? saved
    : [...saved.slice(0, featuredAt + 1 || saved.length), quarterPlan(prices), ...saved.slice(featuredAt + 1 || saved.length)];
  return (
  <section className="lp-section lp-section--tint" id={id}>
    <div className="lp-wrap">
      <header className="lp-head lp-head--center">
        {str(d.kicker) && (
          <p className="lp-kicker" data-reveal>
            {str(d.kicker)}
          </p>
        )}
        <h2 className="lp-h2" data-reveal data-reveal-delay={60}>
          <Accent text={str(d.title)} />
        </h2>
      </header>
      <div className="lp-plans">
        {plans.map((p, i) => {
          const featured = bool(p.featured);
          return (
            <div className={`lp-plan${featured ? ' lp-plan--featured' : ''}`} key={i} data-reveal data-reveal-delay={i * 80}>
              {str(p.tag) ? (
                <div className="lp-plan__top">
                  <h3>{str(p.name)}</h3>
                  <span className="lp-plan__tag">{str(p.tag)}</span>
                </div>
              ) : (
                <h3>{str(p.name)}</h3>
              )}
              <p className="lp-plan__price">
                <PlanPrice text={str(p.price)} /> <small>{str(p.period)}</small>
              </p>
              {str(p.note) && <p className="lp-plan__note">{trueNote(str(p.note))}</p>}
              <ul>
                {lines(p.features).map((f, j) => (
                  <li key={j}>
                    <Check size={16} aria-hidden /> {trueLine(f, prices)}
                  </li>
                ))}
              </ul>
              <CmsButton link={link(p.cta)} className={`lp-btn lp-btn--block ${featured ? 'lp-btn--primary' : 'lp-btn--outline'}`} />
            </div>
          );
        })}
      </div>
    </div>
  </section>
  );
};

const TeamBlock: R = ({ d, id }) => {
  const { editing } = useCmsEnv();
  return <TeamSection id={id} kicker={str(d.kicker)} title={str(d.title)} editing={editing} />;
};

/** Students' approved reviews in a carousel; hidden until there is one. */
const ReviewsBlock: R = ({ d, id }) => (
  <div id={id}>
    <ReviewsCarousel
      header={
        <>
          <Head d={d} panel={false} center />
          {str(d.body) && <p className="lp-body rv__lead">{str(d.body)}</p>}
        </>
      }
    />
  </div>
);

const FaqBlock: R = ({ d, id }) => {
  const [open, setOpen] = useState(0);
  const panel = str(d.panel, 'orange');
  return (
    <section className={`lp-section${panel === 'ink' ? ' lp-section--ink' : ''}`} id={id}>
      <div className={`lp-wrap lp-panel lp-panel--${PANELS.has(panel) ? panel : 'orange'} lp-faq`}>
        <span className="lp-deco lp-deco--steps-c" aria-hidden />
        <header>
          <Head d={d} panel />
          {str(d.body) && (
            <p className="lp-body" data-reveal data-reveal-delay={120}>
              {str(d.body)}
            </p>
          )}
        </header>
        <div className="lp-faq__list">
          {items(d.items)
            .filter((item) => !offlineClaim(str(item.q)))
            .map((item, index) => {
            const isOpen = open === index;
            return (
              <div className={`lp-faq__item ${isOpen ? 'is-open' : ''}`} key={index}>
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? -1 : index)}>
                  <CircleHelp size={18} aria-hidden />
                  <span>{str(item.q)}</span>
                  <span className="lp-faq__sign" aria-hidden />
                </button>
                <div className="lp-faq__answer" inert={!isOpen}>
                  <div>
                    <p>{honestAnswer(str(item.a))}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

const CtaBlock: R = ({ d, id }) => {
  const ref = useRef<HTMLDivElement>(null);
  useScrollProgress(ref);
  return (
    <section className="lp-cta" id={id}>
      <div className="lp-wrap">
        <div className="lp-cta__card" ref={ref}>
          <div className="lp-cta__copy">
            <h2>{str(d.title)}</h2>
            {str(d.body) && <p>{str(d.body)}</p>}
            <div className="lp-hero__actions">
              <CmsButton link={link(d.primary)} className="lp-btn lp-btn--light" icon={arrow} />
              <CmsButton link={link(d.secondary)} className="lp-btn lp-btn--ghost-light" />
            </div>
          </div>
          <Img v={d.image} width={1280} height={960} />
        </div>
      </div>
    </section>
  );
};

const NewsBlock: R = () => <NewsSection />;

const RENDERERS: Record<string, R> = {
  banner: BannerBlock,
  text: TextBlock,
  split: SplitBlock,
  cards: CardsBlock,
  buttons: ButtonsBlock,
  spacer: SpacerBlock,
  image: ImageBlock,
  video: VideoBlock,
  hero: HeroBlock,
  stats: StatsBlock,
  showcase: ShowcaseBlock,
  service: ServiceBlock,
  sample: SampleBlock,
  features: FeaturesBlock,
  steps: StepsBlock,
  trust: TrustBlock,
  table: TableBlock,
  pricing: PricingBlock,
  team: TeamBlock,
  reviews: ReviewsBlock,
  faq: FaqBlock,
  cta: CtaBlock,
  news: NewsBlock,
};

/** One broken block shows nothing (or a note in the editor) instead of
    taking the whole page down. */
class BlockBoundary extends React.Component<{ editing: boolean; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) return this.props.editing ? <p className="cms-missing">This block couldn’t be shown. Check its fields.</p> : null;
    return this.props.children;
  }
}

/** One block, hidden or not (the editor shows switched-off blocks dimmed). */
export const BlockView: React.FC<{ block: CmsBlock }> = ({ block }) => {
  const { editing } = useCmsEnv();
  const onHome = useContext(RdHomeContext) !== null;
  // New fields added to a block type later fall back to its defaults.
  const data = { ...BLOCK_DEFS[block.type]?.defaults, ...block.data };
  const New = isNewDesign(block.type, onHome) ? HOME_RENDERERS[block.type] : undefined;
  if (New) {
    const view = (
      <BlockBoundary editing={editing}>
        <New d={data} />
      </BlockBoundary>
    );
    // Off the homepage nothing around it carries the new design's styles.
    return onHome ? view : <div className="rd rd-home rd-home--block">{view}</div>;
  }
  const Render = RENDERERS[block.type];
  if (!Render) return editing ? <p className="cms-missing">Unknown block “{block.type}”.</p> : null;
  const anchor = str(data.anchor).trim() || undefined;
  return (
    <BlockBoundary editing={editing}>
      <Render d={data} id={anchor} />
    </BlockBoundary>
  );
};

/** Drawn by the new design (and so wrapped in .rd, not .lp). */
export const isNewDesign = (type: string, onHome: boolean) => NEW_ONLY.has(type) || (onHome && type in HOME_RENDERERS);

/** The exam an exam panel ('service' block) is about, from its anchor: 'waec' → WAEC, 'post-utme' → Post-UTME. */
const examOfBlock = (b: CmsBlock): string | undefined => {
  if (b.type !== 'service') return undefined;
  const anchor = String((b.data as { anchor?: unknown }).anchor ?? '').toLowerCase();
  return allExams().find((e) => e.id.toLowerCase() === anchor || e.label.toLowerCase() === anchor)?.id;
};

/** The blocks visitors see: switched-on ones, minus panels for switched-off exams. */
export const shownBlocks = (blocks: CmsBlock[]) =>
  blocks
    .filter((b) => !b.hidden)
    .filter((b) => {
      const exam = examOfBlock(b);
      // An exam's section waits for the real list, so switched-off exams never flash up.
      return !exam || (examsKnown() && isLiveExam(exam));
    });

/** A page's visible blocks, with the site's scroll reveals. An exam's panel
    hides while that exam is switched off in Admin → Settings → Exams. */
export const BlockList: React.FC<{ blocks: CmsBlock[] }> = ({ blocks }) => {
  useExams();
  useEffect(() => {
    const frame = requestAnimationFrame(() => initMotion());
    return () => cancelAnimationFrame(frame);
  }, [blocks]);
  return (
    <>
      {shownBlocks(blocks).map((b) => (
        <BlockView key={b.id} block={b} />
      ))}
    </>
  );
};
