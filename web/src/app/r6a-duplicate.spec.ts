import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { routes } from './app.routes';
import { AuthApi } from './core/auth.api';
import { DataApi, HttpDataApi } from './core/data.api';
import { MediaDto } from './core/models';
import { Gallery } from './features/evidence/gallery';
import { Upload } from './features/evidence/upload';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';

// R6a: duplicate upload warning (server flag duplicateOfMediaId) + evidence identification. MOCK duplicates: names with
// "duplicate" → copy of AG_00456.jpg (m2); names with "orphan" → copy of an original this flight's list does not show.
const withRoute = (code: string) => ({ provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: (k: string) => (k === 'code' ? code : null) }, queryParamMap: { get: () => null }, data: {} } } });
const mockSetup = (code: string) => TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: MockDataApi }, withRoute(code)] });
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
const settle = async (f: { detectChanges(): void }) => { f.detectChanges(); await tick(450); f.detectChanges(); };
const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ');
const buttons = (el: Element) => Array.from(el.querySelectorAll('button')).map(b => b.textContent!.trim());
const img = (name: string) => new File(['x'], name, { type: 'image/jpeg' });
const dd = (el: Element, label: string) => Array.from(el.querySelectorAll('dt')).find(d => d.textContent!.trim() === label)?.nextElementSibling as HTMLElement | undefined;

async function upload(code = 'AG-FLT-034') {
  mockSetup(code);
  const f = TestBed.createComponent(Upload); await settle(f);
  return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement };
}

describe('R6a upload page: duplicate warning', () => {
  it('a non-duplicate upload stays DONE with no warning and no Keep both', async () => {
    const { f, c, el } = await upload();
    c.add([img('a.jpg')]); await c.start(); f.detectChanges();
    expect(c.items()[0].status).toBe('DONE'); expect(c.items()[0].dup).toBeUndefined();
    expect(text(el)).not.toContain('Duplicate'); expect(buttons(el)).not.toContain('Keep both');
  });

  it('a duplicate keeps DONE, names the original from this flight, announces it, offers Keep both and no removal control', async () => {
    const { f, c, el } = await upload();
    c.add([img('scan-duplicate.jpg')]); await c.start(); f.detectChanges();
    expect(c.items()[0].status).toBe('DONE');
    expect(c.items()[0].dup).toEqual({ name: 'AG_00456.jpg', kept: false });
    const warn = el.querySelector('#dup-0')!;
    expect(text(warn)).toContain('Duplicate of "AG_00456.jpg": the same file is already in this flight.');
    expect(text(warn)).toContain('The mission owner or a supervising SPHI can remove the copy on the Evidence page.');
    expect(warn.querySelector('ag-icon')).not.toBeNull(); // icon + text, not colour alone
    const keep = Array.from(el.querySelectorAll('button')).find(b => b.textContent!.includes('Keep both'))!;
    expect(keep.getAttribute('aria-describedby')).toBe('dup-0');
    expect(buttons(el).some(b => /remove|delete/i.test(b))).toBe(false);
    expect(el.querySelector('[role="status"]')!.textContent).toContain('scan-duplicate.jpg uploaded. Duplicate of "AG_00456.jpg"');
  });

  it('an original this flight does not list (missing, inaccessible or in another flight) is never named', async () => {
    const { f, c, el } = await upload();
    const media = vi.spyOn(TestBed.inject(DataApi), 'media');
    c.add([img('scan-orphan.jpg')]); await c.start(); f.detectChanges();
    expect(c.items()[0].dup).toEqual({ name: null, kept: false });
    expect(text(el)).toContain('Duplicate of an earlier upload in this flight (original not available)');
    expect(media.mock.calls.map(a => a[0])).toEqual(['AG-FLT-034']); // only this flight's own list is read
  });

  it('a failed original-name lookup falls back to the generic text and leaves the upload DONE', async () => {
    const { f, c, el } = await upload();
    vi.spyOn(TestBed.inject(DataApi), 'media').mockReturnValue(throwError(() => new Error('offline')));
    c.add([img('scan-duplicate.jpg')]); await c.start(); f.detectChanges();
    expect(c.items()[0]).toMatchObject({ status: 'DONE', dup: { name: null, kept: false } });
    expect(text(el)).toContain('original not available');
  });

  it('existing failure, cancel and retry behaviour is unchanged next to a duplicate', async () => {
    const { c } = await upload();
    c.add([img('scan-duplicate.jpg'), img('fail-b.jpg'), img('c.jpg')]); c.cancel(2); await c.start();
    expect(c.items().map(i => i.status)).toEqual(['DONE', 'FAILED', 'CANCELLED']);
    expect(c.items().map(i => !!i.dup)).toEqual([true, false, false]);
    c.retry(1); c.retry(2); await c.start();
    expect(c.items().map(i => i.status)).toEqual(['DONE', 'FAILED', 'DONE']); // "fail" names always fail in MOCK
  });

  it('Keep both sends nothing: one POST and one GET of this flight list, then no further request (real HTTP adapter)', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting(), { provide: DataApi, useClass: HttpDataApi }, withRoute('AG-FLT-034')] });
    const f = TestBed.createComponent(Upload); f.detectChanges(); const c = f.componentInstance; const el = f.nativeElement as HTMLElement;
    const ctl = TestBed.inject(HttpTestingController);
    c.add([img('again.jpg')]); const done = c.start();
    const dto = (id: string, name: string, dup: string | null) => ({ id, flightCode: 'AG-FLT-034', originalFileName: name, duplicateOfMediaId: dup }) as MediaDto;
    ctl.expectOne({ method: 'POST', url: '/api/v1/flights/AG-FLT-034/media' }).flush(dto('new-1', 'again.jpg', 'orig-1'));
    await tick();
    ctl.expectOne({ method: 'GET', url: '/api/v1/flights/AG-FLT-034/media' }).flush([dto('orig-1', 'IMG_01.jpg', null), dto('new-1', 'again.jpg', 'orig-1')]);
    await done; f.detectChanges();
    expect(text(el)).toContain('Duplicate of "IMG_01.jpg"');
    Array.from(el.querySelectorAll('button')).find(b => b.textContent!.includes('Keep both'))!.click();
    f.detectChanges(); await tick();
    ctl.verify(); // no upload, delete or any other request after Keep both
    expect(c.items()[0]).toMatchObject({ status: 'DONE', dup: { name: 'IMG_01.jpg', kept: true } });
    expect(buttons(el)).not.toContain('Keep both');
    expect(text(el.querySelector('#dup-0')!)).toContain('Both copies kept.');
    expect(document.activeElement?.id).toBe('dup-0'); // focus stays in the row when the button goes away
    expect(el.querySelector('[role="status"]')!.textContent).toBe('Kept both copies of again.jpg.');
  });
});

