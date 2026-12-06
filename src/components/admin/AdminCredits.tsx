import React, { useEffect, useState } from 'react';
import { BadgeCheck, Gift, Search, TriangleAlert, UsersRound, X } from 'lucide-react';
import { cancelGift, cancelGroupGift, findStudents, getGifts, giveCredits, giveCreditsToGroup } from '../../services/credit-gifts';
import type { GiftGroup, GiftStatus, GiftsOverview, StudentMatch } from '../../services/credit-gifts';
import type { AdminNav } from './AdminApp';
import { PageHead } from './AdminApp';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/* Admin → AI credits (super admin). Give AI credits to one student, e.g. a
   reward for referring friends, or to a whole group at once. Each gift lasts
   30 days from the day it's given; what's left then expires. Gift credits are
   used before the student's other credits. */

const AMOUNTS = [20, 50, 100, 300];
const REASONS = ['Referral reward', 'Competition prize', 'Thank you', 'Sorry for the trouble'];
const GROUPS: Array<[GiftGroup, string]> = [
  ['all', 'All students'],
  ['free', 'Students on the free plan'],
  ['premium', 'Premium students'],
  ['active', 'Students active in the last 30 days'],
];

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const until = (days: number) => day(new Date(Date.now() + days * 86_400_000).toISOString());
const n = (v: number) => v.toLocaleString('en-NG');

const STATUS: Record<GiftStatus, [string, string]> = {
  active: ['is-live', 'Active'],
  used: ['is-draft', 'Used up'],
  expired: ['is-draft', 'Expired'],
};

/** A number of credits: quick picks or any amount. */
const Amount: React.FC<{ value: number; onChange: (v: number) => void }> = ({ value, onChange }) => (
  <div className="adm-field">
    <span>AI credits</span>
    <div className="adm-gift__picks">
      {AMOUNTS.map((a) => (
        <button key={a} type="button" className={`adm-btn${value === a ? ' adm-btn--primary' : ''}`} onClick={() => onChange(a)}>
          {a}
        </button>
      ))}
      <input
        className="adm-input adm-gift__amount"
        type="number"
        min={1}
        max={10000}
        value={value || ''}
        onChange={(e) => onChange(Math.max(0, Math.min(10000, Math.floor(Number(e.target.value) || 0))))}
        aria-label="Any number of credits"
        placeholder="Other"
      />
    </div>
    <small className="adm-muted">A tutor question uses 1 credit; a Classroom lesson uses 3.</small>
  </div>
);

const Reason: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <label className="adm-field">
    <span>Why (the student sees this)</span>
    <input className="adm-input" value={value} maxLength={120} onChange={(e) => onChange(e.target.value)} placeholder="e.g. Referral reward" />
    <div className="adm-gift__picks">
      {REASONS.map((r) => (
        <button key={r} type="button" className="adm-chip is-draft adm-gift__reason" onClick={() => onChange(r)}>
          {r}
        </button>
      ))}
    </div>
  </label>
);

