import { api, isLive } from './api';
import type { TeamMember } from './admin';

/* The team on the public website (GET /api/team). Demo mode reads the team
   the admin saved in this browser. */

export async function publicTeam(): Promise<TeamMember[]> {
  if (!isLive) {
    try {
      const team = JSON.parse(window.localStorage.getItem('itutor-team') ?? '[]') as TeamMember[];
      return team.sort((a, b) => a.order - b.order);
    } catch {
      return [];
    }
  }
  return api<TeamMember[]>('/api/team');
}

/* The menu and the homepage section both ask on page load: one request
   between them, kept for a minute. */
let shared: { at: number; team: Promise<TeamMember[]> } | null = null;
export const publicTeamShared = (): Promise<TeamMember[]> => {
  if (!shared || Date.now() - shared.at > 60_000) {
    shared = { at: Date.now(), team: publicTeam().catch(() => [] as TeamMember[]) };
  }
  return shared.team;
};