describe('R6a evidence gallery: duplicate identification', () => {
  async function gallery(code: string) {
    mockSetup(code);
    const f = TestBed.createComponent(Gallery); await settle(f);
    return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement };
  }
  const card = (el: Element, id: string) => el.querySelector<HTMLButtonElement>(`[data-mid="${id}"]`)!;

  it('badges only server-flagged duplicates and shows the relationship both ways with keyboard-reachable links', async () => {
    const { f, c, el } = await gallery('AG-FLT-032');
    const flagged = Array.from(el.querySelectorAll<HTMLElement>('.mc')).filter(b => b.textContent!.includes('Duplicate')).map(b => b.dataset['mid']);
    expect(flagged).toEqual(['m4', 'm5']);
    card(el, 'm4').click(); f.detectChanges();
    const link = dd(el, 'Duplicate of')!.querySelector('button')!;
    expect(link.textContent!.trim()).toBe('AG_00456.jpg');
    expect(text(el)).toContain('The original is never removed.');
    link.click(); f.detectChanges(); await tick();
    expect(c.sel()?.id).toBe('m2');
    expect(document.activeElement).toBe(card(el, 'm2'));
    expect(Array.from(dd(el, 'Duplicate copies')!.querySelectorAll('button')).map(b => b.textContent!.trim())).toEqual(['AG_00456_resend.jpg']);
    expect(dd(el, 'Duplicate of')).toBeUndefined(); // the original itself is not a duplicate
    expect(buttons(el).some(b => /remove|delete/i.test(b))).toBe(false);
  });

  it('a duplicate whose original is not in this flight list shows the generic text without a link', async () => {
    const { f, el } = await gallery('AG-FLT-032');
    card(el, 'm5').click(); f.detectChanges();
    const d = dd(el, 'Duplicate of')!;
    expect(text(d).trim()).toBe('An earlier upload in this flight (original not available)');
    expect(d.querySelector('button')).toBeNull();
  });

  it('another flight shows no duplicate information', async () => {
    const { f, el } = await gallery('AG-FLT-034');
    card(el, 'm2').click(); f.detectChanges();
    expect(text(el)).not.toContain('Duplicate');
  });

  it('an original id outside this flight list (e.g. another flight) is never resolved, on any flight code', async () => {
    mockSetup('AG-FLT-777');
    vi.spyOn(TestBed.inject(DataApi), 'media').mockReturnValue(of([{ id: 'x1', flightCode: 'AG-FLT-777', originalFileName: 'copy.jpg', kind: 'Image', processingState: 'NotRequired', frameCount: 0, duplicateOfMediaId: 'other-flight-id' } as MediaDto]));
    const f = TestBed.createComponent(Gallery); await settle(f); const el = f.nativeElement as HTMLElement;
    card(el, 'x1').click(); f.detectChanges();
    expect(text(dd(el, 'Duplicate of')!)).toContain('original not available');
  });
});
