import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Calculator, ChevronLeft, ChevronRight } from 'lucide-react';
import { ApiError } from '../../services/api';
import { saveSitting, submitSitting } from '../../services/exam-links';
import type { Sitting } from '../../services/exam-links';
import { ExamCalculator } from './ExamCalculator';
import { QuestionFigure } from './QuestionFigure';

/* The exam behind an exam link: the same CBT screen as CBTExamView, but the
   server owns the paper. Answers are saved to the account every few seconds
   (and kept on this device too), so a dead battery or another phone carries
   on where it stopped, with the clock still running. */

type Answers = Record<string, string>;

const SAVE_AFTER_MS = 3000;
const RETRY_MS = 6000;

const clock = (secs: number) => {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  return `${h ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
};

const deviceKey = (id: string) => `itutor-link-exam-${id}`;
const readDevice = (id: string): Answers => {
  try {
    return (JSON.parse(window.localStorage.getItem(deviceKey(id)) ?? '{}') as Answers | null) ?? {};
  } catch {
    return {};
  }
};
const writeDevice = (id: string, answers: Answers) => {
  try {
    window.localStorage.setItem(deviceKey(id), JSON.stringify(answers));
  } catch {
    /* storage blocked: the account copy still works */
  }
};
const clearDevice = (id: string) => {
  try {
    window.localStorage.removeItem(deviceKey(id));
  } catch {
    /* nothing kept */
  }
};

interface Props {
  title: string;
  name: string;
  sitting: Sitting;
  onDone: (result: Sitting) => void;
  onLeave: () => void;
}

export const LinkExamRoom: React.FC<Props> = ({ title, name, sitting, onDone, onLeave }) => {
  const { id, questions } = sitting;
  const total = questions.length;
  const subjects = [...new Set(questions.map((q) => q.subject))];
  // Answers on this device may be a few seconds newer than the account's.
  const [answers, setAnswers] = useState<Answers>(() => ({ ...sitting.answers, ...readDevice(id) }));
  const [subject, setSubject] = useState(subjects[0] ?? '');
  const [index, setIndex] = useState(0);
  const [deadline] = useState(() => Date.now() + sitting.secondsLeft * 1000);
  const [timeLeft, setTimeLeft] = useState(sitting.secondsLeft);
  const [confirm, setConfirm] = useState<null | 'submit' | 'exit'>(null);
  const [showCalculator, setShowCalculator] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sendError, setSendError] = useState('');

  const latest = useRef(answers);
  const sending = useRef(false);

  const submit = useCallback(() => {
    if (sending.current) return;
    sending.current = true;
    setConfirm(null);
    setSubmitting(true);
    submitSitting(id, latest.current)
      .then((result) => {
        clearDevice(id);
        onDone(result);
      })
      .catch((err: Error) => {
        sending.current = false;
        setSendError(err.message);
      });
  }, [id, onDone]);

  // Counts down to the end time, so time away still counts.
  useEffect(() => {
    const timer = window.setInterval(() => setTimeLeft(Math.max(0, Math.round((deadline - Date.now()) / 1000))), 1000);
    return () => window.clearInterval(timer);
  }, [deadline]);

  useEffect(() => {
    if (timeLeft <= 0) submit();
  }, [timeLeft, submit]);

  // Couldn't hand it in (no network): keep trying.
  useEffect(() => {
    if (!sendError) return;
    const timer = window.setTimeout(() => {
      setSendError('');
      submit();
    }, RETRY_MS);
    return () => window.clearTimeout(timer);
  }, [sendError, submit]);

  // Every answer is kept on this device at once, and on the account moments later.
  const [retry, setRetry] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    latest.current = answers;
    if (first.current) {
      first.current = false;
      return;
    }
    writeDevice(id, answers);
    let live = true;
    const timer = window.setTimeout(() => {
      if (sending.current) return;
      saveSitting(id, answers)
        .then(() => live && setUnsaved(false))
        .catch((err: Error) => {
          if (!live) return;
          // Ended somewhere else (time up, or handed in on another phone): show the result.
          if (err instanceof ApiError && err.status === 409) return submit();
          setUnsaved(true);
          window.setTimeout(() => live && setRetry((n) => n + 1), RETRY_MS);
        });
    }, SAVE_AFTER_MS);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [answers, id, retry, submit]);

  // The phone's Back button, a refresh and closing the tab all ask first.
  useEffect(() => {
    if (submitting) return;
    const guard = () => window.history.pushState({ examGuard: true }, '', window.location.href);
    guard();
    const onBack = () => {
      guard();
      setConfirm('exit');
    };
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('popstate', onBack);
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('popstate', onBack);
      window.removeEventListener('beforeunload', warn);
    };
  }, [submitting]);

  const subjectQs = questions.filter((q) => q.subject === subject);
  const question = subjectQs[index];
  const answered = questions.filter((q) => answers[q.id]).length;
  const last = index === subjectQs.length - 1;
  const nextSubject = subjects[subjects.indexOf(subject) + 1];
  const lowTime = timeLeft <= 5 * 60;

  const goTo = (i: number) => setIndex(Math.max(0, Math.min(subjectQs.length - 1, i)));
  const choose = (label: string) => question && setAnswers((prev) => ({ ...prev, [question.id]: label }));
  const switchSubject = (s: string) => {
    setSubject(s);
    setIndex(0);
  };

  // JAMB's keys: A–D to answer, N next, P previous, S submit.
  const onKey = useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    onKey.current = (e) => {
      if (submitting || confirm || !question) return;
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, .calc') || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const pick = 'abcde'.indexOf(key);
      if (pick >= 0 && question.options[pick]) choose(question.options[pick].label);
      else if (key === 'n' || key === 'arrowright') goTo(index + 1);
      else if (key === 'p' || key === 'arrowleft') goTo(index - 1);
      else if (key === 's') setConfirm('submit');
    };
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey.current(e);
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  if (submitting) {
    return (
      <div className="jamb-empty" role="status">
        <h1>{timeLeft <= 0 ? 'Time up' : 'Submitting your exam'}</h1>
        {sendError ? (
          <>
            <p>We couldn’t send your answers: {sendError} They’re safe on this phone. Keep this page open; we’re trying again.</p>
            <button
              type="button"
              className="ui-btn ui-btn--primary ui-btn--lg"
              onClick={() => {
                setSendError('');
                submit();
              }}
            >
              Try again now
            </button>
          </>
        ) : (
          <p>Marking your answers…</p>
        )}
      </div>
    );
  }

  return (
    <div className="jamb">
      <div className="jamb__head">
        <header className="jamb__top">
          <div className="jamb__brand jamb__brand--exit">
            <button type="button" className="jamb__leave" onClick={() => setConfirm('exit')} aria-label="Exit the exam">
              <ArrowLeft size={18} aria-hidden /> <span>Exit</span>
            </button>
            <div>
              <strong>{title}</strong>
              <span className="jamb__sub-desk">i-Tutor CBT</span>
              <span className="jamb__sub-phone">
                {answered} of {total} answered
              </span>
            </div>
          </div>
          <div className="jamb__candidate">
            <span className="jamb__photo" aria-hidden>
              {name.charAt(0).toUpperCase() || 'C'}
            </span>
            <span>
              <strong>{name || 'Candidate'}</strong>
              <small>
                {answered} of {total} answered
              </small>
            </span>
          </div>
          <div className={`jamb__time${lowTime ? ' is-low' : ''}`} role="timer" aria-label="Time left">
            <small>Time left</small>
            <strong>{clock(timeLeft)}</strong>
          </div>
          <button type="button" className="jamb__submit" onClick={() => setConfirm('submit')}>
            Submit
          </button>
        </header>

        <nav className="jamb__subjects" aria-label="Subjects">
          <span className="jamb__subjrow">
            {subjects.map((s) => {
              const qs = questions.filter((q) => q.subject === s);
              return (
                <button key={s} type="button" className={s === subject ? 'is-on' : ''} onClick={() => switchSubject(s)} aria-current={s === subject ? 'true' : undefined}>
                  {s}
                  <small>
                    {qs.filter((q) => answers[q.id]).length}/{qs.length}
                  </small>
                </button>
              );
            })}
          </span>
          <span className="jamb__tools">
            <button type="button" aria-label="Calculator" className={showCalculator ? 'is-on' : ''} onClick={() => setShowCalculator((v) => !v)} aria-pressed={showCalculator}>
              <Calculator size={16} aria-hidden /> <span className="jamb__toollabel">Calculator</span>
            </button>
          </span>
        </nav>
      </div>

      <main className="jamb__body">
        {unsaved && (
          <p className="jamb__note" role="status">
            Your network is weak. Your answers are safe on this phone and will be saved when it’s back.
          </p>
        )}
        {question && (
          <section className="jamb__question" aria-labelledby="jamb-q">
            <div className="jamb__qhead">
              <h2 id="jamb-q">
                {subject} · Question {index + 1} of {subjectQs.length}
              </h2>
            </div>
            <p className="jamb__text" key={question.id}>
              {question.question}
              {question.source && <span className="q-source"> ({question.source})</span>}
            </p>
            <QuestionFigure image={question.image} alt={question.imageAlt} />
            <div className="jamb__options" role="radiogroup" aria-labelledby="jamb-q">
              {question.options.map((o) => {
                const on = answers[question.id] === o.label;
                return (
                  <label key={o.label} className={`jamb__option${on ? ' is-on' : ''}`}>
                    <input type="radio" name={`q${question.id}`} checked={on} onChange={() => choose(o.label)} />
                    <b>{o.label}.</b>
                    <span>{o.text}</span>
                  </label>
                );
              })}
            </div>
          </section>
        )}

        <div className="jamb__nav">
          <button type="button" className="jamb__btn" onClick={() => goTo(index - 1)} disabled={index === 0}>
            <ChevronLeft size={18} aria-hidden /> Previous
          </button>
          {!last ? (
            <button type="button" className="jamb__btn" onClick={() => goTo(index + 1)}>
              Next <ChevronRight size={18} aria-hidden />
            </button>
          ) : nextSubject ? (
            <button type="button" className="jamb__btn" onClick={() => switchSubject(nextSubject)}>
              {nextSubject} <ChevronRight size={18} aria-hidden />
            </button>
          ) : (
            <p className="jamb__end">That’s the last question. When you’re ready, press Submit at the top.</p>
          )}
        </div>

        <div className="jamb__grid" role="group" aria-label={`${subject} questions`}>
          {subjectQs.map((q, i) => (
            <button
              key={q.id}
              type="button"
              className={`${i === index ? 'is-current' : ''}${answers[q.id] ? ' is-done' : ''}`}
              onClick={() => goTo(i)}
              aria-label={`Question ${i + 1}${answers[q.id] ? ', answered' : ''}`}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <p className="jamb__keys">Keys: A–D to answer · N next · P previous · S submit</p>
      </main>

      {showCalculator && <ExamCalculator onClose={() => setShowCalculator(false)} />}

      {confirm && (
        <div className="ui-overlay ui-overlay--center" onClick={() => setConfirm(null)}>
          <div className="ui-dialog" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            {confirm === 'submit' ? (
              <>
                <h2>Submit your exam?</h2>
                <p>
                  You answered <b>{answered}</b> of {total} questions.
                  {total - answered > 0 && ` ${total - answered} not answered.`} You can take this exam only once, and you can’t change your answers after you submit.
                </p>
                <div className="ui-dialog__actions">
                  <button type="button" className="ui-btn ui-btn--ghost" onClick={() => setConfirm(null)}>
                    Go back
                  </button>
                  <button type="button" className="ui-btn ui-btn--primary" onClick={submit}>
                    Yes, submit
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2>Leave the exam?</h2>
                <p>The clock keeps running. Open the same link to come back before the time is up. If you don’t, your answers so far are marked.</p>
                <div className="ui-dialog__actions">
                  <button type="button" className="ui-btn ui-btn--ghost" onClick={() => setConfirm(null)}>
                    Stay
                  </button>
                  <button
                    type="button"
                    className="ui-btn ui-btn--danger"
                    onClick={() => {
                      void saveSitting(id, answers).catch(() => undefined);
                      onLeave();
                    }}
                  >
                    Leave exam
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
