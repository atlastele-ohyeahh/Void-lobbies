import { z } from 'zod';
import { EVENT_KINDS, GAME_MODES, TEAM_NAME_REGEX, THEME_IDS } from './constants';
import { scoringConfigSchema } from './scoring';

const iso = z.string().datetime({ offset: true });

export const profileUpdateSchema = z
  .object({
    displayName: z.string().trim().min(2).max(24).optional(),
    themePref: z.enum(THEME_IDS).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const teamCreateSchema = z.object({
  name: z.string().trim().regex(TEAM_NAME_REGEX, 'Use 3 to 24 letters, numbers, spaces or . _ - !'),
});
export const teamInviteSchema = z.object({ ffUid: z.string().trim().regex(/^\d{6,14}$/, 'Enter a 6 to 14 digit Free Fire UID') });

export const tournamentInputSchema = z
  .object({
    kind: z.enum(EVENT_KINDS),
    name: z.string().trim().min(3).max(60),
    description: z.string().trim().max(2000).default(''),
    mode: z.enum(GAME_MODES),
    registrationOpensAt: iso,
    registrationClosesAt: iso,
    startsAt: iso,
    maxParticipants: z.number().int().min(2).max(500),
    matchCount: z.number().int().min(1).max(30),
    maps: z.array(z.string().trim().min(2).max(30)).min(1).max(10),
    bannerPath: z.string().regex(/^banners\/[\w.\-]+$/).nullable().optional(),
    scoring: scoringConfigSchema.optional(),
  })
  .refine((v) => new Date(v.registrationOpensAt) < new Date(v.registrationClosesAt), {
    message: 'Registration must close after it opens', path: ['registrationClosesAt'],
  })
  .refine((v) => new Date(v.registrationClosesAt) <= new Date(v.startsAt), {
    message: 'Registration must close before the event starts', path: ['startsAt'],
  });
export type TournamentInput = z.infer<typeof tournamentInputSchema>;

export const registrationCreateSchema = z.object({
  teamId: z.string().min(1).optional(),
  participantUids: z.array(z.string().min(1)).min(1).max(4).optional(),
});

export const matchInputSchema = z.object({
  tournamentId: z.string().min(1),
  matchNumber: z.number().int().min(1).max(30),
  name: z.string().trim().min(2).max(60).optional(),
  map: z.string().trim().min(2).max(30),
  startsAt: iso,
  lobby: z.string().trim().max(10).optional(),
});
export type MatchInput = z.infer<typeof matchInputSchema>;

export const roomInputSchema = z.object({
  roomId: z.string().trim().regex(/^[A-Za-z0-9\-]{3,20}$/, 'Room ID: 3 to 20 letters, digits or dashes'),
  roomPassword: z.string().trim().min(1).max(30),
  publishAt: iso.nullable().optional(),
});
export type RoomInput = z.infer<typeof roomInputSchema>;

export const resultsInputSchema = z
  .object({
    entries: z
      .array(z.object({
        registrationId: z.string().min(1),
        placement: z.number().int().min(1).max(500),
        players: z.array(z.object({ uid: z.string().min(1), kills: z.number().int().min(0).max(60) })).max(4),
      }))
      .min(1).max(500),
    reason: z.string().trim().max(300).optional(),
  });
export type ResultsInput = z.infer<typeof resultsInputSchema>;

export const announcementInputSchema = z.object({
  title: z.string().trim().min(3).max(100),
  body: z.string().trim().min(3).max(3000),
  type: z.enum(['tournament', 'registration', 'schedule', 'match', 'result']),
  tournamentId: z.string().min(1).nullable().optional(),
});
export type AnnouncementInput = z.infer<typeof announcementInputSchema>;

export const disputeCreateSchema = z.object({ message: z.string().trim().min(10).max(1000) });
export const disputeResolveSchema = z.object({ status: z.enum(['reviewing', 'resolved', 'rejected']), resolution: z.string().trim().max(500).optional() });
export const certificateIssueSchema = z.object({
  tournamentId: z.string().min(1),
  kind: z.enum(['winner', 'runnerup', 'mvp', 'participant']),
  uid: z.string().min(1),
});
