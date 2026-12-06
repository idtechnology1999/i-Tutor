import { api, isLive } from './api';

/* Admin → AI credits: give students AI credits that last 30 days
   (server: routes/admin/credits.ts). Live server only. */

export type GiftStatus = 'active' | 'used' | 'expired';
export type GiftGroup = 'all' | 'free' | 'premium' | 'active';

export interface Gift {
  id: string;
  student: string;
  contact: string;
  credits: number;
  left: number;
  reason: string;
  givenBy: string;
  givenAt: string;
  expiresAt: string;
  status: GiftStatus;
}

export interface GroupGift {
  batch: string;
  /** "All students · Christmas gift". */
  reason: string;
  credits: number;
  students: number;
  left: number;
  givenBy: string;
  givenAt: string;
  expiresAt: string;
  status: GiftStatus;
}

export interface GiftsOverview {
  days: number;
  counts: Record<GiftGroup, number>;
  active: { credits: number; gifts: number };
  gifts: Gift[];
  groups: GroupGift[];
}

export interface StudentMatch {
  id: string;
  fullName: string;
  phoneOrEmail: string;
  plan: 'free' | 'premium';
  /** They confirmed their email or phone when signing up. */
  verified?: boolean;
  /** What the admin typed is exactly this account's email or phone number. */
  exact?: boolean;
}

const offline = () => Promise.reject(new Error('Giving AI credits needs the live server.'));

export const getGifts = (): Promise<GiftsOverview> => (isLive ? api<GiftsOverview>('/api/admin/credits') : offline());

export const findStudents = (q: string): Promise<StudentMatch[]> =>
  isLive ? api<StudentMatch[]>(`/api/admin/credits/students?q=${encodeURIComponent(q)}`) : offline();

export const giveCredits = (input: { userId: string; email?: string; credits: number; reason: string; tell: boolean }) =>
  isLive ? api<{ id: string; expiresAt: string }>('/api/admin/credits', { method: 'POST', body: input }) : offline();

export const giveCreditsToGroup = (input: { credits: number; reason: string; who: GiftGroup; tell: boolean }) =>
  isLive ? api<{ students: number; expiresAt: string }>('/api/admin/credits/all', { method: 'POST', body: input, timeout: 60_000 }) : offline();

export const cancelGift = (id: string) => (isLive ? api<void>(`/api/admin/credits/${id}/cancel`, { method: 'POST' }) : offline());

export const cancelGroupGift = (batch: string) => (isLive ? api<void>(`/api/admin/credits/batch/${batch}/cancel`, { method: 'POST' }) : offline());
