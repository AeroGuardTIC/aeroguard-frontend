import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Compact stroke-icon set (24px grid). Paths are original simple geometry, not third-party assets. */
const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
export const ICONS: Record<string, string> = {
  dashboard: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
  missions: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  flights: 'M12 2l10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5',
  evidence: 'M3 3h18v18H3zM21 15l-5-5L5 21' + circle(8.5, 8.5, 1.5),
  ai: 'M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z',
  review: 'M22 11.1V12a10 10 0 11-5.9-9.1M22 4L12 14l-3-3',
  reports: 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M8 13h8M8 17h8',
  analytics: 'M18 20V10M12 20V4M6 20v-6',
  user: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2' + circle(12, 7, 4),
  users: 'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8' + circle(9, 7, 4),
  bell: 'M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0',
  settings: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4',
  lock: 'M5 11h14v10H5zM7 11V7a5 5 0 0110 0v4',
  upload: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12',
  download: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3',
  archive: 'M21 8v13H3V8M1 3h22v5H1zM10 12h4',
  clock: 'M12 6v6l4 2' + circle(12, 12, 10),
  alert: 'M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0zM12 9v4M12 17h.01',
  search: 'M21 21l-4.3-4.3' + circle(11, 11, 8),
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z' + circle(12, 12, 3),
  plus: 'M12 5v14M5 12h14',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 11-7.8 7.8 5.5 5.5 0 017.8-7.8zM15.5 7.5l3 3L22 7l-3-3',
  calendar: 'M3 4h18v18H3zM16 2v4M8 2v4M3 10h18',
  pin: 'M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 1118 0z' + circle(12, 10, 3),
  chevron: 'M6 9l6 6 6-6',
  check: 'M20 6L9 17l-5-5',
  x: 'M18 6L6 18M6 6l12 12',
  file: 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z',
  drone: 'M9.5 9.5L7 7M14.5 9.5L17 7M9.5 14.5L7 17M14.5 14.5L17 17' + circle(12, 12, 2.2) + circle(5, 5, 2.5) + circle(19, 5, 2.5) + circle(5, 19, 2.5) + circle(19, 19, 2.5),
  mail: 'M3 5h18v14H3zM3 7l9 6 9-6',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  layers: 'M12 2l10 5-10 5L2 7zM2 12l10 5 10-5',
  info: 'M12 16v-4M12 8h.01' + circle(12, 12, 10),
  logout: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9',
  frame: 'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5',
};

