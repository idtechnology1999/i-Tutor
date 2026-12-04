import React, { useEffect, useState } from 'react';
import { Check, Globe, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { cms, syncNews, useCms } from '../../lib/cms';
import { NEWS_CHANGED, articlePhoto, newsWatch, scanNews } from '../../services/news';
import { mediaSrc } from '../../cms/read';
import type { NewsWatch } from '../../services/news';
import type { CmsNews } from '../../lib/cms';
import type { NewsCategory } from '../../data/news';
import type { AdminNav } from './AdminApp';
import { PageHead, StatusChip } from './AdminApp';

const CATEGORIES: NewsCategory[] = ['Admissions', 'Exam tips', 'i-Tutor update'];

const IMAGES = [
  { src: '/images/student-cbt-focus.jpg', alt: 'A student concentrating at a computer' },
  { src: '/images/students-at-terminals.jpg', alt: 'Students working at computers in a school CBT lab' },
  { src: '/images/cbt-lab-rows.jpg', alt: 'Rows of students sitting at desktop computers' },
  { src: '/images/teacher-guiding.jpg', alt: 'A teacher explaining something on a screen to students' },
  { src: '/images/tutor-session.jpg', alt: 'A teacher helping students at a computer' },
  { src: '/images/student-portrait.jpg', alt: 'A secondary-school student at a computer, holding a booklet' },
];

const blank = (): CmsNews => ({
  id: `news-${Date.now()}`,
  category: 'Exam tips',
  title: '',
  summary: '',
  date: new Date().toISOString().slice(0, 10),
  readMinutes: 2,
  image: IMAGES[0].src,
  imageAlt: IMAGES[0].alt,
  body: [],
  status: 'draft',
});

const NewsEditor: React.FC<{
  initial: CmsNews;
  isNew: boolean;
  onClose: () => void;
  onSave: (n: CmsNews) => void;
  onDelete?: () => void;
}> = ({ initial, isNew, onClose, onSave, onDelete }) => {
  const [n, setN] = useState<CmsNews>(initial);
  const [bodyText, setBodyText] = useState(initial.body.join('\n\n'));
  const [tried, setTried] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const set = <K extends keyof CmsNews>(k: K, v: CmsNews[K]) => setN((p) => ({ ...p, [k]: v }));
  const [pulling, setPulling] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const pullPhoto = async () => {
    if (!n.sourceUrl) return;
    setPulling(true);
    setPhotoError('');
    try {
      const got = await articlePhoto(n.sourceUrl);
      setN((p) => ({ ...p, image: got.image, imageAlt: `Photo from ${p.source?.trim() || 'the source'}: ${p.title.trim()}`.slice(0, 300), sourceUrl: got.sourceUrl }));
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not get the photo.');
    } finally {
      setPulling(false);
    }
  };
  const missing = [!n.title.trim() && 'a title', !n.summary.trim() && 'a short summary', !bodyText.trim() && 'the article text']
    .filter(Boolean)
    .join(', ');

  const save = (publish: boolean) => {
    setTried(true);
    if (publish && missing) return;
    const body = bodyText
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    const words = body.join(' ').split(/\s+/).length;
    onSave({
      ...n,
      title: n.title.trim(),
      summary: n.summary.trim(),
      body,
      readMinutes: Math.max(1, Math.round(words / 200)),
      source: n.source?.trim() || undefined,
      sourceUrl: n.sourceUrl?.trim() || undefined,
      status: publish ? 'published' : 'draft',
    });
  };

  return (
    <div className="adm-drawer" onClick={onClose}>
      <aside className="adm-drawer__panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Edit news post">
        <header className="adm-drawer__head">
          <h2>{isNew ? 'New post' : 'Edit post'}</h2>
          <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} aria-hidden />
          </button>
        </header>
        <div className="adm-drawer__body">
          <label className="adm-field">
            <span>Title</span>
            <input className="adm-input" value={n.title} onChange={(e) => set('title', e.target.value)} placeholder="Short and clear" />
          </label>
          <div className="adm-grid-2">
            <label className="adm-field">
              <span>Category</span>
              <select className="adm-input" value={n.category} onChange={(e) => set('category', e.target.value as NewsCategory)}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="adm-field">
              <span>Date</span>
              <input className="adm-input" type="date" value={n.date} onChange={(e) => set('date', e.target.value)} />
            </label>
          </div>
          <label className="adm-field">
            <span>Summary (shown on the card)</span>
            <textarea className="adm-input adm-textarea" rows={2} value={n.summary} onChange={(e) => set('summary', e.target.value)} />
          </label>
          <label className="adm-field">
            <span>Article (leave a blank line between paragraphs)</span>
            <textarea className="adm-input adm-textarea" rows={8} value={bodyText} onChange={(e) => setBodyText(e.target.value)} />
          </label>
          <div className="adm-field">
            <span>Photo</span>
            <div className="adm-images" role="radiogroup" aria-label="Photo">
              {[...(n.image && !IMAGES.some((i) => i.src === n.image) ? [{ src: n.image, alt: n.imageAlt }] : []), ...IMAGES].map((img) => (
                <button
                  key={img.src}
                  type="button"
                  role="radio"
                  aria-checked={n.image === img.src}
                  className={n.image === img.src ? 'is-on' : ''}
                  onClick={() => setN((p) => ({ ...p, image: img.src, imageAlt: img.alt }))}
                >
                  <img src={mediaSrc(img.src)} alt={img.alt} loading="lazy" />
                  {n.image === img.src && (
                    <span className="adm-images__tick">
                      <Check size={14} aria-hidden />
                    </span>
                  )}
                </button>
              ))}
            </div>
            {n.sourceUrl && /^https?:\/\//.test(n.sourceUrl) && (
              <div className="adm-photo-pull">
                <button type="button" className="adm-btn" disabled={pulling} onClick={pullPhoto}>
                  <RefreshCw size={14} aria-hidden className={pulling ? 'adm-spin' : undefined} /> {pulling ? 'Getting the photo…' : 'Use the article’s photo'}
                </button>
                {photoError && <span className="adm-muted">{photoError}</span>}
              </div>
            )}
          </div>
          <div className="adm-grid-2">
            <label className="adm-field">
              <span>Official source (optional)</span>
              <input className="adm-input" value={n.source ?? ''} onChange={(e) => set('source', e.target.value)} placeholder="e.g. JAMB" />
            </label>
            <label className="adm-field">
              <span>Source link</span>
              <input className="adm-input" type="url" value={n.sourceUrl ?? ''} onChange={(e) => set('sourceUrl', e.target.value)} placeholder="https://" />
            </label>
          </div>
          <p className="adm-muted">
            {n.foundAt ? 'Found online by i-Tutor’s news watcher and written up by the AI. Check every fact against the source before publishing. ' : 'Only post official announcements after checking them on the source’s own website, and add the link. '}
            {n.sourceUrl && /^https?:\/\//.test(n.sourceUrl) && (
              <a href={n.sourceUrl} target="_blank" rel="noreferrer noopener">
                Open the source
              </a>
            )}
          </p>
          {tried && missing && (
            <div className="adm-note is-error">
              <strong>Before publishing:</strong> add {missing}.
            </div>
          )}
        </div>
        <footer className="adm-drawer__foot">
          {!isNew && onDelete && (
            <button type="button" className="adm-btn adm-btn--danger-ghost" onClick={onDelete}>
              <Trash2 size={16} aria-hidden /> Delete
            </button>
          )}
          <span className="adm-spacer" />
          <button type="button" className="adm-btn" onClick={() => save(false)}>
            Save draft
          </button>
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => save(true)}>
            Publish
          </button>
        </footer>
      </aside>
    </div>
  );
};

