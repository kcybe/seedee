// Times and dates the way Replay and Rewind say them.
import type { Replay } from './types';

const number = (n: number) => n.toLocaleString('en');
/** "12 min", "3 hr 5 min", "1,240 hr": without the minutes from so many hours on */
export function long(ms: number, whole = 100) {
  const m = Math.round(ms / 60_000), h = Math.floor(m / 60);
  return m < 60 ? `${m} min` : h < whole && m % 60 ? `${h} hr ${m % 60} min` : `${number(Math.round(m / 60))} hr`;
}
export const times = (n: number, one: string, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;

/** The day a week begins with here, 1 for Monday up to 7. */
export const monday = () => { const l = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?(): { firstDay: number }; weekInfo?: { firstDay: number } }; return (l.getWeekInfo?.() ?? l.weekInfo)?.firstDay ?? 1; };
/** How long ago a moment was, in the words of a calendar: "Today", "Last week", "October", and with the year once that isn't this one. */
export function ago(at: number, now = new Date(), first = monday()) {
  const then = new Date(at), noon = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5, days = noon(now) - noon(then), into = (now.getDay() - first + 7) % 7; // days of the week that are over
  if (days <= 1) return days < 1 ? 'Today' : 'Yesterday';
  if (days <= into + 7) return days <= into ? 'This week' : 'Last week';
  return then.toLocaleDateString('en-GB', { month: 'long', ...(then.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
}

// "2026-12-23" is a day and no moment, so it stays that day wherever it is shown.
const date = (day: string) => new Date(`${day}T12:00:00Z`);
export const say = (day: string, how: Intl.DateTimeFormatOptions) => date(day).toLocaleDateString('en-GB', { timeZone: 'UTC', ...how });
export const dayAndMonth = (day: string) => say(day, { day: 'numeric', month: 'long' });

const thisYear = (day: string) => day.startsWith(String(new Date().getFullYear()));
export function nameOf({ by, from, to }: Pick<Replay, 'by' | 'from' | 'to'>) {
  if (by === 'all') return `Since ${say(from, { month: 'long', year: 'numeric' })}`;
  if (by === 'year') return from.slice(0, 4);
  if (by === 'month') return say(from, { month: 'long', year: 'numeric' });
  const year = thisYear(from) ? {} : { year: 'numeric' } as const;
  return from.slice(0, 7) === to.slice(0, 7) ? `${say(from, { day: 'numeric' })} – ${say(to, { day: 'numeric', month: 'long', ...year })}` : `${say(from, { day: 'numeric', month: 'short' })} – ${say(to, { day: 'numeric', month: 'short', ...year })}`;
}
/** "2 hr more than in November" */
export function compared({ by, from, now, ms, before }: Replay) {
  if (before === null || by === 'all') return '';
  const more = ms - before, month = new Date(date(from).setUTCDate(0)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
  const then = now ? `at this point last ${by}` : by === 'week' ? 'the week before' : `in ${by === 'month' ? month : Number(from.slice(0, 4)) - 1}`;
  return Math.abs(more) < Math.max(60_000, ms * 0.02) ? `As much as ${then}` : `${long(Math.abs(more), 10)} ${more > 0 ? 'more' : 'less'} than ${then}`;
}
