import React, { useCallback, useEffect, useState } from 'react';
import { Copy, ExternalLink, LoaderCircle, Lock, LockOpen, MessageCircle, Plus, Trash2, Users, X } from 'lucide-react';
import { CMS_SUBJECTS, useCms } from '../../lib/cms';
import { createExamLink, deleteExamLink, lengthText, linkAddress, listExamLinks, updateExamLink } from '../../services/exam-links';
import type { AdminExamLink, ExamFormat } from '../../services/exam-links';
import { AdminLinkReport } from './AdminLinkReport';
import type { AdminNav } from './AdminApp';
import { PageHead } from './AdminApp';

/* Admin → Exam links: makes a link to a real JAMB-format exam (4 subjects,
   180 questions in 2 hours, or a short 45 in 30 minutes) to share on WhatsApp and elsewhere. Students sign
   in with Google and take it once, each with their own random past questions. */

const GROUPS = [
  { name: 'Science', subjects: ['English', 'Mathematics', 'Physics', 'Chemistry'] },
  { name: 'Medical & Life Science', subjects: ['English', 'Biology', 'Physics', 'Chemistry'] },
  { name: 'Commercial', subjects: ['English', 'Mathematics', 'Economics', 'Accounting'] },
  { name: 'Arts', subjects: ['English', 'Literature', 'Government', 'CRS'] },
];

const day = (iso: string) => new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
const moment = (iso: string) => new Date(iso).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const titleFor = (name: string, format: ExamFormat) => `${name} JAMB ${format === 'short' ? 'Quick Mock' : 'Mock Exam'}`;

const FORMATS: Array<{ id: ExamFormat; name: string; detail: string }> = [
  { id: 'full', name: 'Full', detail: '180 questions in 2 hours: English 60, the others 40 each, like JAMB' },
  { id: 'short', name: 'Short', detail: '45 questions in 30 minutes: English 15, the others 10 each, same pace' },
];

/* ----------------------------------------------------------------- Create */