/** Found by the news watcher and not yet published. */
const isWaiting = (n: CmsNews) => Boolean(n.foundAt) && n.status === 'draft';

export const AdminNews: React.FC<{ nav: AdminNav }> = ({ nav }) => {
  const { news } = useCms();
  const [editing, setEditing] = useState<CmsNews | 'new' | null>(null);
  const [watch, setWatch] = useState<NewsWatch | null>(null);
  const [scanning, setScanning] = useState(false);
  useEffect(() => {
    void newsWatch().then(setWatch, () => undefined);
  }, []);
  const changed = () => {
    window.dispatchEvent(new Event(NEWS_CHANGED));
    void newsWatch().then(setWatch, () => undefined);
  };
  const scan = async () => {
    setScanning(true);
    try {
      const result = await scanNews();
      setWatch(result);
      await syncNews('admin');
      window.dispatchEvent(new Event(NEWS_CHANGED));
      nav.notify(result.found ? `Found ${result.found === 1 ? '1 new story' : `${result.found} new stories`}, saved as drafts below.` : 'No new exam news since the last check.');
    } catch (error) {
      nav.notify((error as Error).message || 'Couldn’t check for news. Try again.');
    } finally {
      setScanning(false);
    }
  };
  // Found online and still waiting to be checked: listed first.
  const sorted = [...news].sort((a, b) => Number(isWaiting(b)) - Number(isWaiting(a)));

  return (
    <div className="adm-page">
      <PageHead
        title="News"
        sub="Posts appear in “Latest news” on the home page, newest first."
        actions={
          <>
            {watch?.on && (
              <button type="button" className="adm-btn" onClick={() => void scan()} disabled={scanning}>
                <RefreshCw size={18} aria-hidden className={scanning ? 'adm-spin' : undefined} /> {scanning ? 'Searching the web…' : 'Check for news now'}
              </button>
            )}
            <button type="button" className="adm-btn adm-btn--primary" onClick={() => setEditing('new')}>
              <Plus size={18} aria-hidden /> New post
            </button>
          </>
        }
      />

      {watch && (
        <p className={`adm-note adm-news-watch${watch.waiting ? ' is-waiting' : ''}`} role="status">
          <Globe size={18} aria-hidden />
          <span>
            {!watch.on
              ? 'Automatic news is off. It needs the AI key and NEWS_WATCH_HOURS on the server.'
              : watch.waiting
                ? `${watch.waiting === 1 ? '1 story' : `${watch.waiting} stories`} found online ${watch.waiting === 1 ? 'is' : 'are'} waiting for you. Open each one, check it against the source, then publish or delete it.`
                : `i-Tutor searches the web for JAMB, WAEC, NECO and Post-UTME news every ${watch.every} hours and saves new stories here as drafts. Nothing is published without you.`}
            {watch.on && watch.lastChecked && (
              <small> Last checked {new Date(watch.lastChecked).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.</small>
            )}
          </span>
        </p>
      )}

      {news.length === 0 ? (
        <div className="adm-empty">
          <h3>No posts yet</h3>
          <p>Share admission updates, exam tips and i-Tutor news.</p>
        </div>
      ) : (
        <ul className="adm-news">
          {sorted.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => setEditing(n)}>
                <img src={mediaSrc(n.image)} alt="" loading="lazy" />
                <span className="adm-news__text">
                  <strong>{n.title || 'Untitled post'}</strong>
                  <span className="adm-muted">
                    {n.category} · {new Date(`${n.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                    {n.source ? ` · ${n.source}` : ''}
                  </span>
                </span>
                {isWaiting(n) && <span className="adm-chip is-review">Found online</span>}
                <StatusChip status={n.status} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <NewsEditor
          initial={editing === 'new' ? blank() : editing}
          isNew={editing === 'new'}
          onClose={() => setEditing(null)}
          onSave={(item) => {
            cms.saveNews(item);
            nav.notify(item.status === 'published' ? 'Post published.' : 'Draft saved.');
            setEditing(null);
            window.setTimeout(changed, 800);
          }}
          onDelete={
            editing !== 'new'
              ? () => {
                  if (!window.confirm('Delete this post?')) return;
                  cms.deleteNews(editing.id);
                  nav.notify('Post deleted.');
                  setEditing(null);
                  window.setTimeout(changed, 800);
                }
              : undefined
          }
        />
      )}
    </div>
  );
};
