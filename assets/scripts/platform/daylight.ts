export type DayPhase = 'day' | 'dusk' | 'night';

export const LOCAL_LIGHT = {
  dayStart: 6 * 60,
  duskStart: 17 * 60,
  nightStart: 19 * 60,
  pollSeconds: 4,
  transitionSeconds: 1.8,
} as const;

export function localPhase(date: Date, reduced = false): DayPhase {
  const minute = date.getHours() * 60 + date.getMinutes();
  if (minute < LOCAL_LIGHT.dayStart || minute >= LOCAL_LIGHT.nightStart) return 'night';
  return minute >= LOCAL_LIGHT.duskStart && !reduced ? 'dusk' : 'day';
}
