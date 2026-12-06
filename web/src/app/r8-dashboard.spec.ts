import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { of } from 'rxjs';
import { routes } from './app.routes';
import { AuthApi } from './core/auth.api';
import { DataApi } from './core/data.api';
import { DashboardDto } from './core/models';
import { Dashboard } from './features/dashboard/dashboard';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';

/** R8 (DEC-B6, G6): REAL-only "AI potential findings", the class breakdown and the named counter definitions. */
let dto: DashboardDto;
@Injectable() class StubApi extends MockDataApi { override dashboard() { return of(dto); } }

const base = (over: Partial<DashboardDto> = {}): DashboardDto => ({
  scope: 'PHI_OWN', unitCode: 'U1', missionsByState: { Active: 1 }, flightsByState: { Analyzed: 1 }, images: 3, videos: 0, extractedFrames: 0,
  realDetections: 3, mockDetections: 0, notAvailable: [], selectedMissions: [], availableMissions: [],
  reviewOutcomes: { findings: 3, notReviewed: 2, correct: 1, falsePositive: 0, wrongClass: 0, unsure: 0, disputed: 0 }, recentActivity: [],
  currentAiFindings: 5, reviewThreshold: 0.25, missedByAi: 1, aiPotentialFindingsByClass: { 'breeding place': 2, 'class-b': 1 }, ...over,
});
async function open(d: DashboardDto) {
  dto = d;
  TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: StubApi }] });
  const f = TestBed.createComponent(Dashboard);
  f.detectChanges(); await new Promise(r => setTimeout(r, 50)); f.detectChanges();
  const el = f.nativeElement as HTMLElement;
  return { el, text: el.textContent!.replace(/\s+/g, ' ') };
}
const kpi = (el: HTMLElement) => [...el.querySelectorAll('ag-kpi')].find(k => k.textContent!.includes('AI potential findings'))!;

describe('R8 dashboard AI counters', () => {
  it('the KPI counts REAL only and the class breakdown lists REAL classes with the house label', async () => {
    const { el, text } = await open(base());
    expect(kpi(el).querySelector('strong')!.textContent!.trim()).toBe('3');
    expect(kpi(el).textContent).toContain('REAL · current run');
    expect(text).not.toContain('AI findings 3'); // the old mixed "AI findings" KPI is gone
    expect([...el.querySelectorAll('.cls .bar')].map(b => `${b.querySelector('span')!.textContent} ${b.querySelector('b')!.textContent}`)).toEqual(['Potential Breeding Place 2', 'class-b 1']);
    expect(text).toContain("Class names are the AI model's own labels; the approved class map is still being confirmed.");
  });

  it('defines the six G6 counters with their live values', async () => {
    const { el } = await open(base());
    const dts = [...el.querySelectorAll('.defs dt')].map(d => d.textContent!.trim());
    expect(dts).toEqual(['Current AI findings: 5', 'Threshold-eligible: 3', 'REAL / MOCK: 3 / 0', 'Human-accepted: 1', 'Missed by AI: 1', 'Raw detections: not shown']);
    expect(el.querySelector('.defs')!.textContent).toContain('review threshold (0.25)');
  });

  it('MOCK never enters the KPI or the breakdown, and is named instead', async () => {
    const { el, text } = await open(base({ realDetections: 0, mockDetections: 4, reviewThreshold: null, aiPotentialFindingsByClass: {} }));
    expect(kpi(el).querySelector('strong')!.textContent!.trim()).toBe('0');
    expect(kpi(el).textContent).toContain('4 MOCK not counted');
    expect(el.querySelectorAll('.cls .bar').length).toBe(0);
    expect(text).toContain('No REAL AI potential findings in this selection. MOCK boxes are synthetic and are not counted here.');
    expect(el.querySelector('.defs')!.textContent).toContain('review threshold (none set)');
  });

  it('a backend without R8 fields: the page still renders and says "not available", never a made-up zero', async () => {
    const d = base(); delete d.currentAiFindings; delete d.reviewThreshold; delete d.missedByAi; delete d.aiPotentialFindingsByClass;
    const { el, text } = await open(d);
    expect(text).toContain('Not available from this server version.');
    expect(el.querySelector('.defs dt')!.textContent!.trim()).toBe('Current AI findings: —');
    expect(el.querySelector('.defs')!.textContent).toContain('review threshold (not reported)');
  });

  it('has no serious axe violations', async () => {
    const { el } = await open(base());
    el.querySelector<HTMLDetailsElement>('.defs')!.open = true;
    const r = await axe.run(el, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});
