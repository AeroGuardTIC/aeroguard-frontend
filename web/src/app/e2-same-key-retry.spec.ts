import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { Subject, firstValueFrom } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { routes } from './app.routes';
import { AuthApi } from './core/auth.api';
import { DataApi, HttpDataApi, Uploaded } from './core/data.api';
import { MediaDto } from './core/models';
import { E1, E2, Upload } from './features/evidence/upload';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';

// E2: one Idempotency-Key per logical upload item, reused by every Retry; a re-added file is a new upload with a new key.
// Server contract (b04e591 MediaService): 201 = stored now, 200 = replay of the earlier attempt, 409 IDEMPOTENCY_CONFLICT
// = the key was used for different content. These tests prove the client side only, not REAL server idempotency.
const withRoute = { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: (k: string) => (k === 'code' ? 'AG-FLT-034' : null) }, queryParamMap: { get: () => null }, data: {} } } };
const URL = '/api/v1/flights/AG-FLT-034/media';
const SERVER_KEY_RULE = /^[A-Za-z0-9_-]{8,64}$/; // MediaService.KeyPattern
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
const img = (name: string, body = 'x') => new File([body], name, { type: 'image/jpeg' });
const dto = (id: string, name: string, dup: string | null = null) => ({ id, flightCode: 'AG-FLT-034', originalFileName: name, duplicateOfMediaId: dup }) as MediaDto;
const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ');
const rowButtons = (el: Element, row: number) => Array.from(el.querySelectorAll('tbody tr')[row].querySelectorAll('button')).map(b => b.textContent!.trim());

function http() {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting(), { provide: DataApi, useClass: HttpDataApi }, withRoute] });
  const f = TestBed.createComponent(Upload); f.detectChanges();
  return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement, ctl: TestBed.inject(HttpTestingController) };
}
function manual() {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: MockDataApi }, withRoute] });
  const subs: Subject<Uploaded>[] = []; const keys: string[] = [];
  vi.spyOn(TestBed.inject(DataApi), 'uploadMedia').mockImplementation((_f, _file, key) => { const s = new Subject<Uploaded>(); subs.push(s); keys.push(key); return s; });
  const f = TestBed.createComponent(Upload); f.detectChanges();
  return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement, subs, keys };
}

