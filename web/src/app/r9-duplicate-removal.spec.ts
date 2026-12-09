import { TestBed } from '@angular/core/testing';
import { provideRouter, ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { DataApi } from './core/data.api';
import { MediaDto } from './core/models';
import { Gallery } from './features/evidence/gallery';

const m = (id: string, dup: string | null) => ({ id, flightCode: 'F-1', missionCode: 'M-1', kind: 'Image', contentType: 'image/png', originalFileName: id + '.png', sizeBytes: 1, evidenceSource: 'USER_UPLOAD', capturedAtUtc: null, processingState: 'NotRequired', frameCount: 0, duplicateOfMediaId: dup }) as unknown as MediaDto;

describe('R9 duplicate removal (gallery)', () => {
  function setup(remove: ReturnType<typeof vi.fn>) {
    const api = { media: vi.fn(() => of([m('a', null), m('b', 'a')])), frames: vi.fn(() => of([])), removeDuplicate: remove, isMock: false };
    TestBed.configureTestingModule({ imports: [Gallery], providers: [provideRouter([]), { provide: DataApi, useValue: api },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ code: 'F-1' }) } } }] });
    const f = TestBed.createComponent(Gallery); f.detectChanges(); return { f, c: f.componentInstance, api };
  }

  it('sends the reason and the typed confirmation, then reloads the list', () => {
    const remove = vi.fn(() => of({}));
    const { f, c, api } = setup(remove);
    c.select(m('b', 'a')); c.reason.set(' Uploaded twice '); c.confirm.set('REMOVE'); f.detectChanges();
    const btn = (f.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('form.rm button[type=submit]')!;
    expect(btn.disabled).toBe(false);
    c.remove(m('b', 'a'));
    expect(remove).toHaveBeenCalledWith('b', 'Uploaded twice', 'REMOVE');
    expect(api.media).toHaveBeenCalledTimes(2);
    expect(c.removed()).toContain('b.png');
  });

  it('keeps the button disabled without REMOVE and shows a server refusal', () => {
    const remove = vi.fn(() => throwError(() => ({ status: 409, error: { detail: 'This upload has AI analysis.' } })));
    const { f, c } = setup(remove);
    c.select(m('b', 'a')); c.reason.set('Uploaded twice'); c.confirm.set('remove'); f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('form.rm button[type=submit]')!.disabled).toBe(true);
    c.remove(m('b', 'a'));
    expect(c.rmError()).not.toBe('');
  });
});
