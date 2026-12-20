import { LEADERBOARD_TIMEZONE } from './constants';

function partsInZone(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const [y, m, d] = fmt.format(date).split('-').map(Number) as [number, number, number];
  return { y, m, d };
}

/** ISO-8601 week (Monday start) computed on the calendar date in the given zone. */
export function weekKey(date: Date, timeZone = LEADERBOARD_TIMEZONE): string {
  const { y, m, d } = partsInZone(date, timeZone);
  const t = new Date(Date.UTC(y, m - 1, d));
  const day = t.getUTCDay() || 7; // Mon=1..Sun=7
  t.setUTCDate(t.getUTCDate() + 4 - day); // nearest Thursday
  const isoYear = t.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `W${isoYear}-${String(week).padStart(2, '0')}`;
}

export function monthKey(date: Date, timeZone = LEADERBOARD_TIMEZONE): string {
  const { y, m } = partsInZone(date, timeZone);
  return `M${y}-${String(m).padStart(2, '0')}`;
}

export const OVERALL_KEY = 'ALL';

export function periodKeysFor(date: Date, timeZone = LEADERBOARD_TIMEZONE) {
  return { weekly: weekKey(date, timeZone), monthly: monthKey(date, timeZone), overall: OVERALL_KEY };
}
