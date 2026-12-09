import { Component, input, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { AuthService } from './core/auth.service';
import { DataApi } from './core/data.api';
import { PlaceDto } from './core/models';
import { MissionNew } from './features/missions/mission-new';
import { LatLon, PlaceMap } from './features/shared/place-map';

const JAFFNA: PlaceDto = { name: 'Jaffna', label: 'Jaffna, Jaffna District, Northern Province', lat: 9.665093, lon: 80.009303, kind: 'city', osmRef: 'N1' };
const WEWA: PlaceDto = { name: 'Jankurawela Wewa', label: 'Jankurawela Wewa, Puttalam District, North Western Province', lat: 7.2862, lon: 79.9255, kind: 'reservoir', osmRef: 'W2' };
const KOVIL: PlaceDto = { name: 'Pandarakulam Vinayagar Kovil', label: 'Pandarakulam Vinayagar Kovil, Sankilijan Road, Nallur, Jaffna District', lat: 9.6764, lon: 80.0345, kind: 'place_of_worship', osmRef: 'W3' };

/** Leaflet needs a real canvas; the map's own behaviour is checked in the browser runs. */
@Component({ selector: 'ag-place-map', template: '' })
class FakeMap { point = input<LatLon | null>(null); editable = input(true); moved = output<LatLon>(); }

describe('new mission: the site name and the map pin stay consistent (location prototype)', () => {
  let reverse: (lat: number, lon: number) => Observable<PlaceDto>;
  function setup() {
    TestBed.configureTestingModule({ providers: [provideRouter([]),
      { provide: DataApi, useValue: { isMock: false, placeReverse: (lat: number, lon: number) => reverse(lat, lon), placeSearch: () => of([]) } },
      { provide: AuthService, useValue: { user: () => ({ uid: 'AG-000003' }) } }] });
    TestBed.overrideComponent(MissionNew, { remove: { imports: [PlaceMap] }, add: { imports: [FakeMap] } });
    const f = TestBed.createComponent(MissionNew); f.detectChanges();
    const c = f.componentInstance, field = c.f.controls.locationName;
    const choose = (p: PlaceDto) => { field.setValue(p.label); c.picked(p); f.detectChanges(); }; // as the search box does
    const text = () => (f.nativeElement as HTMLElement).querySelector('section.loc')?.textContent?.replace(/\s+/g, ' ') ?? '';
    /** Location, Description, Coordinates, Source rows of the details card. */
    const rows = () => [...(f.nativeElement as HTMLElement).querySelectorAll('section.loc dd')].map(d => d.textContent!.replace(/\s+/g, ' ').trim());
    /** Typing in the box (an input event, as a user does), not a silent setValue. */
    const type = (v: string) => { const el = (f.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#loc')!; el.value = v; el.dispatchEvent(new Event('input')); f.detectChanges(); };
    return { f, c, field, choose, text, rows, type };
  }

  it('moving the pin of a search result renames the site after the nearest named place (Thikal, 25 Nov)', () => {
    const t = setup(); reverse = () => of(WEWA);
    t.choose(JAFFNA);
    t.c.moved({ lat: 7.28619, lon: 79.925496 }); t.f.detectChanges();
    expect(t.field.value).toBe(WEWA.label); // the field no longer says "Jaffna" for a point in Puttalam
    expect(t.rows()).toEqual(['Jankurawela Wewa', WEWA.label, '7.286190, 79.925496', 'Pin placed on the mapName from the nearest named place']);
    reverse = () => of(KOVIL); t.c.moved({ lat: 9.6764, lon: 80.0345 }); // and it keeps following later moves
    expect(t.field.value).toBe(KOVIL.label);
  });

  it('a name the user typed is kept when the pin moves; the nearest place becomes its description', () => {
    const t = setup(); reverse = () => of(KOVIL);
    t.type('Unicom Tic');
    (t.f.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.pin-btn')!.click(); t.f.detectChanges();
    expect(t.text()).toContain('Click the map where the site is');
    t.c.moved({ lat: 9.6764, lon: 80.0345 }); t.f.detectChanges();
    expect(t.field.value).toBe('Unicom Tic');
    expect(t.rows()).toEqual(['Unicom Tic', 'Near ' + KOVIL.label, '9.676400, 80.034500', 'Pin placed on the mapName typed by you']);
    // Editing that name keeps the user's own pin.
    t.type('Unicom Tic, 2nd floor'); t.c.picked(null); t.f.detectChanges();
    expect(t.c.point()).toEqual({ lat: 9.6764, lon: 80.0345 }); expect(t.rows()[0]).toBe('Unicom Tic, 2nd floor');
  });

  it('no named place near the pin: the site is named by its coordinates, never by the old place', () => {
    const t = setup(); reverse = () => throwError(() => ({ status: 404 }));
    t.choose(JAFFNA); t.c.moved({ lat: 8.1, lon: 81.2 }); t.f.detectChanges();
    expect(t.field.value).toBe('Pinned location 8.100000, 81.200000');
    expect(t.rows()[1]).toBe('No named place near this point.');
    reverse = () => throwError(() => ({ status: 503 })); t.c.moved({ lat: 8.2, lon: 81.3 }); t.f.detectChanges();
    expect(t.field.value).toBe('Pinned location 8.200000, 81.300000');
    expect(t.rows()[1]).toBe('Place names are unavailable right now; the coordinates are exact.');
  });

  it('only the latest pin move may rename the site, whatever order the answers arrive in', () => {
    const t = setup(); const answers: Subject<PlaceDto>[] = []; reverse = () => { const s = new Subject<PlaceDto>(); answers.push(s); return s; };
    t.choose(JAFFNA);
    t.c.moved({ lat: 7.2862, lon: 79.9255 }); t.c.moved({ lat: 9.6764, lon: 80.0345 });
    expect(t.c.shownName()).toBe('Finding the nearest named place…');
    answers[1].next(KOVIL); answers[0].next(WEWA); t.f.detectChanges();
    expect(t.field.value).toBe(KOVIL.label); expect(t.c.place()).toEqual(KOVIL);
  });

  it('editing the name of a search result drops its point; removing the map location keeps the typed text without coordinates', () => {
    const t = setup(); reverse = () => of(WEWA);
    t.choose(JAFFNA);
    t.field.setValue('Jaffna town hall area'); t.c.picked(null); t.f.detectChanges();
    expect(t.c.point()).toBeNull(); expect(t.text()).toBe('');
    t.choose(JAFFNA); t.c.clear(); t.f.detectChanges();
    expect(t.c.point()).toBeNull(); expect(t.field.value).toBe(JAFFNA.label);
    // A pin the map named is dropped too when a different name is typed: it would otherwise sit under the wrong name.
    t.choose(JAFFNA); t.c.moved({ lat: 7.2862, lon: 79.9255 }); t.type('Unicom Tic'); t.c.picked(null); t.f.detectChanges();
    expect(t.c.point()).toBeNull();
  });
});

describe('new mission: the chosen location is saved with the mission (migration #9 / D1)', () => {
  function setup() {
    const sent: unknown[] = [];
    TestBed.configureTestingModule({ providers: [provideRouter([]),
      { provide: DataApi, useValue: { isMock: false, placeReverse: () => of(KOVIL), placeSearch: () => of([]),
          createMission: (m: unknown) => { sent.push(m); return new Subject(); } /* never answers: no navigation in the test */ } },
      { provide: AuthService, useValue: { user: () => ({ uid: 'AG-000003' }) } }] });
    TestBed.overrideComponent(MissionNew, { remove: { imports: [PlaceMap] }, add: { imports: [FakeMap] } });
    const f = TestBed.createComponent(MissionNew); f.detectChanges();
    const c = f.componentInstance;
    c.f.patchValue({ name: 'Synthetic survey', locationName: '', missionDate: '2099-01-01', notes: '' });
    return { c, sent: () => sent as { location: unknown }[] };
  }

  it('a search result is sent with its coordinates and OpenStreetMap reference', () => {
    const t = setup(); t.c.f.controls.locationName.setValue(JAFFNA.label); t.c.picked(JAFFNA); t.c.save();
    expect(t.sent()[0].location).toEqual({ placeName: 'Jaffna', address: JAFFNA.label, lat: 9.665093, lon: 80.009303, source: 'GEOCODER', osmRef: 'N1' });
  });

  it('a map pin is sent without an OpenStreetMap reference, rounded to 6 decimals', () => {
    const t = setup(); t.c.f.controls.locationName.setValue('My own site'); t.c.moved({ lat: 9.67641234, lon: 80.03451234 }); t.c.save();
    expect(t.sent()[0].location).toEqual({ placeName: KOVIL.name, address: KOVIL.label, lat: 9.676412, lon: 80.034512, source: 'MAP_PIN', osmRef: null });
  });

  it('a typed name without a pin is sent with no location, so nothing is invented', () => {
    const t = setup(); t.c.f.controls.locationName.setValue('Private compound'); t.c.save();
    expect(t.sent()[0].location).toBeNull();
  });
});