const NewLink: React.FC<{ onClose: () => void; onMade: (code: string) => void }> = ({ onClose, onMade }) => {
  const { courses, facultySets } = useCms();
  const [group, setGroup] = useState(GROUPS[0].name);
  const [subjects, setSubjects] = useState<string[]>(GROUPS[0].subjects);
  const [format, setFormat] = useState<ExamFormat>('full');
  const [title, setTitle] = useState(titleFor(GROUPS[0].name, 'full'));
  /** Until the admin types their own title, it follows the group. */
  const [ownTitle, setOwnTitle] = useState(false);
  const [closes, setCloses] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const bank = (s: string) => (s === 'English Language' || s === 'Use of English' ? 'English' : s);
  const four = (list: string[]) => ['English', ...list.map(bank).filter((s) => s !== 'English')].slice(0, 4);
  const jambCourses = courses.filter((c) => c.exam === 'UTME' && four(c.subjects).length === 4);

  const pick = (name: string, list: string[]) => {
    setGroup(name);
    setSubjects(four(list));
    setError('');
    if (!ownTitle) setTitle(titleFor(name, format));
  };

  const pickFormat = (next: ExamFormat) => {
    setFormat(next);
    setError('');
    if (!ownTitle) setTitle(titleFor(group, next));
  };

  const pickCourse = (value: string) => {
    const [kind, key] = [value.slice(0, 1), value.slice(2)];
    const course = kind === 'c' ? jambCourses.find((c) => c.id === key) : undefined;
    const faculty = kind === 'f' ? facultySets.find((f) => f.faculty === key) : undefined;
    if (course) pick(course.name, course.subjects);
    if (faculty) pick(faculty.faculty, faculty.subjects);
  };

  const save = () => {
    if (title.trim().length < 3) return setError('Give the exam a title.');
    if (new Set(subjects).size !== 4) return setError('Choose three different subjects besides English.');
    setBusy(true);
    setError('');
    createExamLink({ title: title.trim(), group, subjects, format, closesAt: closes ? new Date(closes).toISOString() : null })
      .then((r) => {
        // A server without the short version makes a full exam: say so rather than share the wrong one.
        if (format === 'short' && r.format !== 'short') return setError('The server needs its update before it can make short exams. A full exam was made instead; delete it from the list.');
        onMade(r.code);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(false));
  };

  return (
    <div className="adm-drawer" onClick={onClose}>
      <aside className="adm-drawer__panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="New exam link">
        <header className="adm-drawer__head">
          <h2>New exam link</h2>
          <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} aria-hidden />
          </button>
        </header>
        <div className="adm-drawer__body">
          <div className="adm-field">
            <span>Who is it for?</span>
            <div className="xl-groups">
              {GROUPS.map((g) => (
                <button key={g.name} type="button" className={group === g.name ? 'is-on' : ''} aria-pressed={group === g.name} onClick={() => pick(g.name, g.subjects)}>
                  <b>{g.name}</b>
                  <small>{g.subjects.join(', ')}</small>
                </button>
              ))}
            </div>
          </div>
          <label className="adm-field">
            <span>Or a department or course</span>
            <select className="adm-input" value="" onChange={(e) => pickCourse(e.target.value)}>
              <option value="">Choose…</option>
              <optgroup label="Faculties">
                {facultySets.map((f) => (
                  <option key={f.faculty} value={`f:${f.faculty}`}>
                    {f.faculty}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Courses">
                {jambCourses.map((c) => (
                  <option key={c.id} value={`c:${c.id}`}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <div className="adm-field">
            <span>The four subjects</span>
            <div className="adm-grid-2">
              {subjects.map((s, i) => (
                <select
                  key={i}
                  className="adm-input"
                  aria-label={`Subject ${i + 1}`}
                  value={s}
                  disabled={i === 0}
                  onChange={(e) => setSubjects((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
                >
                  {CMS_SUBJECTS.filter((x) => i === 0 || x !== 'English').map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              ))}
            </div>
          </div>
          <div className="adm-field">
            <span>How long?</span>
            <div className="xl-groups">
              {FORMATS.map((f) => (
                <button key={f.id} type="button" className={format === f.id ? 'is-on' : ''} aria-pressed={format === f.id} onClick={() => pickFormat(f.id)}>
                  <b>{f.name}</b>
                  <small>{f.detail}</small>
                </button>
              ))}
            </div>
          </div>
          <label className="adm-field">
            <span>Title students see</span>
            <input
              className="adm-input"
              value={title}
              maxLength={100}
              onChange={(e) => {
                setTitle(e.target.value);
                setOwnTitle(true);
              }}
            />
          </label>
          <label className="adm-field">
            <span>Closes on (optional)</span>
            <input className="adm-input" type="datetime-local" value={closes} onChange={(e) => setCloses(e.target.value)} />
          </label>
          {error && <p className="adm-error">{error}</p>}
        </div>
        <footer className="adm-drawer__foot">
          <button type="button" className="adm-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="adm-btn adm-btn--primary" onClick={save} disabled={busy}>
            {busy ? 'Creating…' : 'Create link'}
          </button>
        </footer>
      </aside>
    </div>
  );
};

/* ------------------------------------------------------------------- List */

export const AdminExamLinks: React.FC<{ nav: AdminNav; mode: 'live' | 'demo' }> = ({ nav, mode }) => {
  const [links, setLinks] = useState<AdminExamLink[] | null>(null);
  const [error, setError] = useState('');
  const [making, setMaking] = useState(false);
  const [viewing, setViewing] = useState<AdminExamLink | null>(null);
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    if (mode !== 'live') return setLinks([]);
    listExamLinks()
      .then(setLinks)
      .catch((e: Error) => setError(e.message));
  }, [mode]);
  useEffect(load, [load]);

  const copy = (code: string) =>
    navigator.clipboard
      .writeText(linkAddress(code))
      .then(() => nav.notify('Link copied.'))
      .catch(() => nav.notify(`Copy this link: ${linkAddress(code)}`));

  const act = (id: string, work: Promise<void>, done: string) => {
    setBusy(id);
    work
      .then(() => {
        nav.notify(done);
        load();
      })
      .catch((e: Error) => nav.notify(e.message))
      .finally(() => setBusy(''));
  };

  const message = (l: AdminExamLink) =>
    `${l.title}: a free JAMB mock exam on i-Tutor (${l.subjects.join(', ')}). ${l.total} questions, ${lengthText(l.minutes)}, one attempt. Sign in with Google and start:\n${linkAddress(l.code)}`;

  if (viewing) return <AdminLinkReport link={viewing} nav={nav} onBack={() => setViewing(null)} />;

  return (
    <div className="adm-page">
      <PageHead
        title="Exam links"
        sub="Share a JAMB exam, full or short, with one link. Students sign in with Google and take each link once, with their own random past questions. Send as many links as you like."
        actions={
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => setMaking(true)} disabled={mode !== 'live'}>
            <Plus size={16} aria-hidden /> New exam link
          </button>
        }
      />

      {mode !== 'live' && <p className="adm-muted">Exam links need the live site, so there are none in demo mode.</p>}
      {error && <p className="adm-error">{error}</p>}
      {links === null && !error && (
        <p className="adm-muted">
          <LoaderCircle size={14} className="adm-spin" aria-hidden /> Loading…
        </p>
      )}
      {links?.length === 0 && mode === 'live' && <div className="adm-card xl-empty">No exam links yet. Create one for Science, Commercial, Arts or any course, then share it.</div>}

      <div className="xl-list">
        {links?.map((l) => (
          <article className="adm-card xl" key={l.id}>
            <header className="xl__head">
              <div>
                <strong>{l.title}</strong>
                <small>
                  {l.subjects.join(', ')} · made {day(l.createdAt)}
                  {l.createdBy ? ` by ${l.createdBy}` : ''}
                </small>
              </div>
              <span className={`adm-chip ${l.closed ? 'is-draft' : 'is-live'}`}>{l.closed ? 'Closed' : 'Open'}</span>
            </header>

            <div className="xl__address">
              <code>{linkAddress(l.code)}</code>
              <button type="button" className="adm-btn" onClick={() => void copy(l.code)}>
                <Copy size={16} aria-hidden /> Copy
              </button>
            </div>

            <dl className="xl__stats">
              <div>
                <dt>Opened</dt>
                <dd>{l.opens}</dd>
              </div>
              <div>
                <dt>Finished</dt>
                <dd>{l.finished}</dd>
              </div>
              <div>
                <dt>Writing now</dt>
                <dd>{l.running}</dd>
              </div>
              <div>
                <dt>Average</dt>
                <dd>{l.average ?? '–'}</dd>
              </div>
              <div>
                <dt>Best</dt>
                <dd>{l.best ?? '–'}</dd>
              </div>
            </dl>
            <p className="adm-muted">
              {l.format === 'short' ? 'Short' : 'Full'}: {l.total} questions in {lengthText(l.minutes)} · each student can take this link once
              {l.closesAt ? ` · ${l.closed ? 'closed' : 'closes'} ${moment(l.closesAt)}` : ''}
            </p>

            <div className="adm-row-actions xl__actions">
              <button type="button" className="adm-btn adm-btn--primary" onClick={() => setViewing(l)}>
                <Users size={16} aria-hidden /> Results & messages
              </button>
              <a className="adm-btn" href={`https://wa.me/?text=${encodeURIComponent(message(l))}`} target="_blank" rel="noopener noreferrer">
                <MessageCircle size={16} aria-hidden /> WhatsApp
              </a>
              <a className="adm-btn" href={linkAddress(l.code)} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={16} aria-hidden /> Open
              </a>
              <button
                type="button"
                className="adm-btn"
                disabled={busy === l.id}
                onClick={() => {
                  // A link past its closing time is reopened without one.
                  if (l.closed) act(l.id, updateExamLink(l.id, { open: true, ...(l.closesAt && new Date(l.closesAt) <= new Date() ? { closesAt: null } : {}) }), 'Link opened.');
                  else act(l.id, updateExamLink(l.id, { open: false }), 'Link closed. Students already writing can finish.');
                }}
              >
                {l.closed ? <LockOpen size={16} aria-hidden /> : <Lock size={16} aria-hidden />} {l.closed ? 'Open again' : 'Close'}
              </button>
              {l.finished + l.running === 0 && (
                <button
                  type="button"
                  className="adm-btn adm-btn--danger-ghost"
                  disabled={busy === l.id}
                  onClick={() => window.confirm(`Delete “${l.title}”? The link will stop working.`) && act(l.id, deleteExamLink(l.id), 'Link deleted.')}
                >
                  <Trash2 size={16} aria-hidden /> Delete
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      {making && (
        <NewLink
          onClose={() => setMaking(false)}
          onMade={(code) => {
            setMaking(false);
            load();
            void copy(code);
          }}
        />
      )}
    </div>
  );
};
