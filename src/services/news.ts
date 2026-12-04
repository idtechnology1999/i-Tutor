import { api, isLive } from './api';

/** Admin: the news watcher, which searches the web for exam news and saves it as drafts (server: lib/news-watch). */
export interface NewsWatch {
  /** Drafts it found that are still waiting to be checked. */
  waiting: number;
  lastChecked: string | null;
  /** How many hours between searches. */
  every: number;
  /** False when the AI key is missing or NEWS_WATCH_HOURS is 0. */
  on: boolean;
}

const OFF: NewsWatch = { waiting: 0, lastChecked: null, every: 0, on: false };

export const newsWatch = (): Promise<NewsWatch> => (isLive ? api<NewsWatch>('/api/admin/news/found') : Promise.resolve(OFF));

/** "Check for news now": one search (about half a minute). */
export const scanNews = (): Promise<NewsWatch & { found: number }> =>
  isLive ? api<NewsWatch & { found: number }>('/api/admin/news/scan', { method: 'POST', timeout: 180_000 }) : Promise.resolve({ ...OFF, found: 0 });

/** Saves the photo from a news article's page on our server ("Use the article's photo"). */
export const articlePhoto = (url: string): Promise<{ image: string; sourceUrl: string }> =>
  isLive
    ? api<{ image: string; sourceUrl: string }>('/api/admin/news/photo', { method: 'POST', body: JSON.stringify({ url }), timeout: 60_000 })
    : Promise.reject(new Error('The article photo needs the live server.'));

/** Sent after news changes, so the menu count updates straight away. */
export const NEWS_CHANGED = 'itutor-news-changed';
