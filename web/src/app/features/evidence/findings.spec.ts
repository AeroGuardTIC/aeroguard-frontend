import { DetectionDto, FrameDto } from '../../core/models';
import { chunk, groupFindings, iou, isMockProvenance, latestPerFrame, timed, visibleAt } from './findings';

const frames: FrameDto[] = [0, 2000, 4000, 6000, 8000, 20000].map((t, i) => ({ id: 'f' + i, mediaId: 'v', frameIndex: i, timestampMs: t, sizeBytes: 1 }));
let n = 0;
const det = (frame: string, className: string, conf: number, x: number, y = 100): DetectionDto => ({
  id: ++n, jobId: 'j', sourceMediaId: null, sourceFrameId: frame, className, confidence: conf,
  xMin: x, yMin: y, xMax: x + 200, yMax: y + 200, imageWidth: 1000, imageHeight: 1000,
  coordinateFrame: 'PIXEL', provenance: 'MOCK', engineName: 'MOCK-synthetic-not-ai', modelName: null, modelVersion: null,
});

describe('video findings', () => {
  it('joins detections to frame timestamps and drops other media', () => {
    const t = timed([det('f2', 'tire', 0.5, 0), det('other', 'tire', 0.9, 0)], frames);
    expect(t.map(d => [d.timestampMs, d.frameIndex])).toEqual([[4000, 2]]);
  });

  it('merges the same object across consecutive frames and keeps the strongest detection', () => {
    const items = timed([det('f0', 'tire', 0.4, 100), det('f1', 'tire', 0.9, 120), det('f2', 'tire', 0.6, 140)], frames);
    const [f, ...rest] = groupFindings(items, 2000);
    expect(rest).toEqual([]);
    expect([f.startMs, f.endMs, f.frameCount, f.maxConfidence, f.best.timestampMs]).toEqual([0, 4000, 3, 0.9, 2000]);
  });

  it('splits on a different class, a time gap, or boxes that do not overlap', () => {
    const items = timed([
      det('f0', 'tire', 0.5, 100), det('f1', 'container', 0.5, 100),   // class changes
      det('f3', 'tire', 0.5, 100), det('f4', 'tire', 0.5, 700),        // f3→f4 boxes far apart
      det('f5', 'tire', 0.5, 700),                                     // 12 s gap after f4
    ], frames);
    const g = groupFindings(items, 2000);
    expect(g.map(f => `${f.className}@${f.startMs}-${f.endMs}`)).toEqual(['tire@0-0', 'container@2000-2000', 'tire@6000-6000', 'tire@8000-8000', 'tire@20000-20000']);
  });

  it('keeps two objects in one frame as two findings', () => {
    const g = groupFindings(timed([det('f0', 'tire', 0.5, 0), det('f0', 'tire', 0.6, 600)], frames), 2000);
    expect(g.length).toBe(2);
    expect(g.every(f => f.frameCount === 1)).toBe(true);
  });

  it('shows boxes only near a sampled frame during playback', () => {
    const items = timed([det('f1', 'tire', 0.5, 0), det('f1', 'pot', 0.5, 500)], frames);
    expect(visibleAt(items, 2400, 2000).length).toBe(2);
    expect(visibleAt(items, 3100, 2000).length).toBe(0);
    expect(visibleAt([], 0, 2000)).toEqual([]);
  });

  it('keeps, per frame, only the newest run that analysed it', () => {
    const d = (id: number, frame: string, jobId: string) => ({ ...det(frame, 'tire', 0.5, 0), id, jobId });
    const jobs = [
      { id: 'old', createdAtUtc: '2026-11-19T10:00:00Z', frameIds: ['f0', 'f1', 'f2'] },
      { id: 'new', createdAtUtc: '2026-11-19T11:00:00Z', frameIds: ['f1'] },   // re-analysed f1 only, found nothing
      { id: 'batch2', createdAtUtc: '2026-11-19T10:00:01Z', frameIds: ['f3'] },
    ];
    const kept = latestPerFrame(jobs, [d(1, 'f0', 'old'), d(2, 'f1', 'old'), d(3, 'f3', 'batch2'), d(4, 'f2', 'old')]);
    expect(kept.map(x => x.id)).toEqual([1, 3, 4]); // the old box on f1 is dropped: the newer run saw no risk there
  });

  it('splits frame ids into batches of at most the run limit', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk(Array.from({ length: 1200 }, (_, i) => i), 600).map(b => b.length)).toEqual([600, 600]);
    expect(chunk([], 600)).toEqual([]);
  });

  it('computes IoU and reads provenance case-insensitively', () => {
    const a = det('f0', 'x', 1, 0, 0);
    expect(iou(a, a)).toBe(1);
    expect(iou(a, det('f0', 'x', 1, 500, 500))).toBe(0);
    expect(isMockProvenance('Mock')).toBe(true);
    expect(isMockProvenance('MOCK')).toBe(true);
    expect(isMockProvenance('REAL')).toBe(false);
  });
});
