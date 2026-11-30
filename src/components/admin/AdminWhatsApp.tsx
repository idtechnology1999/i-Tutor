import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { getWhatsappLink, isWhatsappChannel, saveWhatsappLink } from '../../services/whatsapp';
import type { AdminNav } from './AdminApp';

/* Admin → Settings → WhatsApp: the group or channel students are invited to
   after an exam link, and in the result emails. */

export const WhatsAppCard: React.FC<{ nav: AdminNav }> = ({ nav }) => {
  const [saved, setSaved] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    getWhatsappLink()
      .then((l) => {
        if (!live) return;
        setSaved(l);
        setLink(l);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, []);

  const save = (value: string) => {
    setBusy(true);
    setError('');
    saveWhatsappLink(value)
      .then((l) => {
        setSaved(l);
        setLink(l);
        nav.notify(l ? 'WhatsApp link saved.' : 'WhatsApp invitation turned off.');
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(false));
  };

  return (
    <form
      className="adm-card"
      onSubmit={(e) => {
        e.preventDefault();
        save(link);
      }}
    >
      <h2 className="adm-card__title">Group or channel link</h2>
      <p className="adm-muted">Students see a Join button after an exam link, and in the result emails you send. Leave it empty to hide the button.</p>
      <label className="adm-field">
        <span>WhatsApp link</span>
        <input className="adm-input" value={link} maxLength={1000} onChange={(e) => setLink(e.target.value)} placeholder="https://chat.whatsapp.com/…" disabled={saved === null} />
      </label>
      {saved && !isWhatsappChannel(saved) && (
        <p className="adm-muted">
          Group members can see each other’s phone numbers. In WhatsApp, turn on “Approve new members” and let only admins send messages, or use a channel, which hides numbers.
        </p>
      )}
      {error && <p className="adm-error">{error}</p>}
      <div className="adm-row-actions">
        <button type="submit" className="adm-btn adm-btn--primary" disabled={busy || saved === null || link.trim() === saved}>
          {busy ? 'Saving…' : 'Save'}
        </button>
        {saved && (
          <a className="adm-btn" href={saved} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={16} aria-hidden /> Test the link
          </a>
        )}
        {saved && (
          <button type="button" className="adm-btn" disabled={busy} onClick={() => save('')}>
            Turn off
          </button>
        )}
      </div>
    </form>
  );
};
