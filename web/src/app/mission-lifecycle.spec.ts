import { FlightDto, MissionDto } from './core/models';
import { lifecycleActions } from './features/missions/mission-detail';

const m = (state: string, isOwner = true) => ({ code: 'M', state, isOwner }) as MissionDto;
const fl = (...states: string[]) => states.map((state, i) => ({ code: 'F' + i, state }) as FlightDto);
const labels = (a: ReturnType<typeof lifecycleActions>) => a.map(x => `${x.label}${x.disabledWhy ? ' (disabled)' : ''}${x.needsReason ? ' +reason' : ''}`);

describe('mission lifecycle actions mirror the backend rules', () => {
  it('Draft: activate only', () => {
    expect(labels(lifecycleActions(m('Draft'), false, []))).toEqual(['Activate mission']);
  });
  it('Active: complete only when there are flights and all are Completed', () => {
    expect(labels(lifecycleActions(m('Active'), false, []))).toEqual(['Mark mission completed (disabled)']);
    expect(lifecycleActions(m('Active'), false, fl('Completed', 'Planned'))[0].disabledWhy).toContain('every flight');
    expect(labels(lifecycleActions(m('Active'), false, fl('Completed', 'Completed')))).toEqual(['Mark mission completed']);
  });
  it('Completed: owner may reopen with a reason; only an SPHI may archive', () => {
    expect(labels(lifecycleActions(m('Completed'), false, []))).toEqual(['Reopen mission +reason']);
    expect(labels(lifecycleActions(m('Completed', false), true, []))).toEqual(['Reopen mission +reason', 'Archive mission +reason']);
  });
  it('no actions for a non-owner PHI, or for an archived mission', () => {
    expect(lifecycleActions(m('Draft', false), false, [])).toEqual([]);
    expect(lifecycleActions(m('Archived'), true, [])).toEqual([]);
  });
});

import { sriLankaToday } from './features/missions/mission-new';
describe('new mission date (Abi, 24 Nov)', () => {
  it('uses the Sri Lanka calendar day (UTC+05:30), whatever the device time zone', () => {
    expect(sriLankaToday(new Date('2026-11-24T18:29:00Z'))).toBe('2026-11-24');
    expect(sriLankaToday(new Date('2026-11-24T18:30:00Z'))).toBe('2026-11-25'); // midnight in Colombo
  });
});
