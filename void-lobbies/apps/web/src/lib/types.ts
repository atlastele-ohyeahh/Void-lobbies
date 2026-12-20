import type { EventKind, EventStatus, GameMode } from '@void/shared';

export interface EventItem {
  id: string; kind: EventKind; name: string; description: string; mode: GameMode; status: EventStatus;
  bannerURL: string | null; registrationOpensAt: string; registrationClosesAt: string; startsAt: string;
  maxParticipants: number; registeredCount: number; approvedCount: number; matchCount: number; maps: string[];
  winners?: { first: { name: string; points: number } | null; second: { name: string; points: number } | null; mvp: { name: string; mvpMatches: number } | null } | null;
}
export interface TeamView {
  id: string; name: string; logoURL: string | null; captainId: string; memberCount: number; locked: boolean;
  members: { uid: string; displayName: string; photoURL: string | null }[];
}
export interface MyRegistration { id: string; tournamentId: string; tournamentName: string; status: string; teamName: string | null; captainId: string }

export interface MatchItem {
  id: string; tournamentId: string; matchNumber: number; name: string; map: string; startsAt: string;
  status: 'scheduled' | 'room_published' | 'live' | 'completed' | 'cancelled'; lobby: string | null;
  resultsStatus: string; roomAvailable: boolean;
}
