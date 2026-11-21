import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { DataApi, HttpDataApi } from './core/data.api';
import { AnalysisJobDto, DetectionDto, DetectionReviewsDto, FrameDto, MediaDto, ReviewFrame } from './core/models';
import { buildReviewQueue } from './core/review-queue';

const media = (id: string, kind: 'Video' | 'Image', name: string) => ({ id, kind, originalFileName: name, processingState: kind === 'Video' ? 'Completed' : 'NotRequired' }) as MediaDto;
const job = (id: string, at: string, items: { frameId?: string; mediaId?: string }[]) =>
  ({ id, createdAtUtc: at, items: items.map((i, n) => ({ id: `${id}-${n}`, ordinal: n + 1, frameId: i.frameId ?? null, mediaId: i.mediaId ?? null })) }) as AnalysisJobDto;
const det = (id: number, jobId: string, src: { frameId?: string; mediaId?: string }) => ({
  id, jobId, sourceFrameId: src.frameId ?? null, sourceMediaId: src.mediaId ?? null, className: 'tire', confidence: 0.8,
  xMin: 1, yMin: 1, xMax: 10, yMax: 10, imageWidth: 640, imageHeight: 360, coordinateFrame: 'STORED_PIXEL_XYXY', provenance: 'MOCK', engineName: null, modelName: null, modelVersion: null,
}) as DetectionDto;

describe('flight review queue (real data composition)', () => {
  const frames: FrameDto[] = [{ id: 'fA', mediaId: 'v1', frameIndex: 0, timestampMs: 0, sizeBytes: 1 }, { id: 'fB', mediaId: 'v1', frameIndex: 1, timestampMs: 2000, sizeBytes: 1 }];
  const all = [media('v1', 'Video', 'flight.mp4'), media('i1', 'Image', 'roof.jpg')];

  it('keeps only the newest run per frame/image, orders video frames by time, then images, and carries my review', () => {
    const jobs = [job('old', '2026-11-20T10:00:00Z', [{ frameId: 'fA' }, { frameId: 'fB' }, { mediaId: 'i1' }]), job('new', '2026-11-21T10:00:00Z', [{ frameId: 'fB' }])];
    const dets = [det(1, 'old', { frameId: 'fA' }), det(2, 'old', { frameId: 'fB' }), det(3, 'new', { frameId: 'fB' }), det(4, 'old', { mediaId: 'i1' })];
    const reviews: DetectionReviewsDto[] = [{ detectionId: 3, myCurrentVersion: 2, dispute: { id: 'd', state: 'Open', effectiveVerdict: null, openedAtUtc: '', updatedAtUtc: '', version: 'x' },
      versions: [{ reviewerPublicUid: 'me', versionNo: 2, verdict: 'FALSE_POSITIVE', comment: null, createdAtUtc: '', isCurrent: true, isMine: true }] }];
    const q = buildReviewQueue(all, jobs, dets, reviews, frames);
    expect(q.map((f: ReviewFrame) => [f.id, f.kind, f.name, f.detections.map(d => d.id)])).toEqual([
      ['fA', 'frame', 'flight.mp4 · 00:00', [1]],
      ['fB', 'frame', 'flight.mp4 · 00:02', [3]],          // the newer run replaced detection 2
      ['i1', 'image', 'roof.jpg', [4]],
    ]);
    expect(q[1].detections[0]).toMatchObject({ myCurrentVersion: 2, myVerdict: 'FALSE_POSITIVE', dispute: 'Open' });
    expect(q[0].detections[0]).toMatchObject({ myCurrentVersion: 0, myVerdict: null, dispute: null });
  });

  it('real adapter composes the queue from existing endpoints and saves only changed decisions', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: DataApi, useClass: HttpDataApi }] });
    const api = TestBed.inject(DataApi), http = TestBed.inject(HttpTestingController);
    const p = firstValueFrom(api.reviewFrames('FL-1'));
    http.expectOne('/api/v1/flights/FL-1/media').flush(all);
    http.expectOne('/api/v1/flights/FL-1/ai-jobs').flush([{ id: 'j1', createdAtUtc: '2026-11-21T00:00:00Z' }]);
    await Promise.resolve();
    http.expectOne('/api/v1/ai-jobs/j1').flush(job('j1', '2026-11-21T00:00:00Z', [{ frameId: 'fA' }]));
    http.expectOne('/api/v1/ai-jobs/j1/detections').flush([det(9, 'j1', { frameId: 'fA' })]);
    http.expectOne('/api/v1/ai-jobs/j1/reviews').flush([]);
    http.expectOne('/api/v1/media/v1/frames').flush(frames);
    const q = await p;
    expect(q.map(f => f.id)).toEqual(['fA']);

    const save = firstValueFrom(api.submitReview(q[0], { 9: 'CORRECT' }, ''));
    const req = http.expectOne('/api/v1/detections/9/reviews');
    expect(req.request.body).toEqual({ verdict: 'CORRECT', comment: null, expectedVersion: 0 });
    req.flush({ detectionId: 9, myCurrentVersion: 1, versions: [], dispute: null });
    expect((await save).length).toBe(1);

    const saved = { ...q[0], detections: [{ ...q[0].detections[0], myCurrentVersion: 1, myVerdict: 'CORRECT' as const }] };
    expect(await firstValueFrom(api.submitReview(saved, { 9: 'CORRECT' }, ''))).toEqual([]); // unchanged: nothing sent
    http.verify();
  });
});
