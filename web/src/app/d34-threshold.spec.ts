import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { DataApi, HttpDataApi } from './core/data.api';
import { DetectionDto } from './core/models';

describe('D34 test/demo review threshold', () => {
  it('no screen receives raw boxes the server flags as below the threshold', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: DataApi, useClass: HttpDataApi }] });
    const api = TestBed.inject(DataApi), http = TestBed.inject(HttpTestingController);
    const box = (id: number, below?: boolean) => ({ id, className: 'fixture-class', confidence: below ? 0.1 : 0.9, belowReviewThreshold: below }) as unknown as DetectionDto;
    const p = firstValueFrom(api.detections('j1'));
    http.expectOne(r => r.url.endsWith('/ai-jobs/j1/detections')).flush([box(1), box(2, true), box(3, false)]);
    expect((await p).map(d => d.id)).toEqual([1, 3]);
    TestBed.resetTestingModule();
  });
});
