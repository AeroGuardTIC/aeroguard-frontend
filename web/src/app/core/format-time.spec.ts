import { TestBed } from '@angular/core/testing';
import { Time } from '../features/shared/time';
import { parseUtc, slNow, slStamp, timeTip, utcStamp } from './format-time';

describe('R1: Sri Lanka time display (D6 a)', () => {
  it('converts UTC to Asia/Colombo (UTC+05:30), including the midnight, month and year rollovers', () => {
    expect(slStamp('2026-12-03T00:00Z')).toBe('03 Dec 2026, 05:30'); // I-9.3 acceptance value
    expect(slStamp('2026-12-03T18:29:59Z')).toBe('03 Dec 2026, 23:59');
    expect(slStamp('2026-12-03T18:30:00Z')).toBe('04 Dec 2026, 00:00'); // midnight in Colombo, still 3 Dec in UTC
    expect(slStamp('2026-11-30T18:30:00Z')).toBe('01 Dec 2026, 00:00');
    expect(slStamp('2026-12-31T18:30:00Z')).toBe('01 Jan 2027, 00:00');
    expect(slStamp('2026-12-03T18:30:00Z', true)).toBe('04 Dec 2026'); // date-only display = the Sri Lanka day
  });
  it('treats a value without a zone suffix as UTC, and accepts explicit offsets', () => {
    expect(slStamp('2026-11-27T12:13:00')).toBe(slStamp('2026-11-27T12:13:00Z'));
    expect(slStamp('2026-12-03T05:30:00+05:30')).toBe('03 Dec 2026, 05:30');
    expect(slStamp('2026-12-03T00:00:00.1234567Z')).toBe('03 Dec 2026, 05:30');
  });
  it('null, empty, date-only and invalid values are never converted or invented', () => {
    for (const v of [null, undefined, '', '   ']) { expect(slStamp(v)).toBeNull(); expect(timeTip(v)).toBeNull(); expect(parseUtc(v)).toBeNull(); }
    expect(slStamp('2026-11-26')).toBe('2026-11-26'); expect(timeTip('2026-11-26')).toBeNull();
    expect(slStamp('not a time')).toBe('not a time'); expect(utcStamp('not a time')).toBeNull();
  });
  it('the tooltip names both zones; UTC is the unchanged instant', () => {
    expect(utcStamp('2026-12-03T18:30:00Z')).toBe('03 Dec 2026, 18:30 UTC');
    expect(timeTip('2026-12-03T18:30:00Z')).toBe('Sri Lanka 04 Dec 2026, 00:00 · UTC 03 Dec 2026, 18:30');
    expect(slNow(new Date('2026-12-03T18:30:00Z'))).toBe('04 Dec 2026, 00:00');
  });
  it('does not depend on the device time zone', () => {
    const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;
    if (!env) return; // browser runner: covered by the Playwright timezoneId tests
    const was = env['TZ'];
    try {
      for (const tz of ['UTC', 'America/New_York', 'Pacific/Kiritimati', 'Asia/Colombo']) {
        env['TZ'] = tz;
        expect(slStamp('2026-12-03T18:30:00Z'), tz).toBe('04 Dec 2026, 00:00');
        expect(slNow(new Date('2026-12-31T18:30:00Z')), tz).toBe('01 Jan 2027, 00:00');
      }
      env['TZ'] = 'America/New_York';
      expect(new Date('2026-12-03T18:30:00Z').getHours(), 'control: the device zone really changed').toBe(13);
    } finally { if (was === undefined) delete env['TZ']; else env['TZ'] = was; }
  });
});

describe('R1: ag-time', () => {
  const render = (utc: string | null, extra: Record<string, unknown> = {}) => {
    const f = TestBed.createComponent(Time); f.componentRef.setInput('utc', utc);
    for (const [k, v] of Object.entries(extra)) f.componentRef.setInput(k, v);
    f.detectChanges(); return f.nativeElement as HTMLElement;
  };
  it('renders Sri Lanka time in a focusable <time> with the UTC instant in its tooltip', () => {
    const el = render('2026-12-03T18:30:00Z'), t = el.querySelector('time')!;
    expect(t.textContent).toBe('04 Dec 2026, 00:00');
    expect(t.getAttribute('datetime')).toBe('2026-12-03T18:30:00Z'); // machine-readable value unchanged
    expect(t.getAttribute('tabindex')).toBe('0');
    t.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    const tip = document.querySelector('.ag-tip[role=tooltip]')!;
    expect(tip.textContent).toBe('Sri Lanka 04 Dec 2026, 00:00 · UTC 03 Dec 2026, 18:30');
    expect(t.getAttribute('aria-describedby')).toBe(tip.id);
    t.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(document.querySelector('.ag-tip')).toBeNull();
  });
  it('adds the zone suffix to the datetime attribute when the server omits it', () => {
    expect(render('2026-11-27T12:13:00').querySelector('time')!.getAttribute('datetime')).toBe('2026-11-27T12:13:00Z');
  });
  it('day shows the Sri Lanka calendar date', () => {
    expect(render('2026-12-03T18:30:00Z', { day: true }).querySelector('time')!.textContent).toBe('04 Dec 2026');
  });
  it('empty, date-only and invalid values: plain text, no tooltip, no focus stop', () => {
    expect(render(null, { empty: 'Not yet' }).textContent!.trim()).toBe('Not yet');
    expect(render(null).textContent!.trim()).toBe('—');
    let el = render('2026-11-26'); expect(el.querySelector('time')).toBeNull(); expect(el.textContent!.trim()).toBe('2026-11-26');
    el = render('garbage'); expect(el.querySelector('time')).toBeNull(); expect(el.textContent!.trim()).toBe('garbage');
  });
});