describe('E2 same-key retry', () => {
  it('Retry reuses the item key after a failure, a timeout (504), no reply (0) and a cancel; the key matches the server rule', async () => {
    const { c, ctl } = http();
    c.add([img('a.jpg')]);
    const key = c.items()[0].key; expect(key).toMatch(SERVER_KEY_RULE);
    const sent: (string | null)[] = [];
    const attempt = async (reply: (r: ReturnType<HttpTestingController['expectOne']>) => void) => {
      const run = c.start(); const r = ctl.expectOne({ method: 'POST', url: URL }); sent.push(r.request.headers.get('Idempotency-Key')); reply(r); await run;
    };
    await attempt(r => r.flush({ code: 'INTERNAL_ERROR' }, { status: 500, statusText: 'x' })); expect(c.items()[0].status).toBe('FAILED');
    c.retry(0); await attempt(r => r.flush(null, { status: 504, statusText: 'x' })); expect(c.items()[0]).toMatchObject({ status: 'UNCONFIRMED', note: E1.gateway });
    c.retry(0); await attempt(r => r.error(new ProgressEvent('error'), { status: 0 })); expect(c.items()[0]).toMatchObject({ status: 'UNCONFIRMED', note: E1.noReply });
    c.retry(0); const run = c.start(); const r = ctl.expectOne({ method: 'POST', url: URL }); sent.push(r.request.headers.get('Idempotency-Key'));
    c.cancel(0); await run; expect(r.cancelled).toBe(true); expect(c.items()[0].status).toBe('UNCONFIRMED');
    c.retry(0); await attempt(r2 => r2.flush(dto('m-a', 'a.jpg'), { status: 200, statusText: 'OK' }));
    expect(sent).toEqual([key, key, key, key, key]); // five attempts, one logical upload, one key
    expect(c.items()[0]).toMatchObject({ status: 'DONE', note: E2.replay, key });
    ctl.verify();
  });

  it('a re-added file and each other file get their own new key', () => {
    const { c } = http();
    c.add([img('a.jpg'), img('b.jpg')]); c.add([img('a.jpg')]);
    const keys = c.items().map(i => i.key);
    expect(new Set(keys).size).toBe(3); keys.forEach(k => expect(k).toMatch(SERVER_KEY_RULE));
  });

  it('201 is a new upload (no replay text); 200 is a replay shown as "Already stored", with no duplicate warning of its own', async () => {
    const { c, el, f, ctl } = http();
    c.add([img('new.jpg'), img('again.jpg')]);
    const run = c.start();
    ctl.expectOne({ method: 'POST', url: URL }).flush(dto('m-1', 'new.jpg'), { status: 201, statusText: 'Created' }); await tick();
    ctl.expectOne({ method: 'POST', url: URL }).flush(dto('m-2', 'again.jpg'), { status: 200, statusText: 'OK' }); await run; f.detectChanges();
    expect(c.items().map(i => [i.status, i.note, i.dup])).toEqual([['DONE', '', undefined], ['DONE', E2.replay, undefined]]);
    expect(text(el.querySelectorAll('tbody tr')[1])).toContain(E2.replay);
  });

  it('409 IDEMPOTENCY_CONFLICT is FAILED with the "file changed" text, offers no Retry, never resends, and the queue continues', async () => {
    const { c, el, f, ctl } = http();
    c.add([img('a.jpg'), img('b.jpg')]);
    const run = c.start();
    ctl.expectOne({ method: 'POST', url: URL }).flush({ code: 'IDEMPOTENCY_CONFLICT', detail: 'x' }, { status: 409, statusText: 'Conflict' }); await tick();
    ctl.expectOne({ method: 'POST', url: URL }).flush(dto('m-b', 'b.jpg'), { status: 201, statusText: 'Created' }); await run; f.detectChanges();
    expect(c.items()[0]).toMatchObject({ status: 'FAILED', note: E2.conflict, conflict: true });
    expect(rowButtons(el, 0)).toEqual([]);
    c.retry(0); expect(c.items()[0].status).toBe('FAILED'); await c.start(); ctl.verify(); // nothing resent, with any key
    expect(c.items()[1].status).toBe('DONE');
  });

  it('any other 409 (e.g. INVALID_STATE) stays a normal FAILED row with Retry and the same key', async () => {
    const { c, el, f, ctl } = http();
    c.add([img('a.jpg')]); const key = c.items()[0].key;
    const run = c.start();
    ctl.expectOne({ method: 'POST', url: URL }).flush({ code: 'INVALID_STATE', detail: 'Flight is frozen.' }, { status: 409, statusText: 'Conflict' }); await run; f.detectChanges();
    expect(c.items()[0].status).toBe('FAILED'); expect(c.items()[0].conflict).toBeUndefined(); expect(rowButtons(el, 0)).toEqual(['Retry']);
    c.retry(0); const run2 = c.start();
    expect(ctl.expectOne({ method: 'POST', url: URL }).request.headers.get('Idempotency-Key')).toBe(key); await tick(); run2.catch(() => {});
  });

  it('cancel race: the cancelled attempt\'s late reply is ignored and the same-key retry settles the row once', async () => {
    const { c, subs, keys } = manual();
    c.add([img('a.jpg')]);
    const run1 = c.start(); await tick(); c.cancel(0); await run1;
    c.retry(0); const run2 = c.start(); await tick();
    subs[0].next(dto('m-a', 'a.jpg')); subs[0].complete(); // the first request's late success (server stored it)
    expect(c.items()[0].status).toBe('UPLOADING');
    subs[1].next({ ...dto('m-a', 'a.jpg'), replayed: true }); subs[1].complete(); await run2;
    expect(keys).toEqual([keys[0], keys[0]]);
    expect(c.items()[0]).toMatchObject({ status: 'DONE', note: E2.replay });
  });

  it('no second concurrent attempt: Retry does nothing while the item uploads or after it is DONE', async () => {
    const { c, subs } = manual();
    c.add([img('a.jpg')]);
    const run = c.start(); await tick();
    c.retry(0); expect(c.items()[0].status).toBe('UPLOADING');
    subs[0].next(dto('m-a', 'a.jpg')); subs[0].complete(); await run;
    c.retry(0); expect(c.items()[0].status).toBe('DONE'); expect(subs.length).toBe(1);
  });

  it('R6a is kept: a replayed duplicate still shows its duplicate warning', async () => {
    const { c, subs } = manual();
    c.add([img('dup.jpg')]);
    const run = c.start(); await tick();
    subs[0].next({ ...dto('m-d', 'dup.jpg', 'm2'), replayed: true }); subs[0].complete(); await run;
    expect(c.items()[0].status).toBe('DONE'); expect(c.items()[0].dup).toBeDefined();
  });

  it('MOCK honours keys: same key + same file replays the same asset, a different file is 409, a new key is a new asset', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: MockDataApi }] });
    const api = TestBed.inject(DataApi); const a = img('a.jpg');
    const first = await firstValueFrom(api.uploadMedia('AG-FLT-034', a, 'key-aaaaaaaa'));
    const again = await firstValueFrom(api.uploadMedia('AG-FLT-034', a, 'key-aaaaaaaa'));
    expect(first.replayed).toBeFalsy(); expect(again).toMatchObject({ id: first.id, replayed: true });
    await expect(firstValueFrom(api.uploadMedia('AG-FLT-034', img('a.jpg', 'changed'), 'key-aaaaaaaa'))).rejects.toMatchObject({ status: 409 });
    const other = await firstValueFrom(api.uploadMedia('AG-FLT-034', a, 'key-bbbbbbbb'));
    expect(other.id).not.toBe(first.id); expect(other.replayed).toBeFalsy();
  });
});
