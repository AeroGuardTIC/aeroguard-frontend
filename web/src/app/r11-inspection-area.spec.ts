import { FlightDto, MissionDto, ReadinessCounts, ReportReadiness, radiusError, radiusField } from './core/models';
import { missionStages } from './features/missions/mission-stages';

const counts = { flights: 0 } as ReadinessCounts;
const ready = { missionCode: 'M-1', missionState: 'Active', blockers: [], disclosures: [], counts } as unknown as ReportReadiness;
const stage2 = (m: Partial<MissionDto>) => missionStages({ code: 'M-1', state: 'Active', access: 'OWNER', ...m } as MissionDto, [] as FlightDto[], ready, [])[1];

describe('R11 inspection area (DEC-A2: 50-5000 m, 50 m steps)', () => {
  it('accepts only 50-5000 m in 50 m steps; empty means not set', () => {
    for (const ok of ['', null, undefined, 50, 1000, '5000']) expect(radiusError(ok)).toBeNull();
    for (const bad of [0, 49, 75, 5050, -50, 'abc', 100.5]) expect(radiusError(bad)).not.toBeNull();
    expect(radiusField('')).toEqual({});
    expect(radiusField('250')).toEqual({ inspectionRadiusM: 250 });
  });

  it('stage 2 follows the stored radius and map location', () => {
    expect(stage2({}).status).toBe('notset');
    expect(stage2({ inspectionRadiusM: 500 }).status).toBe('progress');
    const done = stage2({ inspectionRadiusM: 500, location: { lat: 9.67, lon: 80.03, source: 'MAP_PIN' } as MissionDto['location'] });
    expect(done.status).toBe('done');
    expect(done.text).toContain('500 m');
  });
});
