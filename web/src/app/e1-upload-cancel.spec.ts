import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { routes } from './app.routes';
import { AuthApi } from './core/auth.api';
import { DataApi, HttpDataApi } from './core/data.api';
import { MediaDto } from './core/models';
import { E1, Upload } from './features/evidence/upload';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';

// E1: upload cancellation. A queued file is not sent; a running request is aborted and shown as UNCONFIRMED, because the
// server may already have stored it. Late or stale replies never change a settled row or a later attempt.
const withRoute = { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: (k: string) => (k === 'code' ? 'AG-FLT-034' : null) }, queryParamMap: { get: () => null }, data: {} } } };
const URL = '/api/v1/flights/AG-FLT-034/media';
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
const img = (name: string) => new File(['x'], name, { type: 'image/jpeg' });
const dto = (id: string, name: string, dup: string | null = null) => ({ id, flightCode: 'AG-FLT-034', originalFileName: name, duplicateOfMediaId: dup }) as MediaDto;
const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ');
const rowButtons = (el: Element, row: number) => Array.from(el.querySelectorAll('tbody tr')[row].querySelectorAll('button')).map(b => b.textContent!.trim());

function http() {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting(), { provide: DataApi, useClass: HttpDataApi }, withRoute] });
  const f = TestBed.createComponent(Upload); f.detectChanges();
  return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement, ctl: TestBed.inject(HttpTestingController) };
}
/** MOCK adapter whose uploads reply only when the test says so: one Subject per attempt. */
function manual() {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: MockDataApi }, withRoute] });
  const subs: Subject<MediaDto>[] = [];
  vi.spyOn(TestBed.inject(DataApi), 'uploadMedia').mockImplementation(() => { const s = new Subject<MediaDto>(); subs.push(s); return s; });
  const f = TestBed.createComponent(Upload); f.detectChanges();
  return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement, subs };
}

