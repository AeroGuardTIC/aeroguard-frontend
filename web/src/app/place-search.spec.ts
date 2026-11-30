import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { Observable, of, throwError } from 'rxjs';
import { DataApi } from './core/data.api';
import { PlaceDto } from './core/models';
import { PLACE_MESSAGES, PlaceSearch } from './features/shared/place-search';

const TEMPLE: PlaceDto = { name: 'Nallur Kandaswamy Temple', label: 'Nallur Kandaswamy Temple, Thirunelvely, Nallur, Jaffna District, Northern Province', lat: 9.674568, lon: 80.029664, kind: 'place_of_worship', osmRef: 'W454472584' };
const TOWN: PlaceDto = { name: 'Nallur', label: 'Nallur, Jaffna District, Northern Province', lat: 9.673491, lon: 80.029028, kind: 'town', osmRef: 'N2059494459' };

@Component({ imports: [PlaceSearch], template: `<ag-place-search inputId="loc" [control]="c" (picked)="got.set($event)" />` })
class Host { c = new FormControl('', { nonNullable: true }); got = signal<PlaceDto | null | undefined>(undefined); }

describe('place search (location prototype)', () => {
  let reply: () => Observable<PlaceDto[]>; let asked: string[];
  const wait = (ms = 330) => new Promise(r => setTimeout(r, ms));

  async function setup() {
    asked = []; reply = () => of([TEMPLE, TOWN]);
    TestBed.configureTestingModule({ providers: [{ provide: DataApi, useValue: { placeSearch: (q: string) => (asked.push(q), reply()) } }] });
    const f = TestBed.createComponent(Host); f.detectChanges();
    const el: HTMLElement = f.nativeElement, input = el.querySelector('input')!;
    const put = (v: string) => { input.value = v; input.dispatchEvent(new Event('input')); };
    const type = async (v: string) => { put(v); await wait(); f.detectChanges(); };
    const key = (k: string) => { const e = new KeyboardEvent('keydown', { key: k, cancelable: true }); input.dispatchEvent(e); f.detectChanges(); return e; };
    const options = () => [...el.querySelectorAll('[role=option]')] as HTMLElement[];
    const status = () => el.querySelector('.status')!.textContent!.trim();
    return { f, el, input, put, type, key, options, status, host: f.componentInstance };
  }

  it('waits for a pause in typing, asks once, and lists the places as an accessible listbox', async () => {
    const t = await setup();
    await t.type('n'); expect(asked).toEqual([]); // one letter is not a search
    t.put('na'); t.put('nal'); await t.type('nall');
    expect(asked).toEqual(['nall']);
    expect(t.options().map(o => o.querySelector('b')!.textContent)).toEqual(['Nallur Kandaswamy Temple', 'Nallur']);
    expect(t.options()[0].querySelector('small')!.textContent).toBe('Thirunelvely, Nallur, Jaffna District, Northern Province'); // name not repeated
    expect(t.input.getAttribute('role')).toBe('combobox'); expect(t.input.getAttribute('aria-expanded')).toBe('true');
    expect(t.el.querySelector(`#${t.input.getAttribute('aria-controls')}`)!.getAttribute('role')).toBe('listbox');
    expect(t.status()).toBe('2 places found. Use the arrow keys to choose one.');
  });

  it('arrow keys and Enter choose a place without submitting; editing the text makes it a custom name again', async () => {
    const t = await setup();
    await t.type('nallur');
    t.key('ArrowDown'); t.key('ArrowDown');
    expect(t.input.getAttribute('aria-activedescendant')).toBe(t.options()[1].id);
    expect(t.options()[1].getAttribute('aria-selected')).toBe('true');
    // A real mouse move highlights the option under it; a resting pointer's repeated (synthetic) moves must not steal the keyboard highlight.
    const move = (x: number) => { t.options()[0].dispatchEvent(new MouseEvent('mousemove', { screenX: x, screenY: 90 })); t.f.detectChanges(); };
    move(40); expect(t.input.getAttribute('aria-activedescendant')).toBe(t.options()[1].id); // first event: position only
    move(41); expect(t.input.getAttribute('aria-activedescendant')).toBe(t.options()[0].id); // the pointer really moved
    t.key('ArrowDown'); move(41); expect(t.input.getAttribute('aria-activedescendant')).toBe(t.options()[1].id); // resting pointer: ignored
    const enter = t.key('Enter');
    expect(enter.defaultPrevented).toBe(true);
    expect(t.host.got()).toEqual(TOWN); expect(t.host.c.value).toBe(TOWN.label);
    expect(t.input.getAttribute('aria-expanded')).toBe('false');
    await t.type(TOWN.label + ' east gate');
    expect(t.host.got()).toBeNull(); // the typed text no longer matches the chosen place: no pin may be kept
  });

  it('Escape closes the list without choosing; a click chooses', async () => {
    const t = await setup();
    await t.type('nallur');
    expect(t.key('Escape').defaultPrevented).toBe(true);
    expect(t.input.getAttribute('aria-expanded')).toBe('false'); expect(t.host.got()).toBeUndefined();
    t.key('ArrowDown'); t.options()[0].click(); t.f.detectChanges();
    expect(t.host.got()).toEqual(TEMPLE);
  });

  it('says clearly when nothing matched, when search is down, and when the device is offline', async () => {
    const t = await setup();
    reply = () => of([]); await t.type('zzqx');
    expect(t.status()).toBe(PLACE_MESSAGES.empty); expect(t.options().length).toBe(0);
    reply = () => throwError(() => ({ status: 503 })); await t.type('jaffna');
    expect(t.status()).toBe(PLACE_MESSAGES.unavailable);
    reply = () => throwError(() => ({ status: 0 })); await t.type('jaffna town');
    expect(t.status()).toBe(PLACE_MESSAGES.offline);
    expect(t.host.c.value).toBe('jaffna town'); // the typed name always stays usable
  });
});
