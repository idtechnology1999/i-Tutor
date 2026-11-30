import React from 'react';
import { UsersRound } from 'lucide-react';
import { isWhatsappChannel } from '../../services/whatsapp';

/* After an exam link: join the i-Tutor WhatsApp group (or follow the channel). */

export const JoinWhatsApp: React.FC<{ link: string }> = ({ link }) => {
  const channel = isWhatsappChannel(link);
  return (
    <section className="ui-card take-share" aria-labelledby="take-join-title">
      <div>
        <h2 id="take-join-title">{channel ? 'Follow i-Tutor on WhatsApp' : 'Join our WhatsApp group'}</h2>
        <p className="take-share__words">Get new mock exams and JAMB tips on your phone.</p>
        {!channel && <p className="take-share__note">Other members of a WhatsApp group can see your phone number.</p>}
      </div>
      <div className="take-share__actions">
        <a className="ui-btn take-share__wa" href={link} target="_blank" rel="noopener noreferrer">
          <UsersRound size={18} aria-hidden /> {channel ? 'Follow the channel' : 'Join the group'}
        </a>
      </div>
    </section>
  );
};
