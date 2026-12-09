import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { DataApi, HttpDataApi } from './core/data.api';
import { APPROVED_CLASSES, classChoices } from './core/classes';

describe('R4b structured corrected class (D13)', () => {
  it('offers the approved classes except the one the AI already gave', () => {
    expect(APPROVED_CLASSES.map(c => c.name)).toEqual(['Artificial Container', 'Breeding Place', 'Drain-Inlet', 'Tire']);
    expect(classChoices('Tire').map(c => c.id)).toEqual([0, 1, 2]);
    expect(classChoices('MOCK_CLASS_0')).toHaveLength(4);
  });

  it('sends the class only with WRONG_CLASS, for reviews and SPHI resolutions', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: DataApi, useClass: HttpDataApi }] });
    const api = TestBed.inject(DataApi); const http = TestBed.inject(HttpTestingController);

    const wrong = firstValueFrom(api.submitDetectionReview(7, 'WRONG_CLASS', ' a tire ', 0, 3));
    const r1 = http.expectOne(r => r.url.endsWith('/detections/7/reviews'));
    expect(r1.request.body).toEqual({ verdict: 'WRONG_CLASS', comment: 'a tire', expectedVersion: 0, correctedClassId: 3 });
    r1.flush({ detectionId: 7, myCurrentVersion: 1, versions: [], dispute: null }); await wrong;

    const correct = firstValueFrom(api.submitDetectionReview(7, 'CORRECT', '', 1, 3));
    const r2 = http.expectOne(r => r.url.endsWith('/detections/7/reviews'));
    expect(r2.request.body).toEqual({ verdict: 'CORRECT', comment: null, expectedVersion: 1 }); // stale class is never sent
    r2.flush({ detectionId: 7, myCurrentVersion: 2, versions: [], dispute: null }); await correct;

    const resolve = firstValueFrom(api.resolveDispute('d1', 'WRONG_CLASS', 'Checked', 'v1', 1));
    const r3 = http.expectOne(r => r.url.endsWith('/review-disputes/d1/resolution'));
    expect(r3.request.body).toEqual({ effectiveVerdict: 'WRONG_CLASS', reason: 'Checked', expectedVersion: 'v1', effectiveCorrectedClassId: 1 });
    r3.flush({ id: 'd1', provenance: 'MOCK', className: 'Tire' }); await resolve;
  });
});
