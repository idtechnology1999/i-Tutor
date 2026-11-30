import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Copy, Download, ExternalLink, LoaderCircle, Lock, LockOpen, MessageCircle, Plus, Trash2, Users, X } from 'lucide-react';
import { CMS_SUBJECTS, useCms } from '../../lib/cms';
import { downloadCsv } from '../../lib/report-export';
import { createExamLink, deleteExamLink, examLinkResults, linkAddress, listExamLinks, updateExamLink } from '../../services/exam-links';
import type { AdminExamLink, ExamLinkResult } from '../../services/exam-links';
import type { AdminNav } from './AdminApp';
import { PageHead } from './AdminApp';

/* Admin → Exam links: makes a link to a real JAMB-format exam (4 subjects,
   180 questions, 2 hours) to share on WhatsApp and elsewhere. Students sign
   in with Google and take it once, each with their own random past questions. */

const GROUPS = [
  { name: 'Science', subjects: ['English', 'Mathematics', 'Physics', 'Chemistry'] },
  { name: 'Medical & Life Science', subjects: ['English', 'Biology', 'Physics', 'Chemistry'] },
  { name: 'Commercial', subjects: ['English', 'Mathematics', 'Economics', 'Accounting'] },
  { name: 'Arts', subjects: ['English', 'Literature', 'Government', 'CRS'] },
];

const day = (iso: string) => new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
const moment = (iso: string) => new Date(iso).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Students choose their own names: one starting with = must not run as a formula in Excel. */
const plain = (s: string) => (/^[=+\-@	]/.test(s) ? `'${s}` : s);

/* ----------------------------------------------------------------- Create */

const NewLink: React.FC<{ onClose: () => void; onMade: (code: string) => void }> = ({ onClose, onMade }) => {
  const { courses, facultySets } = useCms();
  const [group, setGroup] = useState(GROUPS[0].name);
  const [subjects, setSubjects] = useState<string[]>(GROUPS[0].subjects);
  const [title, setTitle] = useState('Science JAMB Mock Exam');
  /** Until the admin types their own title, it follows the group. */
  const [ownTitle, setOwnTitle] = useState(false);
  const [once, setOnce] = useState<'ever' | 'link'>('ever');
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
    if (!ownTitle) setTitle(`${name} JAMB Mock Exam`);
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
    createExamLink({ title: title.trim(), group, subjects, once, closesAt: closes ? new Date(closes).toISOString() : null })
      .then((r) => onMade(r.code))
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
            <p className="adm-muted">English 60 questions, the others 40 each: 180 questions in 2 hours, like JAMB.</p>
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
            <span>How many times can one account take it?</span>
            <select className="adm-input" value={once} onChange={(e) => setOnce(e.target.value as 'ever' | 'link')}>
              <option value="ever">Once ever: not if they’ve taken any exam link before</option>
              <option value="link">Once on this link, even if they’ve taken another</option>
            </select>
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

/* ---------------------------------------------------------------- Results */

const Results: React.FC<{ link: AdminExamLink; onBack: () => void }> = ({ link, onBack }) => {
  const [rows, setRows] = useState<ExamLinkResult[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    examLinkResults(link.id)
      .then((r) => live && setRows(r))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [link.id]);

  const scoreOf = (r: ExamLinkResult, s: string) => r.perSubject.find((p) => p.subject === s)?.score ?? '';

  const download = () =>
    rows &&
    downloadCsv(`i-tutor-${link.code}-results.csv`, [
      ['Name', 'Email', 'Score (400)', ...link.subjects, 'Correct', 'Questions', 'Answered', 'Status', 'New student', 'Set up account', 'Started', 'Submitted'],
      ...rows.map((r) => [
        plain(r.name),
        plain(r.email),
        r.status === 'done' ? r.score : '',
        ...link.subjects.map((s) => scoreOf(r, s)),
        r.status === 'done' ? r.correct : '',
        r.total,
        r.answered,
        r.status === 'done' ? (r.timeUp ? 'Time up' : 'Submitted') : 'Writing now',
        r.newStudent ? 'Yes' : 'No',
        r.setUp ? 'Yes' : 'No',
        new Date(r.startedAt).toLocaleString('en-NG'),
        r.submittedAt ? new Date(r.submittedAt).toLocaleString('en-NG') : '',
      ]),
    ]);

  return (
    <div className="adm-page">
      <PageHead
        title={link.title}
        sub={`${link.subjects.join(', ')}. Highest score first.`}
        actions={
          <>
            <button type="button" className="adm-btn" onClick={onBack}>
              <ArrowLeft size={16} aria-hidden /> All links
            </button>
            <button type="button" className="adm-btn adm-btn--primary" onClick={download} disabled={!rows?.length}>
              <Download size={16} aria-hidden /> Download
            </button>
          </>
        }
      />
      {error && <p className="adm-error">{error}</p>}
      {!rows && !error && (
        <p className="adm-muted">
          <LoaderCircle size={14} className="adm-spin" aria-hidden /> Loading…
        </p>
      )}
      {rows?.length === 0 && <div className="adm-card xl-empty">Nobody has started this exam yet.</div>}
      {!!rows?.length && (
        <div className="xl-table">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Student</th>
                <th>Score</th>
                {link.subjects.map((s) => (
                  <th key={s}>{s}</th>
                ))}
                <th>Account</th>
                <th>Started</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id}>
                  <td>{i + 1}</td>
                  <td>
                    <strong>{r.name}</strong>
                    <small>{r.email}</small>
                  </td>
                  <td>
                    {r.status === 'done' ? (
                      <>
                        <strong>{r.score}/400</strong>
                        <small>
                          {r.correct} of {r.total} right{r.timeUp ? ', time up' : ''}
                        </small>
                      </>
                    ) : (
                      <span className="adm-chip is-draft">Writing now</span>
                    )}
                  </td>
                  {link.subjects.map((s) => (
                    <td key={s}>{scoreOf(r, s)}</td>
                  ))}
                  <td>
                    {r.setUp ? <span className="adm-chip is-live">Set up</span> : <span className="adm-chip is-draft">Not set up</span>}
                    {r.newStudent && <small>New student</small>}
                  </td>
                  <td>{moment(r.startedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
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
    `${l.title}: a free JAMB mock exam on i-Tutor (${l.subjects.join(', ')}). 180 questions, 2 hours, one attempt. Sign in with Google and start:\n${linkAddress(l.code)}`;

  if (viewing) return <Results link={viewing} onBack={() => setViewing(null)} />;

  return (
    <div className="adm-page">
      <PageHead
        title="Exam links"
        sub="Share a full JAMB exam with one link. Students sign in with Google and take it once. Each gets their own random past questions."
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
              {l.once === 'ever' ? 'Once ever per account' : 'Once per account on this link'}
              {l.closesAt ? ` · ${l.closed ? 'closed' : 'closes'} ${moment(l.closesAt)}` : ''}
            </p>

            <div className="adm-row-actions xl__actions">
              <button type="button" className="adm-btn adm-btn--primary" onClick={() => setViewing(l)}>
                <Users size={16} aria-hidden /> Results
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
