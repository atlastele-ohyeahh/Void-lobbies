export const GAME_MODES = ['solo', 'duo', 'squad'] as const;
export type GameMode = (typeof GAME_MODES)[number];
export const MODE_TEAM_SIZE: Record<GameMode, number> = { solo: 1, duo: 2, squad: 4 };

export const EVENT_KINDS = ['tournament', 'scrim'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const EVENT_STATUSES = [
  'draft', 'registration_open', 'registration_closed', 'live', 'completed', 'archived',
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const MATCH_STATUSES = ['scheduled', 'room_published', 'live', 'completed', 'cancelled'] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const REGISTRATION_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const ROLES = ['player', 'admin', 'superadmin'] as const;
export type Role = (typeof ROLES)[number];

export const DEFAULT_MAPS = ['Bermuda', 'Purgatory', 'Kalahari'] as const;

/** Single source of truth for week/month boundaries. */
export const LEADERBOARD_TIMEZONE = 'Asia/Kolkata';
export const WEEK_STARTS_ON = 'monday' as const;

export const THEME_IDS = [
  'system', 'void-dark', 'neon-pink', 'pure-white', 'graphite', 'purple-void', 'emerald', 'classic',
] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const TEAM_MAX_SIZE = 4;
export const TEAM_NAME_REGEX = /^[\p{L}\p{N} _.\-!]{3,24}$/u;
export const FF_UID_REGEX = /^\d{6,14}$/;
