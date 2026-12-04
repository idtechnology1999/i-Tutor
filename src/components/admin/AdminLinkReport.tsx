import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Copy, Download, LoaderCircle, Mail, Search, Send, Sparkles, X } from 'lucide-react';
import { downloadCsv } from '../../lib/report-export';
import { draftMessage, examLinkReport, lengthText, linkAddress, sendMessage } from '../../services/exam-links';
import type { AdminExamLink, LinkReport, LinkStudent, Tone } from '../../services/exam-links';
import { StudentAvatar } from '../web/StudentAvatar';
import type { AdminNav } from './AdminApp';
import { PageHead } from './AdminApp';

/* Admin → Exam links → Results & messages: how students engaged with one link,
   how they performed (by subject, school and student), and emails to them
   about their effort, typed or drafted by the AI. */

const moment = (iso: string) => new Date(iso).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Students choose their own names and schools: one starting with = must not run as a formula in Excel. */
const plain = (s: string) => (/^[=+\-@\t]/.test(s) ? `'${s}` : s);

const TONES: Array<{ id: Tone; label: string }> = [
  { id: 'encourage', label: 'Encourage' },
  { id: 'congratulate', label: 'Congratulate' },
  { id: 'advise', label: 'Give advice' },
];

/* ---------------------------------------------------------------- Message */

