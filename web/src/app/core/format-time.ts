import { asUtc } from './models';

/**
 * R1 / D6 (a): every user-facing time is shown in Sri Lanka time (Asia/Colombo, UTC+05:30, no daylight saving),
 * whatever the browser's time zone. Server values stay UTC and are never rewritten; only the display changes.
 */
const STAMP: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
const SL = new Intl.DateTimeFormat('en-GB', { ...STAMP, timeZone: 'Asia/Colombo' });
const SL_DAY = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Colombo' });
const UTC = new Intl.DateTimeFormat('en-GB', { ...STAMP, timeZone: 'UTC' });
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A server UTC instant (zone suffix optional), or null for empty, date-only or unparseable values. */
export function parseUtc(v: string | null | undefined): Date | null {
  const s = v?.trim();
  if (!s || DATE_ONLY.test(s)) return null;
  const d = new Date(asUtc(s));
  return isNaN(d.getTime()) ? null : d;
}

/** "03 Dec 2026, 05:30" (or "03 Dec 2026" with day) in Sri Lanka time. Date-only and unparseable values come back unchanged, never invented; empty gives null. */
export function slStamp(v: string | null | undefined, day = false): string | null {
  const d = parseUtc(v);
  return d ? (day ? SL_DAY : SL).format(d) : v?.trim() || null;
}

/** "03 Dec 2026, 00:00 UTC", or null when there is no instant. */
export function utcStamp(v: string | null | undefined): string | null {
  const d = parseUtc(v);
  return d ? `${UTC.format(d)} UTC` : null;
}

/** Tooltip text naming both zones, or null when there is no instant. */
export function timeTip(v: string | null | undefined): string | null {
  const d = parseUtc(v);
  return d ? `Sri Lanka ${SL.format(d)} · UTC ${UTC.format(d)}` : null;
}

/** The current time for header clocks, in Sri Lanka time. */
export const slNow = (now = new Date()) => SL.format(now);
