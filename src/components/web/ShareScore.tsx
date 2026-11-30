import React, { useState } from 'react';
import { Copy, MessageCircle, Share2 } from 'lucide-react';

/* After an exam link: challenge friends with the same link, on WhatsApp, with
   the phone's own share menu, or by copying. The student decides whether their
   score is shown; below half marks it starts switched off. */

interface Props {
  title: string;
  score: number;
  url: string;
}

const HALF = 200;

export const ShareScore: React.FC<Props> = ({ title, score, url }) => {
  const [showScore, setShowScore] = useState(score >= HALF);
  const [copied, setCopied] = useState(false);
  const [canShare] = useState(() => typeof navigator.share === 'function');

  const words = showScore
    ? `I scored ${score}/400 in the ${title} on i-Tutor. Can you beat me? It’s free, just sign in with Google:`
    : `I just took the ${title} on i-Tutor. Can you score 250 out of 400? It’s free, just sign in with Google:`;
  const message = `${words}\n${url}`;

  const copy = () => {
    navigator.clipboard
      ?.writeText(message)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
      })
      .catch(() => undefined);
  };

  return (
    <section className="ui-card take-share" aria-labelledby="take-share-title">
      <div>
        <h2 id="take-share-title">Challenge your friends</h2>
        <p className="take-share__words">{words}</p>
        <label className="take-share__toggle">
          <input type="checkbox" checked={showScore} onChange={(e) => setShowScore(e.target.checked)} />
          <span>Show my score</span>
        </label>
      </div>
      <div className="take-share__actions">
        <a className="ui-btn take-share__wa" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={18} aria-hidden /> Share on WhatsApp
        </a>
        {canShare && (
          // Closing the share menu without sharing isn't an error.
          <button type="button" className="ui-btn ui-btn--ghost" onClick={() => void navigator.share({ text: words, url }).catch(() => undefined)}>
            <Share2 size={18} aria-hidden /> More apps
          </button>
        )}
        <button type="button" className="ui-btn ui-btn--ghost" onClick={copy}>
          <Copy size={18} aria-hidden /> <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
    </section>
  );
};
