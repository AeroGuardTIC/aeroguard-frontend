import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Subject, catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { DataApi } from '../../core/data.api';
import { PlaceDto } from '../../core/models';
import { Icon } from './ui';

type SearchState = 'idle' | 'loading' | 'results' | 'empty' | 'unavailable' | 'offline';
let ids = 0;

/** Text shown under the box for each state; "idle" stays silent until the user has typed. */
export const PLACE_MESSAGES: Record<SearchState, string> = {
  idle: '',
  loading: 'Searching places…',
  results: '',
  empty: 'No matching place. You can keep your own site name; it gets no map pin.',
  unavailable: 'Location search is unavailable right now. You can still type the site name.',
  offline: 'You are offline. Type the site name; place search works again when you are back online.',
};

/**
 * Place search box (ARIA 1.2 combobox with a listbox popup). Typing asks the server after a short pause; choosing a
 * suggestion fills the field with the place's full description and emits the place. Editing the text afterwards makes it
 * a custom site name again (picked → null), so a typed name is never shown with a point it did not come from.
 */
@Component({
  selector: 'ag-place-search',
  imports: [ReactiveFormsModule, Icon],
  template: `
    <div class="ico-input"><ag-icon name="search" />
      <input [id]="inputId()" type="text" role="combobox" autocomplete="off" maxlength="200" [formControl]="control()" [placeholder]="placeholder()"
        aria-autocomplete="list" [attr.aria-expanded]="open()" [attr.aria-controls]="listId" [attr.aria-describedby]="statusId"
        [attr.aria-activedescendant]="open() && active() >= 0 ? listId + '-' + active() : null" [attr.aria-invalid]="invalid()"
        (input)="typed()" (keydown)="key($event)" (focus)="focused($event)" (blur)="open.set(false)" />
      @if (state() === 'loading') { <span class="spin" aria-hidden="true"></span> }
    </div>
    <div class="pop" [hidden]="!open()"><ul class="list" role="listbox" [id]="listId" aria-label="Place suggestions">
      @for (p of results(); track p.osmRef + $index; let i = $index) {
        <li role="option" [id]="listId + '-' + i" [attr.aria-selected]="i === active()" [class.on]="i === active()"
          (mousedown)="$event.preventDefault()" (click)="pick(p)" (mousemove)="hover($event, i)">
          <ag-icon name="pin" /><span><b>{{ p.name }}</b>@if (rest(p)) { <small>{{ rest(p) }}</small> }</span></li> }
    </ul><p class="attr">Search data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" tabindex="-1" (mousedown)="$event.preventDefault()">OpenStreetMap</a> contributors</p></div>
    <p class="status" [id]="statusId" aria-live="polite" [class.warn]="state() === 'unavailable' || state() === 'offline'">{{ message() }}</p>`,
  styles: `:host { display: block; position: relative; } input { scroll-margin-top: 8.5rem; }
    .spin { position: absolute; right: .8rem; top: 50%; width: 16px; height: 16px; margin-top: -8px; border: 2px solid var(--ag-line); border-top-color: var(--ag-primary); border-radius: 50%; animation: ag-spin .8s linear infinite; }
    @keyframes ag-spin { to { transform: rotate(360deg); } } @media (prefers-reduced-motion: reduce) { .spin { animation-duration: 2.4s; } }
    .pop { position: absolute; z-index: 20; left: 0; right: 0; margin-top: .25rem; background: var(--ag-surface, #fff); border: 1px solid var(--ag-line); border-radius: 12px; box-shadow: var(--ag-shadow-2); overflow: hidden; }
    .list { margin: 0; padding: .3rem; list-style: none; max-height: min(22rem, 55vh); overflow: auto; }
    .attr { margin: 0; padding: .3rem .8rem .4rem; border-top: 1px solid var(--ag-line); font-size: 11px; color: var(--ag-muted); text-align: right; a { color: inherit; } }
    li { display: flex; gap: .6rem; align-items: flex-start; min-height: 44px; padding: .5rem .6rem; border-radius: 8px; cursor: pointer;
      > ag-icon { color: var(--ag-muted); margin-top: .15rem; flex: none; } span { display: grid; min-width: 0; } b { font-weight: 600; overflow-wrap: anywhere; }
      small { color: var(--ag-muted); font-size: 13px; overflow-wrap: anywhere; } &.on { background: var(--ag-primary-soft); > ag-icon { color: var(--ag-primary); } } }
    .status { margin: .3rem 0 0; min-height: 1.2em; font-size: 13px; color: var(--ag-muted); &.warn { color: #7a4a0c; } }`,
})
export class PlaceSearch {
  control = input.required<FormControl<string>>();
  inputId = input('place');
  placeholder = input('Type a place, e.g. Nallur');
  invalid = input(false);
  /** Optional point that ranks nearby places first (for example the mission's location when choosing a flight site). */
  near = input<{ lat: number; lon: number } | null>(null);
  /** The chosen place, or null when the text no longer matches a chosen place. */
  picked = output<PlaceDto | null>();

