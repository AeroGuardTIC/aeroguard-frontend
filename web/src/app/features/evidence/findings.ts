import { DetectionDto, FrameDto, Verdict } from '../../core/models';

/** A detection placed on the video timeline through its source frame. */
export interface TimedDetection extends DetectionDto { timestampMs: number; frameIndex: number }

/**
 * One clickable finding: the same class seen in consecutive sampled frames with overlapping boxes.
 * Always a POTENTIAL risk; never a confirmed breeding site.
 */
export interface Finding {
  key: string; className: string; startMs: number; endMs: number; maxConfidence: number;
  best: TimedDetection; detections: TimedDetection[]; frameCount: number;
}

/** Joins detections to this video's frames; detections of other media (e.g. a flight-wide job) are dropped. */
export function timed(detections: DetectionDto[], frames: FrameDto[]): TimedDetection[] {
  const byId = new Map(frames.map(f => [f.id, f]));
  return detections.flatMap(d => {
    const f = d.sourceFrameId ? byId.get(d.sourceFrameId) : undefined;
    return f ? [{ ...d, timestampMs: f.timestampMs, frameIndex: f.frameIndex }] : [];
  }).sort((a, b) => a.timestampMs - b.timestampMs || a.id - b.id);
}

/** Intersection over union of two boxes in relative (0..1) image coordinates. */
export function iou(a: DetectionDto, b: DetectionDto): number {
  const r = (d: DetectionDto) => [d.xMin / d.imageWidth, d.yMin / d.imageHeight, d.xMax / d.imageWidth, d.yMax / d.imageHeight];
  const [ax1, ay1, ax2, ay2] = r(a), [bx1, by1, bx2, by2] = r(b);
  const w = Math.max(0, Math.min(ax2, bx2) - Math.max(ax1, bx1)), h = Math.max(0, Math.min(ay2, by2) - Math.max(ay1, by1));
  const inter = w * h, union = (ax2 - ax1) * (ay2 - ay1) + (bx2 - bx1) * (by2 - by1) - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Groups timed detections into findings. A detection joins an open finding of the same class when it is at most
 * one sampling step after that finding's last frame and its box overlaps the last box by IoU >= minIou.
 * shortcut: frame-to-frame IoU, no motion model; a fast pan splits one object into several findings. Upgrade to
 * tracker IDs from the AI service if Kayal provides them.
 */
export function groupFindings(items: TimedDetection[], intervalMs: number, minIou = 0.1): Finding[] {
  const sorted = [...items].sort((a, b) => a.timestampMs - b.timestampMs || a.id - b.id);
  const findings: Finding[] = [];
  const tracks: { f: Finding; last: TimedDetection[] }[] = [];
  for (let i = 0; i < sorted.length;) {
    const t = sorted[i].timestampMs;
    const seen = new Map<Finding, TimedDetection[]>();
    for (; i < sorted.length && sorted[i].timestampMs === t; i++) {
      const d = sorted[i];
      // Match only against the previous frame's boxes, so two objects in one frame stay two findings.
      const hit = tracks.find(o => o.f.className === d.className && o.f.endMs < t && t - o.f.endMs <= intervalMs * 1.5
        && o.last.some(l => iou(l, d) >= minIou))?.f;
      const f = hit ?? { key: `${d.className}-${d.id}`, className: d.className, startMs: t, endMs: t, maxConfidence: d.confidence, best: d, detections: [], frameCount: 0 };
      if (!hit) { findings.push(f); tracks.push({ f, last: [] }); }
      f.detections.push(d);
      if (d.confidence > f.maxConfidence) { f.maxConfidence = d.confidence; f.best = d; }
      seen.set(f, [...(seen.get(f) ?? []), d]);
    }
    for (const [f, ds] of seen) { f.endMs = t; f.frameCount++; tracks.find(o => o.f === f)!.last = ds; }
  }
  return findings;
}

/**
 * "Latest per frame" across runs: each frame is owned by the newest run that analysed it, and only that run's
 * detections are kept for it. Batches of one long video and partial re-analyses therefore combine correctly,
 * and an older run never shows boxes for a frame a newer run found empty.
 */
export function latestPerFrame(jobs: { id: string; createdAtUtc: string; frameIds: string[] }[], detections: DetectionDto[]): DetectionDto[] {
  const owner = new Map<string, string>();
  for (const j of [...jobs].sort((a, b) => b.createdAtUtc.localeCompare(a.createdAtUtc)))
    for (const f of j.frameIds) if (!owner.has(f)) owner.set(f, j.id);
  return detections.filter(d => d.sourceFrameId !== null && owner.get(d.sourceFrameId) === d.jobId);
}

/** Splits ids into consecutive batches of at most `size` (one long video → several runs). */
export const chunk = <T>(ids: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(ids.length / size) }, (_, i) => ids.slice(i * size, (i + 1) * size));

/** Detections to draw at playback time t: the sampled frame nearest to t, if it is within half a step. */
export function visibleAt(items: TimedDetection[], tMs: number, intervalMs: number): TimedDetection[] {
  let best = -1, dist = Infinity;
  for (const d of items) { const x = Math.abs(d.timestampMs - tMs); if (x < dist) { dist = x; best = d.timestampMs; } }
  return dist <= intervalMs / 2 ? items.filter(d => d.timestampMs === best) : [];
}

/** Stable colour per class for markers and boxes; text labels always accompany it. */
const palette = ['#c62820', '#1f6feb', '#b35c00', '#7a3fb0', '#0b7a75', '#a1165f'];
export function classColor(name: string): string {
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return palette[h % palette.length];
}

export const isMockProvenance = (p: string | null | undefined) => (p ?? '').toUpperCase() === 'MOCK';

/** S09 verdict labels shown to reviewers (a judgement of the AI box, not a field confirmation). */
export const VERDICT_LABEL: Record<Verdict, string> = {
  CORRECT: 'Correct detection', FALSE_POSITIVE: 'False positive', WRONG_CLASS: 'Wrong class', UNSURE: 'Unsure',
};
