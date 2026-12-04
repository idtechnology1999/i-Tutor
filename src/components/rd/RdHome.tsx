import React, { useEffect, useMemo, useState } from 'react';
import { BlockList, BlockView, isNewDesign, shownBlocks } from '../../cms/render';
import type { CmsBlock } from '../../cms/types';
import { HOME_BLOCKS } from '../../cms/home';
import { usePublicPage } from '../../cms/usePage';
import { HOME_SLUG } from '../../services/pages';
import { useExams } from '../../lib/exams';
import { pathForView } from '../../lib/router';
import type { NewsItem } from '../../data/news';
import { NewsReader } from '../web/NewsSection';
import { SiteFooter } from '../web/SiteFooter';
import { CourseFinder } from '../web/CourseFinder';
import { FINDER_NEVER } from '../web/HomePageView';
import { RdHomeContext, homeBlocks } from './RdHomeBlocks';
import type { RdHomeEnv } from './RdHomeBlocks';
import { RdIcon, RdLink, goToPath } from './RdIcon';

/* The redesigned homepage (prototype: the guest dashboard). Every section is
   a block in /cms → Homepage, shown in that order with its on/off switch.
   The slider, exam cards, subjects and news are drawn by the new design
   (RdHomeBlocks); the other sections keep their content, restyled to match.
   Every number, exam, subject and news item on it is real. */

interface Props {
  signedIn: boolean;
  /** Start practising: the dashboard for a student; sign-up or log-in for a visitor. */
  onPractise: (exam?: string) => void;
}

/** Runs of blocks that share a design, so each run gets one wrapper (.rd or .lp). */
const runs = (blocks: CmsBlock[]) => {
  const out: Array<{ isNew: boolean; blocks: CmsBlock[] }> = [];
  for (const b of blocks) {
    const isNew = isNewDesign(b.type, true);
    const last = out[out.length - 1];
    if (last && last.isNew === isNew) last.blocks.push(b);
    else out.push({ isNew, blocks: [b] });
  }
  return out;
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
  useExams();
  const page = usePublicPage(HOME_SLUG);
  const [prompt, setPrompt] = useState<{ exam?: string } | null>(null);
  const [reading, setReading] = useState<NewsItem | null>(null);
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
  const env = useMemo<RdHomeEnv>(() => ({ signedIn, practise, openNews: setReading }), [signedIn, onPractise]); // eslint-disable-line react-hooks/exhaustive-deps

  // Until the page loads: the built-in homepage (same blocks, same order).
  const saved = page.status === 'ready' ? page.page.blocks : HOME_BLOCKS;
  // While it loads, only the new design's sections (as before): no flash of old content.
  const blocks = shownBlocks(homeBlocks(saved)).filter((b) => page.status !== 'loading' || isNewDesign(b.type, true));

  return (
    <RdHomeContext.Provider value={env}>
      {!signedIn && (
      <div className="rd rd-home rd-home--top">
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
      </div>
      )}

      {runs(blocks).map((run, i) =>
        run.isNew ? (
          <div className="rd rd-home rd-home--run" key={`n${i}`}>
            {run.blocks.map((b) => (
              <BlockView key={b.id} block={b} />
            ))}
          </div>
        ) : (
          <div className="lp rd-lp rd-lp--blocks" key={`o${i}`}>
            <BlockList blocks={run.blocks} />
          </div>
        ),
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
    </RdHomeContext.Provider>
  );
};