@Component({
  selector: 'ag-icon',
  template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path [attr.d]="d()" /></svg>`,
  styles: `:host { display: inline-flex; width: 1.25em; height: 1.25em; } svg { width: 100%; height: 100%; }`,
})
export class Icon { name = input.required<string>(); d = () => ICONS[this.name()] ?? ''; }

/** KPI card from the approved template: green icon tile, label, big value, note. */
@Component({
  selector: 'ag-kpi',
  imports: [Icon],
  template: `<div class="kpi-card"><span class="tile"><ag-icon [name]="icon()" /></span>
    <div class="txt"><small [attr.title]="label()">{{ label() }}</small><strong [class.num]="isNum()" [attr.title]="shown()">{{ shown() }}</strong><em [attr.title]="note()">{{ note() }}</em></div></div>`,
  styles: `:host { display: block; min-width: 0; }
    .kpi-card { display: flex; gap: .95rem; align-items: center; min-width: 0; height: 100%; padding: 1rem 1.15rem; border-radius: 14px;
      background: linear-gradient(180deg, #fff 55%, #f2f9f5); border: 1px solid var(--ag-line); box-shadow: var(--ag-shadow-1);
      animation: kpi-rise var(--ag-t-base) var(--ag-ease-out) both; animation-delay: calc(var(--i, 0) * 40ms); }
    .tile { background: linear-gradient(145deg, #2faa63, var(--ag-primary)); color: #fff; width: 46px; height: 46px; border-radius: 12px; display: grid; place-items: center; font-size: 22px; flex: none;
      box-shadow: inset 0 1px 0 rgb(255 255 255 / 28%), 0 2px 6px rgb(15 98 65 / 25%); }
    .txt { min-width: 0; flex: 1; }
    small, strong, em { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    /* text values (for example "Not asserted") wrap in two lines instead of being cut off; numbers stay on one line */
    strong:not(.num) { font-size: 22px; line-height: 1.3; white-space: normal; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    small { font-weight: 600; font-size: 12.5px; color: var(--ag-muted); letter-spacing: .01em; }
    strong { font-size: 30px; line-height: 1.1; font-weight: 700; letter-spacing: -.01em; font-variant-numeric: tabular-nums; margin: .1rem 0; }
    em { font-style: normal; font-size: 12px; color: var(--ag-muted); }
    .kpi-card { transition: transform var(--ag-t-fast) var(--ag-ease-out), box-shadow var(--ag-t-fast) var(--ag-ease-out), border-color var(--ag-t-fast) ease; }
    @media (hover: hover) and (pointer: fine) { .kpi-card:hover { transform: translateY(-2px); box-shadow: var(--ag-shadow-2); border-color: #bcd9c6; } }
    @media (prefers-reduced-motion: reduce) { .kpi-card:hover { transform: none; } }
    @media (max-width: 560px) { .kpi-card { padding: .7rem .75rem; gap: .6rem; } .tile { width: 36px; height: 36px; font-size: 18px; border-radius: 10px; } strong { font-size: 24px; } strong:not(.num) { font-size: 18px; } }
    @keyframes kpi-rise { from { opacity: 0; transform: translateY(var(--ag-shift)); } }`,
})
export class Kpi {
  icon = input('dashboard'); label = input.required<string>(); value = input.required<string | number>(); note = input('');
  /** Counts get thousands separators; strings are shown as given. */
  isNum = () => { const v = this.value(); return typeof v === 'number' || /^[\d,]+$/.test(v) || v === '—'; };
  shown = () => { const v = this.value(); return typeof v === 'number' ? v.toLocaleString('en-US') : v; };
}

/** White panel with title and a green tag on the right, as in the references. */
@Component({
  selector: 'ag-panel',
  template: `<section class="panel"><header><h2>{{ title() }}</h2>@if (tag()) { <span class="ptag" [class.blue]="tone() === 'blue'">{{ tag() }}</span> }</header><div class="body"><ng-content /></div></section>`,
  styles: `:host { display: block; min-width: 0; }
    .panel { background: #fff; border: 1px solid var(--ag-line); border-radius: 14px; box-shadow: var(--ag-shadow-1); overflow: hidden; height: 100%; }
    header { display: flex; justify-content: space-between; align-items: center; gap: .75rem; padding: .85rem 1.15rem; border-bottom: 1px solid var(--ag-line); background: linear-gradient(180deg, #fff, #fafcfa); }
    h2 { margin: 0; font-size: 16px; font-weight: 650; letter-spacing: .005em; min-width: 0; overflow-wrap: anywhere; display: flex; align-items: center; gap: .6rem; }
    h2::before { content: ''; width: 4px; height: 16px; border-radius: 2px; background: linear-gradient(180deg, #2faa63, var(--ag-primary)); flex: none; }
    .body { padding: 1.05rem 1.15rem; min-width: 0; }
    .ptag { font-size: 11.5px; font-weight: 700; letter-spacing: .02em; color: var(--ag-primary-hover); text-align: right; flex: none; max-width: 55%; }
    .ptag.blue { background: #e6f0fb; color: #1d4f91; border-radius: 999px; padding: .12rem .65rem; }`,
})
export class Panel { title = input.required<string>(); tag = input(''); tone = input<'green' | 'blue'>('green'); }

/** Approved hero banner: eyebrow, title, sub, dark pill tag and white action link. */
@Component({
  selector: 'ag-hero',
  imports: [RouterLink],
  template: `<div class="hero">
      <div class="t">@if (eyebrow()) { <p class="eb">{{ eyebrow() }}</p> }<h1>{{ title() }}</h1>@if (sub()) { <p class="sub">{{ sub() }}</p> }</div>
      <div class="r">@if (tag()) { <span class="tag">{{ tag() }}</span> }@if (link()) { <a class="act" [routerLink]="link()">{{ linkLabel() }}</a> }</div></div>`,
  styles: `.hero { display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; flex-wrap: wrap; color: #fff; border-radius: 14px; padding: 1.25rem 1.5rem; min-height: 132px; position: relative; overflow: hidden;
      background: linear-gradient(90deg, #06311f 0%, rgb(8 58 38 / 92%) 45%, rgb(11 74 48 / 0%) 78%), url(/assets/login-hero.jpg) right 30px top -70px / 400px auto no-repeat, #0b4a30; }
    .hero::after { content: ''; position: absolute; right: 22%; top: 18%; width: 90px; height: 90px; border: 2px solid rgb(61 220 87 / 35%); border-radius: 50%; pointer-events: none; }
    .t { position: relative; z-index: 1; max-width: 62ch; } .eb { margin: 0 0 .3rem; font-size: 11px; letter-spacing: .22em; font-weight: 700; opacity: .9; text-transform: uppercase; } h1 { font-size: 28px; line-height: 1.15; margin: 0; } .sub { margin: .4rem 0 0; opacity: .92; font-size: 15px; }
    .r { display: flex; gap: .6rem; align-items: center; position: relative; z-index: 1; flex-wrap: wrap; } .tag { border: 1px solid rgb(255 255 255 / 45%); background: rgb(0 0 0 / 35%); border-radius: 8px; padding: .35rem .7rem; font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
    .act { background: #fff; color: var(--ag-primary-hover); text-decoration: none; font-weight: 700; font-size: 13px; padding: .5rem .9rem; border-radius: 8px; box-shadow: 0 1px 2px rgb(0 0 0 / 25%); transition: transform var(--ag-t-press) var(--ag-ease-out), background-color var(--ag-t-fast) ease; } .act:active { transform: scale(var(--ag-press)); } @media (hover: hover) and (pointer: fine) { .act:hover { background: var(--ag-primary-soft); } }
    @media (max-width: 767px) { h1 { font-size: 22px; } .hero::after { display: none; } }`,
})
export class Hero {
  title = input.required<string>(); sub = input(''); eyebrow = input(''); tag = input(''); link = input(''); linkLabel = input('');
}

import { inject } from '@angular/core';
import { DataApi } from '../../core/data.api';

/** Development-only banner. Renders only when a mock adapter is active, so it never appears in production. */
@Component({
  selector: 'ag-mock',
  template: `@if (api.isMock) { <p class="mockbar" role="note"><span class="badge mock">MOCK DATA</span> {{ text() || 'Synthetic development data. Nothing is saved to or sent to a server.' }}</p> }`,
  styles: `:host { display: block; } .mockbar { margin: 0; padding-inline: .25rem; font-size: 13px; color: #1d4f91; }`,
})
export class MockNote { api = inject(DataApi); text = input(''); }

import { ElementRef, effect, output, viewChild } from '@angular/core';

/** Accessible confirmation dialog (native <dialog>: focus is trapped by the browser, Esc cancels). */
@Component({
  selector: 'ag-confirm',
  template: `<dialog #dlg aria-labelledby="cf-t" (cancel)="$event.preventDefault(); cancelled.emit()">
      <h2 id="cf-t">{{ title() }}</h2><p>{{ message() }}</p>
      <p class="acts"><button class="btn outline" type="button" (click)="cancelled.emit()">Cancel</button><button class="btn" [class.danger]="danger()" type="button" (click)="confirmed.emit()">{{ confirmLabel() }}</button></p></dialog>`,
  styles: `.acts { display: flex; gap: .6rem; justify-content: flex-end; }`,
})
export class ConfirmDialog {
  open = input(false); title = input.required<string>(); message = input(''); confirmLabel = input('Confirm'); danger = input(false);
  confirmed = output(); cancelled = output();
  private dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  constructor() { effect(() => { const d = this.dlg().nativeElement; if (this.open() && !d.open) (d.showModal ? d.showModal() : d.setAttribute("open", "")); if (!this.open() && d.open) d.close(); }); }
}
