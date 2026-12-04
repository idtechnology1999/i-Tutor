import { api } from './api';

/* The WhatsApp group or channel students are invited to after an exam link
   (backend lib/whatsapp.ts). Set in Admin → Settings → WhatsApp. */

export const isWhatsappChannel = (link: string) => link.includes('/channel/');

export const getWhatsappLink = () => api<{ link: string }>('/api/admin/whatsapp').then((r) => r.link);

/** Takes the whole invitation as pasted; '' turns it off. Returns the saved link. */
export const saveWhatsappLink = (link: string) => api<{ link: string }>('/api/admin/whatsapp', { method: 'PUT', body: { link } }).then((r) => r.link);

/* The public link for the site's "Group" menu item (GET /api/whatsapp), fetched
   once per visit. '' while loading, when none is set, or on an older server. */
let publicLink: Promise<string> | null = null;
export const publicWhatsappLink = () =>
  (publicLink ??= api<{ link: string }>('/api/whatsapp')
    .then((r) => (typeof r.link === 'string' ? r.link : ''))
    .catch(() => ''));