describe('E1 upload cancellation', () => {
  it('a queued file cancelled before Upload is never sent and reads "Not sent."', async () => {
    const { c, ctl } = http();
    c.add([img('a.jpg'), img('b.jpg')]); c.cancel(0);
    expect(c.items()[0]).toMatchObject({ status: 'CANCELLED', note: E1.notSent });
    const done = c.start();
    ctl.expectOne({ method: 'POST', url: URL }).flush(dto('n-b', 'b.jpg'));
    await done; ctl.verify(); // exactly one request: b.jpg
    expect(c.items().map(i => i.status)).toEqual(['CANCELLED', 'DONE']);
  });

  it('cancel during upload aborts the HTTP request, shows UNCONFIRMED (never "cancelled") and the queue continues', async () => {
    const { f, c, el, ctl } = http();
    c.add([img('a.jpg'), img('b.jpg')]); const done = c.start(); f.detectChanges();
    const first = ctl.expectOne({ method: 'POST', url: URL });
    expect(rowButtons(el, 0)).toContain('Cancel');
    c.cancel(0); f.detectChanges();
    expect(first.cancelled).toBe(true); // the browser request is aborted
    expect(c.items()[0]).toMatchObject({ status: 'UNCONFIRMED', note: E1.stopped });
    expect(el.querySelector('[role="status"]')!.textContent).toBe(`a.jpg: ${E1.stopped}`);
    await tick(); f.detectChanges();
    expect(document.activeElement?.id).toBe('st-0'); // focus stays in the row, not on Retry
    ctl.expectOne({ method: 'POST', url: URL }).flush(dto('n-b', 'b.jpg')); // the per-item promise settled: b.jpg starts
    await done; f.detectChanges();
    expect(c.items().map(i => i.status)).toEqual(['UNCONFIRMED', 'DONE']); expect(c.busy()).toBe(false);
    const row = el.querySelectorAll('tbody tr')[0];
    expect(text(row)).toContain(E1.stopped); expect(text(row)).toContain(E1.check);
    expect(text(row)).not.toMatch(/cancelled|not stored|removed|deleted/i); // no claim about the server's state
    expect(row.querySelector('a')!.getAttribute('href')).toBe('/flights/AG-FLT-034/media');
    expect(rowButtons(el, 0)).toEqual(['Retry']);
    expect(text(el)).toMatch(/Needs attention\s*1/);
  });

  it('a late reply after cancel and a stale reply after Retry never change any row', async () => {
    const { c, subs } = manual();
    c.add([img('a.jpg')]); const run1 = c.start(); await tick();
    c.cancel(0); await run1;
    subs[0].next(dto('late', 'a.jpg')); // the server answered after all
    expect(c.items()[0].status).toBe('UNCONFIRMED');
    c.retry(0); const run2 = c.start(); await tick();
    expect(subs.length).toBe(2); expect(c.items()[0].status).toBe('UPLOADING');
    subs[0].next(dto('late', 'a.jpg', 'x')); subs[0].error({ status: 500 }); // the first attempt cannot touch the second
    expect(c.items()[0]).toMatchObject({ status: 'UPLOADING' });
    subs[1].next(dto('n-a', 'a.jpg')); await run2;
    expect(c.items()[0]).toMatchObject({ status: 'DONE' }); expect(c.items()[0].dup).toBeUndefined();
  });

  it('success before cancel wins: an accepted upload and its duplicate warning are never relabelled', async () => {
    const { f, c, el, ctl } = http();
    c.add([img('scan.jpg')]); const done = c.start();
    ctl.expectOne({ method: 'POST', url: URL }).flush(dto('n-1', 'scan.jpg', 'orig-1'));
    c.cancel(0); // a click that arrives after the reply
    await tick(); ctl.expectOne({ method: 'GET', url: URL }).flush([dto('orig-1', 'IMG_01.jpg'), dto('n-1', 'scan.jpg', 'orig-1')]);
    await done; f.detectChanges(); ctl.verify();
    expect(c.items()[0]).toMatchObject({ status: 'DONE', dup: { name: 'IMG_01.jpg', kept: false } });
    expect(rowButtons(el, 0)).toEqual(['Keep both']);
  });

  it('no reply at all (status 0) is UNCONFIRMED; a server error stays FAILED', async () => {
    const { c, ctl } = http();
    c.add([img('a.jpg'), img('b.jpg')]); const done = c.start();
    ctl.expectOne({ method: 'POST', url: URL }).error(new ProgressEvent('error'), { status: 0 });
    await tick(); ctl.expectOne({ method: 'POST', url: URL }).flush({ title: 'Upload rejected.' }, { status: 500, statusText: 'x' });
    await done;
    expect(c.items()[0]).toMatchObject({ status: 'UNCONFIRMED', note: E1.noReply });
    expect(c.items()[1]).toMatchObject({ status: 'FAILED', note: 'Upload rejected.' });
  });

  it('a 502 or 504 gateway reply is UNCONFIRMED with Check evidence and Retry; the queue continues; 503 stays FAILED', async () => {
    const { f, c, el, ctl } = http();
    c.add([img('a.jpg'), img('b.jpg'), img('c.jpg'), img('d.jpg')]); const done = c.start();
    ctl.expectOne({ method: 'POST', url: URL }).flush('Bad Gateway', { status: 502, statusText: 'Bad Gateway' });
    await tick(); ctl.expectOne({ method: 'POST', url: URL }).flush('Gateway Timeout', { status: 504, statusText: 'Gateway Timeout' });
    await tick(); ctl.expectOne({ method: 'POST', url: URL }).flush({ title: 'Service unavailable' }, { status: 503, statusText: 'x' }); // unrelated handling unchanged
    await tick(); ctl.expectOne({ method: 'POST', url: URL }).flush(dto('n-d', 'd.jpg'));
    await done; f.detectChanges(); ctl.verify();
    expect(c.items().map(i => i.status)).toEqual(['UNCONFIRMED', 'UNCONFIRMED', 'FAILED', 'DONE']);
    expect(c.items()[0].note).toBe(E1.gateway); expect(c.items()[1].note).toBe(E1.gateway);
    for (const r of [0, 1]) {
      const row = el.querySelectorAll('tbody tr')[r];
      expect(text(row)).toContain(E1.check); expect(row.querySelector('a')!.getAttribute('href')).toBe('/flights/AG-FLT-034/media');
      expect(rowButtons(el, r)).toEqual(['Retry']); expect(text(row)).not.toMatch(/safe|cancelled|not stored|deleted/i);
    }
  });

  it('several files: cancelling one leaves the done and later ones independent (R6a warning kept)', async () => {
    const { f, c, el, ctl } = http();
    c.add([img('a.jpg'), img('b.jpg'), img('c-dup.jpg')]); const done = c.start();
    ctl.expectOne({ method: 'POST', url: URL }).flush(dto('n-a', 'a.jpg'));
    await tick(); const b = ctl.expectOne({ method: 'POST', url: URL });
    c.cancel(0); c.cancel(2); // DONE and the item not yet running: no effect on a; c-dup is still READY, so it is just not sent
    c.retry(2); // put it back
    c.cancel(1); expect(b.cancelled).toBe(true);
    await tick(); ctl.expectOne({ method: 'POST', url: URL }).flush(dto('n-c', 'c-dup.jpg', 'n-a'));
    await tick(); ctl.expectOne({ method: 'GET', url: URL }).flush([dto('n-a', 'a.jpg'), dto('n-c', 'c-dup.jpg', 'n-a')]);
    await done; f.detectChanges(); ctl.verify();
    expect(c.items().map(i => i.status)).toEqual(['DONE', 'UNCONFIRMED', 'DONE']);
    expect(c.items()[2].dup).toEqual({ name: 'a.jpg', kept: false });
    expect(text(el.querySelector('#dup-2')!)).toContain('Duplicate of "a.jpg"');
  });
});