const Compose: React.FC<{ linkId: string; to: LinkStudent[]; nav: AdminNav; onSent: () => void }> = ({ linkId, to, nav, onSent }) => {
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [tone, setTone] = useState<Tone>('encourage');
  const [busy, setBusy] = useState<'' | 'ai' | 'send'>('');
  const [error, setError] = useState('');
  const ids = to.map((s) => s.id);

  const write = () => {
    if (text.trim() && !window.confirm('Replace what you’ve written with the AI’s draft?')) return;
    setBusy('ai');
    setError('');
    draftMessage(linkId, { attemptIds: ids, note: note.trim(), tone })
      .then((d) => {
        setSubject(d.subject);
        setText(d.text);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(''));
  };

  const send = () => {
    if (subject.trim().length < 2) return setError('Write a subject.');
    if (text.trim().length < 5) return setError('Write your message, or let the AI draft it.');
    if (!window.confirm(`Email ${to.length === 1 ? to[0].name : `${to.length} students`} now?`)) return;
    setBusy('send');
    setError('');
    sendMessage(linkId, { attemptIds: ids, subject: subject.trim(), text: text.trim() })
      .then((r) => {
        const parts = [
          r.sent ? `${r.sent} sent` : '',
          r.queued ? `${r.queued} on the way` : '',
          r.failed ? `${r.failed} failed` : '',
          r.skipped ? `${r.skipped} skipped (notifications off)` : '',
        ].filter(Boolean);
        nav.notify(`Email: ${parts.join(', ')}.`);
        if (r.failed && !r.sent) return setError('The email couldn’t be sent. Check the Brevo email settings and try again.');
        onSent();
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(''));
  };

  return (
    <div className="xlm">
      <div className="xlm__ai">
        <div className="xlm__tones" role="group" aria-label="What kind of message">
          {TONES.map((t) => (
            <button key={t.id} type="button" className={tone === t.id ? 'is-on' : ''} aria-pressed={tone === t.id} onClick={() => setTone(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <input className="adm-input" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Anything to mention? (optional)" aria-label="Anything the AI should mention" />
        <button type="button" className="adm-btn" onClick={write} disabled={busy !== ''}>
          {busy === 'ai' ? <LoaderCircle size={16} className="adm-spin" aria-hidden /> : <Sparkles size={16} aria-hidden />} {busy === 'ai' ? 'Writing…' : 'Write with AI'}
        </button>
      </div>
      <label className="adm-field">
        <span>Subject</span>
        <input className="adm-input" value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} placeholder="Well done on your exam" />
      </label>
      <label className="adm-field">
        <span>Message</span>
        <textarea className="adm-input adm-textarea" rows={9} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Hi {name},\n\nWell done for…'} />
      </label>
      <p className="adm-muted">{'{name}'} becomes each student’s first name and {'{score}'} their score out of 400. Read the AI’s draft before you send it.</p>
      {error && <p className="adm-error">{error}</p>}
      <button type="button" className="adm-btn adm-btn--primary" onClick={send} disabled={busy !== ''}>
        <Send size={16} aria-hidden /> {busy === 'send' ? 'Sending…' : to.length === 1 ? 'Send email' : `Send to ${to.length} students`}
      </button>
    </div>
  );
};

const Drawer: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);
  return (
    <div className="adm-drawer" onClick={onClose}>
      <aside className="adm-drawer__panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <header className="adm-drawer__head">
          <h2>{title}</h2>
          <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} aria-hidden />
          </button>
        </header>
        <div className="adm-drawer__body">{children}</div>
      </aside>
    </div>
  );
};

const Bar: React.FC<{ label: string; value: number; max: number; text: string }> = ({ label, value, max, text }) => (
  <li>
    <span>{label}</span>
    <i aria-hidden>
      <em style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} />
    </i>
    <b>{text}</b>
  </li>
);

/* ---------------------------------------------------------------- Student */

const StudentDetail: React.FC<{ s: LinkStudent; link: AdminExamLink; nav: AdminNav; onSent: () => void }> = ({ s, link, nav, onSent }) => (
  <>
    <div className="xls__who">
      <StudentAvatar photo={s.photo} gender={s.gender} name={s.name} size={48} />
      <div>
        <strong>{s.email}</strong>
        <small>
          {s.school || 'School not given'}
          {s.target ? ` · aiming for ${s.target}${s.course ? `, ${s.course}` : ''}` : ''}
        </small>
      </div>
    </div>

    <section className="xls">
      <h3>Performance</h3>
      {s.status === 'done' ? (
        <>
          <p>
            <b>{s.score}/400</b> · {s.correct} of {s.total} right · answered {s.answered} · {s.minutes} min{s.timeUp ? ' (time up)' : ''}
          </p>
          <ul className="xl-bars">
            {s.perSubject.map((p) => (
              <Bar key={p.subject} label={p.subject} value={p.score} max={100} text={`${p.score}% (${p.correct} of ${p.total})`} />
            ))}
          </ul>
          {s.weak.length > 0 && <p className="adm-muted">Missed most: {s.weak.map((w) => `${w.topic} (${w.subject}, ${w.missed})`).join('; ')}</p>}
        </>
      ) : (
        <p>
          Writing now: {s.answered} of {s.total} answered.
        </p>
      )}
    </section>

    <section className="xls">
      <h3>Engagement since starting</h3>
      <dl className="xls__facts">
        <div>
          <dt>Account</dt>
          <dd>
            {s.setUp ? 'Set up' : 'Not set up'}
            {s.newStudent ? ', new student' : ''}
            {s.premium ? ', Premium' : ''}
          </dd>
        </div>
        <div>
          <dt>AI prompts used</dt>
          <dd>{s.aiUsed}</dd>
        </div>
        <div>
          <dt>Other practice done</dt>
          <dd>{s.practised}</dd>
        </div>
        <div>
          <dt>Time on i-Tutor</dt>
          <dd>{s.minutesOnSite} min</dd>
        </div>
        <div>
          <dt>Review</dt>
          <dd>{s.review ? `${s.review.rating} of 5 stars` : 'None yet'}</dd>
        </div>
        <div>
          <dt>Last active</dt>
          <dd>{moment(s.lastActiveAt)}</dd>
        </div>
      </dl>
      {s.review && <p className="adm-muted">“{s.review.text}”</p>}
      <p className="adm-muted">
        Link: {linkAddress(link.code)}
        {s.otherLinks.length > 0 && <> · Also took: {s.otherLinks.map((o) => `${o.title} (${o.score === null ? 'writing' : `${o.score}/400`})`).join('; ')}</>}
      </p>
    </section>

    <section className="xls">
      <h3>Send an email</h3>
      <Compose linkId={link.id} to={[s]} nav={nav} onSent={onSent} />
    </section>

    {s.messages.length > 0 && (
      <section className="xls">
        <h3>Emails sent</h3>
        {s.messages.map((m) => (
          <details key={m.at} className="xls__mail">
            <summary>
              <b>{m.subject}</b>
              <small>
                {moment(m.at)} · {m.sentBy} · {m.status === 'sent' ? 'sent' : m.status === 'failed' ? 'not delivered' : 'sending'}
              </small>
            </summary>
            <p>{m.text}</p>
          </details>
        ))}
      </section>
    )}
  </>
);

/* ----------------------------------------------------------------- Report */

export const AdminLinkReport: React.FC<{ link: AdminExamLink; nav: AdminNav; onBack: () => void }> = ({ link, nav, onBack }) => {
  const [report, setReport] = useState<LinkReport | null>(null);
  const [error, setError] = useState('');
  const [find, setFind] = useState('');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState('');
  const [writing, setWriting] = useState(false);

  const load = useCallback(
    () =>
      examLinkReport(link.id)
        .then(setReport)
        .catch((e: Error) => setError(e.message)),
    [link.id],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const closeAll = useCallback(() => {
    setOpen('');
    setWriting(false);
  }, []);

  const students = report?.students ?? [];
  const q = find.trim().toLowerCase();
  const shown = q ? students.filter((s) => `${s.name} ${s.email} ${s.school} ${s.target}`.toLowerCase().includes(q)) : students;
  const picked = students.filter((s) => selected.has(s.id));
  const allShown = shown.length > 0 && shown.every((s) => selected.has(s.id));
  const student = students.find((s) => s.id === open);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const toggleAll = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const s of shown) if (allShown) next.delete(s.id);
      else next.add(s.id);
      return next;
    });

  const scoreOf = (s: LinkStudent, subject: string) => s.perSubject.find((p) => p.subject === subject)?.score ?? '';

  const download = () =>
    downloadCsv(`i-tutor-${link.code}-results.csv`, [
      ['Link', linkAddress(link.code)],
      ['Name', 'Email', 'School', 'Target school', 'Course', 'Score (400)', ...link.subjects.map((x) => `${x} (%)`), 'Correct', 'Questions', 'Answered', 'Minutes', 'Status', 'New student', 'Set up account', 'AI prompts', 'Other practice', 'Minutes on i-Tutor', 'Review stars', 'Emails sent', 'Started', 'Last active'],
      ...students.map((s) => [
        plain(s.name),
        plain(s.email),
        plain(s.school),
        plain(s.target),
        plain(s.course),
        s.status === 'done' ? s.score : '',
        ...link.subjects.map((x) => scoreOf(s, x)),
        s.status === 'done' ? s.correct : '',
        s.total,
        s.answered,
        s.minutes,
        s.status === 'done' ? (s.timeUp ? 'Time up' : 'Submitted') : 'Writing now',
        s.newStudent,
        s.setUp,
        s.aiUsed,
        s.practised,
        s.minutesOnSite,
        s.review?.rating ?? '',
        s.messages.filter((m) => m.status === 'sent').length,
        new Date(s.startedAt).toLocaleString('en-NG'),
        new Date(s.lastActiveAt).toLocaleString('en-NG'),
      ]),
    ]);

  const copy = () =>
    void navigator.clipboard
      .writeText(linkAddress(link.code))
      .then(() => nav.notify('Link copied.'))
      .catch(() => undefined);

  return (
    <div className="adm-page">
      <PageHead
        title={link.title}
        sub={`${link.subjects.join(', ')} · ${link.total} questions in ${lengthText(link)}`}
        actions={
          <>
            <button type="button" className="adm-btn" onClick={onBack}>
              <ArrowLeft size={16} aria-hidden /> All links
            </button>
            <button type="button" className="adm-btn" onClick={download} disabled={!students.length}>
              <Download size={16} aria-hidden /> Download
            </button>
          </>
        }
      />
      <div className="xl__address">
        <code>{linkAddress(link.code)}</code>
        <button type="button" className="adm-btn" onClick={copy}>
          <Copy size={16} aria-hidden /> Copy
        </button>
      </div>

      {error && <p className="adm-error">{error}</p>}
      {!report && !error && (
        <p className="adm-muted">
          <LoaderCircle size={14} className="adm-spin" aria-hidden /> Loading…
        </p>
      )}

      {report && (
        <div className="xl-panels">
          <section className="adm-card xl">
            <h2>Engagement</h2>
            <ul className="xl-bars">
              <Bar label="Opened the link" value={report.opens} max={report.opens} text={String(report.opens)} />
              <Bar label="Started" value={report.started} max={report.opens} text={String(report.started)} />
              <Bar label="Finished" value={report.finished} max={report.opens} text={String(report.finished)} />
              <Bar label="Used the AI" value={report.usedAi} max={report.opens} text={String(report.usedAi)} />
              <Bar label="Set up account" value={report.setUp} max={report.opens} text={String(report.setUp)} />
              <Bar label="Reviewed i-Tutor" value={report.reviewed} max={report.opens} text={String(report.reviewed)} />
            </ul>
          </section>
          <section className="adm-card xl">
            <h2>Performance</h2>
            <p className="adm-muted">
              Average <b>{report.average ?? '–'}</b> · best <b>{report.best ?? '–'}</b> (out of 400)
            </p>
            <ul className="xl-bars">
              {report.subjects.map((s) => (
                <Bar key={s.subject} label={s.subject} value={s.average} max={100} text={report.finished ? `${s.average}%` : '–'} />
              ))}
            </ul>
          </section>
          <section className="adm-card xl">
            <h2>Schools</h2>
            {report.schools.length ? (
              <ul className="xl-schools">
                {report.schools.slice(0, 8).map((s) => (
                  <li key={s.school}>
                    <button type="button" onClick={() => setFind(s.school)}>
                      {s.school}
                    </button>
                    <small>
                      {s.students} student{s.students === 1 ? '' : 's'} · average {s.average ?? '–'}/400
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="adm-muted">Nobody has given a school yet. Students can type it before they start.</p>
            )}
          </section>
        </div>
      )}

      {report && !students.length && <div className="adm-card xl-empty">Nobody has started this exam yet.</div>}
      {students.length > 0 && (
        <>
          <div className="xl-tools">
            <label className="adm-input adm-input--icon">
              <Search size={16} aria-hidden />
              <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Name, email or school" aria-label="Find students" />
            </label>
            <button type="button" className="adm-btn adm-btn--primary" disabled={!picked.length} onClick={() => setWriting(true)}>
              <Mail size={16} aria-hidden /> Email selected{picked.length ? ` (${picked.length})` : ''}
            </button>
          </div>
          <div className="xl-table">
            <table>
              <thead>
                <tr>
                  <th>
                    <input type="checkbox" checked={allShown} onChange={toggleAll} aria-label="Select everyone shown" />
                  </th>
                  <th>Student</th>
                  <th>School</th>
                  <th>Score</th>
                  {link.subjects.map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                  <th>Engagement</th>
                  <th>Emails</th>
                  <th>Started</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Select ${s.name}`} />
                    </td>
                    <td>
                      <button type="button" className="xl-name" onClick={() => setOpen(s.id)}>
                        {s.name}
                      </button>
                      <small>{s.email}</small>
                    </td>
                    <td>
                      {s.school || '–'}
                      {s.target && <small>Aiming for {s.target}</small>}
                    </td>
                    <td>
                      {s.status === 'done' ? (
                        <>
                          <strong>{s.score}/400</strong>
                          <small>
                            {s.minutes} min{s.timeUp ? ', time up' : ''}
                          </small>
                        </>
                      ) : (
                        <span className="adm-chip is-draft">Writing now</span>
                      )}
                    </td>
                    {link.subjects.map((x) => {
                      // Each subject's mark is out of 100, so it reads as a percentage.
                      const p = s.perSubject.find((q) => q.subject === x);
                      return (
                        <td key={x}>
                          {p ? (
                            <>
                              <strong>{p.score}%</strong>
                              <small>
                                {p.correct} of {p.total}
                              </small>
                            </>
                          ) : (
                            '–'
                          )}
                        </td>
                      );
                    })}
                    <td>
                      <span className={`adm-chip ${s.setUp ? 'is-live' : 'is-draft'}`}>{s.setUp ? 'Set up' : 'Not set up'}</span>
                      <small>
                        AI {s.aiUsed} · practice {s.practised}
                        {s.review ? ` · ${s.review.rating}★` : ''}
                      </small>
                    </td>
                    <td>{s.messages.filter((m) => m.status === 'sent').length || '–'}</td>
                    <td>{moment(s.startedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!shown.length && <p className="adm-muted">Nobody matches that.</p>}
        </>
      )}

      {student && (
        <Drawer title={student.name} onClose={closeAll}>
          <StudentDetail
            s={student}
            link={link}
            nav={nav}
            onSent={() => {
              closeAll();
              void load();
            }}
          />
        </Drawer>
      )}
      {writing && picked.length > 0 && (
        <Drawer title={picked.length === 1 ? `Email ${picked[0].name}` : `Email ${picked.length} students`} onClose={closeAll}>
          <Compose
            linkId={link.id}
            to={picked}
            nav={nav}
            onSent={() => {
              closeAll();
              setSelected(new Set());
              void load();
            }}
          />
        </Drawer>
      )}
    </div>
  );
};
