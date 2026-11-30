import { api } from './api';

/* The WhatsApp group or channel students are invited to after an exam link
   (backend lib/whatsapp.ts). Set in Admin → Settings → WhatsApp. */

export const isWhatsappChannel = (link: string) => link.includes('/channel/');

export const getWhatsappLink = () => api<{ link: string }>('/api/admin/whatsapp').then((r) => r.link);

/** Takes the whole invitation as pasted; '' turns it off. Returns the saved link. */
export const saveWhatsappLink = (link: string) => api<{ link: string }>('/api/admin/whatsapp', { method: 'PUT', body: { link } }).then((r) => r.link);