export const AdminCredits: React.FC<{ nav: AdminNav }> = ({ nav }) => {
  const [data, setData] = useState<GiftsOverview | null>(null);
  const [error, setError] = useState('');
  const load = () =>
    getGifts()
      .then(setData)
      .catch((e: Error) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);
  const days = data?.days ?? 30;

  /* ------------------------------------------------- One student */
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<StudentMatch[]>([]);
  const [student, setStudent] = useState<StudentMatch | null>(null);
  const [amount, setAmount] = useState(50);
  const [reason, setReason] = useState('Referral reward');
  const [tell, setTell] = useState(true);
  const [busy, setBusy] = useState(false);
  const [oneError, setOneError] = useState('');
  // What was searched last, so "no account uses this email" isn't shown while still checking.
  const [searched, setSearched] = useState('');
  // The email or phone number typed, when it picked the student: the server checks it again.
  const [typedEmail, setTypedEmail] = useState('');
  const typed = query.trim();
  const isEmail = EMAIL.test(typed);

  useEffect(() => {
    if (student || typed.length < 2) return setMatches([]);
    let live = true;
    const t = window.setTimeout(() => {
      findStudents(typed)
        .then((m) => {
          if (!live) return;
          setMatches(m);
          setSearched(typed);
          // A full email that belongs to an account picks that student straight away.
          const hit = m.find((x) => x.exact);
          if (hit && EMAIL.test(typed)) {
            setStudent(hit);
            setTypedEmail(typed);
          }
        })
        .catch(() => live && setMatches([]));
    }, 300);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [typed, student]);

  const giveOne = () => {
    if (!student) return setOneError('Pick a student first.');
    if (amount < 1) return setOneError('Enter how many credits to give.');
    if (reason.trim().length < 2) return setOneError('Say why you’re giving them.');
    setBusy(true);
    setOneError('');
    giveCredits({ userId: student.id, email: typedEmail || undefined, credits: amount, reason: reason.trim(), tell })
      .then((r) => {
        nav.notify(`${student.fullName} got ${n(amount)} AI credits, usable until ${day(r.expiresAt)}.`);
        setStudent(null);
        setTypedEmail('');
        setQuery('');
        void load();
      })
      .catch((e: Error) => setOneError(e.message))
      .finally(() => setBusy(false));
  };

  /* ------------------------------------------------- A group */
  const [who, setWho] = useState<GiftGroup>('all');
  const [groupAmount, setGroupAmount] = useState(20);
  const [groupReason, setGroupReason] = useState('');
  const [groupTell, setGroupTell] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [groupBusy, setGroupBusy] = useState(false);
  const [groupError, setGroupError] = useState('');
  const groupSize = data?.counts[who] ?? 0;

  const askGroup = () => {
    if (groupAmount < 1) return setGroupError('Enter how many credits each student gets.');
    if (groupReason.trim().length < 2) return setGroupError('Say why you’re giving them (e.g. “Exam season gift”).');
    if (!groupSize) return setGroupError('No students match that group yet.');
    setGroupError('');
    setConfirming(true);
  };
  const giveGroup = () => {
    setGroupBusy(true);
    giveCreditsToGroup({ credits: groupAmount, reason: groupReason.trim(), who, tell: groupTell })
      .then((r) => {
        nav.notify(`${n(r.students)} students got ${n(groupAmount)} AI credits each, usable until ${day(r.expiresAt)}.`);
        setConfirming(false);
        setGroupReason('');
        void load();
      })
      .catch((e: Error) => setGroupError(e.message))
      .finally(() => setGroupBusy(false));
  };

  const takeBack = (what: string, run: () => Promise<void>) => {
    if (!window.confirm(`Take back the unused credits of ${what}? Students can’t use them after this.`)) return;
    run()
      .then(() => {
        nav.notify('Unused credits taken back.');
        void load();
      })
      .catch((e: Error) => nav.notify(e.message));
  };

  return (
    <div className="adm-page adm-gift">
      <PageHead
        title="AI credits"
        sub={`Reward a student, or everyone at once, with AI credits. Each gift lasts ${days} days from the day you give it; whatever is left then expires. Students use gift credits first.`}
      />

      {error && <p className="adm-error">{error}</p>}

      <div className="adm-gift__stats">
        <div>
          <Gift size={20} aria-hidden />
          <b>{data ? n(data.active.credits) : '–'}</b>
          <span>gift credits students can still use</span>
        </div>
        <div>
          <UsersRound size={20} aria-hidden />
          <b>{data ? n(data.active.gifts) : '–'}</b>
          <span>active gifts</span>
        </div>
      </div>

      <div className="adm-grid-2 adm-gift__forms">
        {/* ------------------------------------------- One student */}
        <form
          className="adm-card"
          onSubmit={(e) => {
            e.preventDefault();
            giveOne();
          }}
        >
          <h2 className="adm-card__title">Give to one student</h2>
          <p className="adm-muted">For example, a student who brought their friends to i-Tutor.</p>

          <div className="adm-field">
            <span>Student</span>
            {student ? (
              <div className="adm-gift__picked">
                <span>
                  <strong>{student.fullName}</strong>
                  <small>
                    {student.phoneOrEmail} · {student.plan === 'premium' ? 'Premium' : 'Free plan'}
                  </small>
                  {typedEmail ? (
                    <small className="adm-gift__ok">
                      <BadgeCheck size={15} aria-hidden /> Email matches an i-Tutor account
                      {student.verified === false ? ' (they haven’t confirmed it yet)' : ''}
                    </small>
                  ) : (
                    student.verified === false && <small className="adm-gift__warn">They haven’t confirmed their email or phone yet.</small>
                  )}
                </span>
                <button
                  type="button"
                  className="adm-btn"
                  onClick={() => {
                    setStudent(null);
                    setTypedEmail('');
                  }}
                  aria-label="Choose someone else"
                >
                  <X size={16} aria-hidden /> Change
                </button>
              </div>
            ) : (
              <>
                <label className="adm-gift__search">
                  <Search size={17} aria-hidden />
                  <input className="adm-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Student’s email (or name)" aria-label="Find a student" type="search" autoComplete="off" />
                </label>
                {isEmail && searched === typed && !matches.some((m) => m.exact) && (
                  <p className="adm-gift__warn" role="status">
                    <TriangleAlert size={16} aria-hidden /> No i-Tutor account uses <b>{typed}</b>. Check the spelling, or ask the student which email they signed up
                    with.{matches.length > 0 ? ' Did you mean one of these?' : ''}
                  </p>
                )}
                {matches.length > 0 && (
                  <ul className="adm-gift__matches">
                    {matches.map((m) => (
                      <li key={m.id}>
                        <button type="button" onClick={() => setStudent(m)}>
                          <strong>{m.fullName}</strong>
                          <small>
                            {m.phoneOrEmail} · {m.plan === 'premium' ? 'Premium' : 'Free plan'}
                          </small>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {!isEmail && searched === typed && typed.length >= 2 && matches.length === 0 && (
                  <small className="adm-muted">No student matches “{typed}” yet. Try their full email.</small>
                )}
              </>
            )}
          </div>

          <Amount value={amount} onChange={setAmount} />
          <Reason value={reason} onChange={setReason} />

          <label className="adm-gift__tell">
            <input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} />
            Tell the student (email or SMS, and a phone notification if they allowed them)
          </label>

          {student && amount > 0 && (
            <p className="adm-gift__summary">
              {student.fullName} gets <b>{n(amount)} AI credits</b>, usable until <b>{until(days)}</b>.
            </p>
          )}
          {oneError && <p className="adm-error">{oneError}</p>}
          <div className="adm-row-actions">
            <button type="submit" className="adm-btn adm-btn--primary" disabled={busy || !student}>
              <Gift size={16} aria-hidden /> {busy ? 'Giving…' : 'Give credits'}
            </button>
          </div>
        </form>

        {/* ------------------------------------------- A group */}
        <form
          className="adm-card"
          onSubmit={(e) => {
            e.preventDefault();
            askGroup();
          }}
        >
          <h2 className="adm-card__title">Give to many students</h2>
          <p className="adm-muted">Every student in the group gets the same number of credits, for {days} days.</p>

          <label className="adm-field">
            <span>Who</span>
            <select className="adm-input" value={who} onChange={(e) => (setWho(e.target.value as GiftGroup), setConfirming(false))}>
              {GROUPS.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                  {data ? ` (${n(data.counts[id] ?? 0)})` : ''}
                </option>
              ))}
            </select>
          </label>

          <Amount value={groupAmount} onChange={(v) => (setGroupAmount(v), setConfirming(false))} />
          <label className="adm-field">
            <span>Why (the students see this)</span>
            <input className="adm-input" value={groupReason} maxLength={120} onChange={(e) => setGroupReason(e.target.value)} placeholder="e.g. Exam season gift" />
          </label>

          <label className="adm-gift__tell">
            <input type="checkbox" checked={groupTell} onChange={(e) => setGroupTell(e.target.checked)} />
            Send a phone notification to students who allowed them
          </label>

          {groupError && <p className="adm-error">{groupError}</p>}
          {confirming ? (
            <div className="adm-note">
              <p>
                Give <b>{n(groupAmount)} AI credits</b> each to <b>{n(groupSize)} students</b> ({n(groupAmount * groupSize)} in total), usable until{' '}
                <b>{until(days)}</b>?
              </p>
              <div className="adm-row-actions">
                <button type="button" className="adm-btn adm-btn--primary" disabled={groupBusy} onClick={giveGroup}>
                  {groupBusy ? 'Giving…' : 'Yes, give credits'}
                </button>
                <button type="button" className="adm-btn" disabled={groupBusy} onClick={() => setConfirming(false)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="adm-row-actions">
              <button type="submit" className="adm-btn adm-btn--primary" disabled={!data}>
                <UsersRound size={16} aria-hidden /> Give to {data ? n(groupSize) : '…'} students
              </button>
            </div>
          )}
        </form>
      </div>

      {/* --------------------------------------------- History */}
      {data && data.groups.length > 0 && (
        <section className="adm-card adm-gift__history">
          <h2 className="adm-card__title">Given to groups</h2>
          <div className="adm-gift__table" role="table">
            <div className="adm-gift__row is-head" role="row">
              <span>Group and reason</span>
              <span>Each</span>
              <span>Unused</span>
              <span>Given</span>
              <span>Ends</span>
              <span>Status</span>
              <span />
            </div>
            {data.groups.map((g) => (
              <div className="adm-gift__row" role="row" key={g.batch}>
                <span>
                  <strong>{g.reason}</strong>
                  <small>{n(g.students)} students</small>
                </span>
                <span data-label="Each">{n(g.credits)}</span>
                <span data-label="Unused">{n(g.left)}</span>
                <span data-label="Given">
                  {day(g.givenAt)}
                  <small>by {g.givenBy}</small>
                </span>
                <span data-label="Ends">{day(g.expiresAt)}</span>
                <span>
                  <em className={`adm-chip ${STATUS[g.status][0]}`}>{STATUS[g.status][1]}</em>
                </span>
                <span>
                  {g.status === 'active' && (
                    <button type="button" className="adm-btn adm-btn--danger-ghost" onClick={() => takeBack('this group gift', () => cancelGroupGift(g.batch))}>
                      Take back
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {data && (
        <section className="adm-card adm-gift__history">
          <h2 className="adm-card__title">Given to one student</h2>
          {data.gifts.length === 0 ? (
            <p className="adm-muted">No gifts yet. Give a student credits above and it shows here.</p>
          ) : (
            <div className="adm-gift__table" role="table">
              <div className="adm-gift__row is-head" role="row">
                <span>Student and reason</span>
                <span>Credits</span>
                <span>Left</span>
                <span>Given</span>
                <span>Ends</span>
                <span>Status</span>
                <span />
              </div>
              {data.gifts.map((g) => (
                <div className="adm-gift__row" role="row" key={g.id}>
                  <span>
                    <strong>{g.student}</strong>
                    <small>
                      {g.reason}
                      {g.contact ? ` · ${g.contact}` : ''}
                    </small>
                  </span>
                  <span data-label="Credits">{n(g.credits)}</span>
                  <span data-label="Left">{n(g.left)}</span>
                  <span data-label="Given">
                    {day(g.givenAt)}
                    <small>by {g.givenBy}</small>
                  </span>
                  <span data-label="Ends">{day(g.expiresAt)}</span>
                  <span>
                    <em className={`adm-chip ${STATUS[g.status][0]}`}>{STATUS[g.status][1]}</em>
                  </span>
                  <span>
                    {g.status === 'active' && (
                      <button type="button" className="adm-btn adm-btn--danger-ghost" onClick={() => takeBack(`${g.student}’s gift`, () => cancelGift(g.id))}>
                        Take back
                      </button>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
