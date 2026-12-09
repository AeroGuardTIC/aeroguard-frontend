import { AnalysisJobDto, DetectionDto, DetectionReviewsDto, FrameDto, MediaDto, ReviewFrame, SourceReviewsDto, Verdict } from './models';

/**
 * Mirror of the server rule ReviewCoverage.Effective: an open dispute is unresolved; a resolved dispute takes the SPHI
 * verdict; otherwise every reviewer's current verdict must agree and must not be UNSURE. null = review still required.
 */
/** Detections whose save would change something: new/changed verdict, a note, or (R4b) a different corrected class. */
export function reviewChanges(frame: ReviewFrame, decisions: Record<number, Verdict>, note: string, classes: Record<number, number> = {}) {
  const savedClass = (d: ReviewFrame['detections'][number]) => d.history?.find(v => v.isMine && v.isCurrent)?.correctedClassId ?? undefined;
  return frame.detections.filter(d => decisions[d.id] && (decisions[d.id] !== d.myVerdict || !d.myCurrentVersion || note.trim()
    || (decisions[d.id] === 'WRONG_CLASS' && classes[d.id] !== savedClass(d))));
}

export function effectiveVerdict(r: DetectionReviewsDto | undefined): Verdict | null {
  if (r?.dispute?.state === 'Open') return null;
  if (r?.dispute?.state === 'Resolved') return r.dispute.effectiveVerdict;
  const current = [...new Set((r?.versions ?? []).filter(v => v.isCurrent).map(v => v.verdict))];
  return current.length === 1 && current[0] !== 'UNSURE' ? current[0] : null;
}

/** R3: the items that still need a human review, counted like the server readiness M (detections + no-box sources). */
export function requiredCount(frames: ReviewFrame[], noBox: SourceReviewsDto[]): number {
  return frames.reduce((a, f) => a + f.detections.filter(d => d.required).length, 0) + noBox.filter(s => s.effective === null).length;
}

/** R4: every detection of the flight in queue order (source, then detection), as "Finding X of Y" counts them. */
export function findingList(frames: ReviewFrame[]): { i: number; id: number }[] {
  return frames.flatMap((f, i) => f.detections.map(d => ({ i, id: d.id })));
}

/** shortcut: fixed heuristic window for D19a grouping (no approved value); replace with DH12 track ids after D-8. */
export const GROUP_WINDOW_MS = 2000;

/**
 * R4 / D19a (I-7.3): presentation-only group = same class, same source video, within GROUP_WINDOW_MS of the given
 * detection. "Possibly the same object" only: every member is still reviewed individually; there is no group verdict.
 * Returns the members (including the detection itself) in queue order, or [] when it has no partner.
 */
export function groupOf(frames: ReviewFrame[], frameIdx: number, detId: number): { i: number; id: number; ms: number; confidence: number }[] {
  const f = frames[frameIdx]; const d = f?.detections.find(x => x.id === detId);
  if (!f || !d || f.kind === 'image' || !f.videoId) return [];
  const members = frames.flatMap((g, i) => g.videoId !== f.videoId || Math.abs(g.timestampMs - f.timestampMs) > GROUP_WINDOW_MS ? []
    : g.detections.filter(x => x.className === d.className).map(x => ({ i, id: x.id, ms: g.timestampMs, confidence: x.confidence })));
  return members.length > 1 ? members : [];
}

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Builds the flight's human-review queue from existing endpoints: for every image or video frame, only the newest run
 * that analysed it counts (same rule as the video page and the dashboard). Sources without findings are left out:
 * image-level review of empty frames is not in S09 V1. Each detection carries the caller's own review state.
 */
export function buildReviewQueue(media: MediaDto[], jobs: AnalysisJobDto[], detections: DetectionDto[],
  reviews: DetectionReviewsDto[], frames: FrameDto[]): ReviewFrame[] {
  const owner = new Map<string, string>();
  for (const j of [...jobs].sort((a, b) => b.createdAtUtc.localeCompare(a.createdAtUtc)))
    for (const i of j.items ?? []) { const k = i.frameId ?? i.mediaId; if (k && !owner.has(k)) owner.set(k, j.id); }

  const byFrame = new Map(frames.map(f => [f.id, f]));
  const byMedia = new Map(media.map(m => [m.id, m]));
  const byReview = new Map(reviews.map(r => [r.detectionId, r]));
  const groups = new Map<string, ReviewFrame>();

  for (const d of detections) {
    const key = d.sourceFrameId ?? d.sourceMediaId;
    if (!key || owner.get(key) !== d.jobId) continue;
    let g = groups.get(key);
    if (!g) {
      const fr = d.sourceFrameId ? byFrame.get(d.sourceFrameId) : undefined;
      const video = fr ? byMedia.get(fr.mediaId) : undefined;
      const image = d.sourceMediaId ? byMedia.get(d.sourceMediaId) : undefined;
      g = {
        id: key, kind: fr ? 'frame' : 'image', videoId: fr?.mediaId, timestampMs: fr?.timestampMs ?? 0, gps: 'ABSENT', detections: [],
        name: fr ? `${video?.originalFileName ?? 'Video'} · ${clock(fr.timestampMs)}` : image?.originalFileName ?? 'Image',
        // Video frames first (by file, then time), then still images by name.
        sortKey: fr ? `0|${video?.originalFileName ?? ''}|${String(fr.frameIndex).padStart(6, '0')}` : `1|${image?.originalFileName ?? key}`,
      };
      groups.set(key, g);
    }
    const r = byReview.get(d.id);
    const mine = r?.versions.find(v => v.isMine && v.isCurrent);
    g.detections.push({
      id: d.id, className: d.className, confidence: d.confidence, xMin: d.xMin, yMin: d.yMin, xMax: d.xMax, yMax: d.yMax,
      imageWidth: d.imageWidth, imageHeight: d.imageHeight, provenance: d.provenance, modelName: d.modelName ?? '', modelVersion: d.modelVersion ?? '',
      myCurrentVersion: r?.myCurrentVersion ?? 0, myVerdict: mine?.verdict ?? null, dispute: r?.dispute?.state ?? null, required: effectiveVerdict(r) === null,
      history: r?.versions ?? [],
    });
  }
  return [...groups.values()].sort((a, b) => ((a.sortKey ?? '') < (b.sortKey ?? '') ? -1 : (a.sortKey ?? '') > (b.sortKey ?? '') ? 1 : 0));
}