  private api = inject(DataApi);
  readonly listId = `ag-place-${++ids}-list`; readonly statusId = `ag-place-${ids}-status`;
  state = signal<SearchState>('idle'); results = signal<PlaceDto[]>([]); open = signal(false); active = signal(-1);
  private chosen = false;
  private queries = new Subject<string>();

  constructor() {
    this.queries.pipe(
      debounceTime(250),
      switchMap(q => {
        if (q.length < 2) return of({ state: 'idle' as SearchState, list: [] as PlaceDto[] });
        if (!navigator.onLine) return of({ state: 'offline' as SearchState, list: [] });
        this.state.set('loading');
        return this.api.placeSearch(q, this.near()).pipe(
          map(list => ({ state: (list.length ? 'results' : 'empty') as SearchState, list })),
          // status 0: the request never reached the server (no network); anything else: search itself is down.
          catchError((e: { status?: number }) => of({ state: (e?.status === 0 ? 'offline' : 'unavailable') as SearchState, list: [] })));
      }),
      takeUntilDestroyed(inject(DestroyRef)),
    ).subscribe(r => { this.state.set(r.state); this.results.set(r.list); this.active.set(-1); this.open.set(r.list.length > 0); });
  }

  message = () => this.state() === 'results' ? `${this.results().length} place${this.results().length === 1 ? '' : 's'} found. Use the arrow keys to choose one.` : PLACE_MESSAGES[this.state()];
  /** The description after the name, so the name is not repeated on the second line. */
  rest = (p: PlaceDto) => (p.label.startsWith(p.name) ? p.label.slice(p.name.length).replace(/^,\s*/, '') : p.label);

  /** On a phone, bring the box to the top of the screen so the suggestions have room below it (as ride-booking apps do). */
  focused(e: FocusEvent) {
    this.open.set(this.state() === 'results');
    if (matchMedia('(max-width: 700px)').matches) (e.target as HTMLElement).scrollIntoView({ block: 'start' });
  }

  typed() {
    if (this.chosen) { this.chosen = false; this.picked.emit(null); }
    this.queries.next(this.control().value.trim());
  }

  key(e: KeyboardEvent) {
    const n = this.results().length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!n) return;
      e.preventDefault();
      if (!this.open()) { this.open.set(true); this.active.set(e.key === 'ArrowDown' ? 0 : n - 1); return; }
      this.active.set((this.active() + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
    } else if (e.key === 'Enter' && this.open() && this.active() >= 0) {
      e.preventDefault(); // choose the suggestion instead of submitting the form
      this.pick(this.results()[this.active()]);
    } else if (e.key === 'Escape' && this.open()) {
      e.preventDefault(); e.stopPropagation(); // close the list only, not a surrounding dialog
      this.open.set(false);
    }
  }

  /** Follow the mouse only when it really moved: a resting pointer gets synthetic mousemoves when the list scrolls or
   * re-renders, which would otherwise pull the keyboard highlight back under the pointer. */
  private last = '';
  hover(e: MouseEvent, i: number) {
    const at = `${e.screenX},${e.screenY}`;
    // The first event only records where the pointer is; a real movement sends many events, so it still highlights at once.
    if (this.last && at !== this.last) this.active.set(i);
    this.last = at;
  }

  pick(p: PlaceDto) {
    this.control().setValue(p.label.slice(0, 200)); this.control().markAsDirty();
    this.chosen = true; this.open.set(false); this.active.set(-1); this.state.set('idle'); // the details below now say what was chosen
    this.picked.emit(p);
  }
}
