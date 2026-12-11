import { Injectable, inject } from '@angular/core';
import { Observable, delay, forkJoin, from, map, of, throwError } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { DataApi, Uploaded, blocked } from '../core/data.api';
import { isVisible } from '../core/notifications';
import { effectiveVerdict, reviewChanges } from '../core/review-queue';
import { APPROVED_CLASSES } from '../core/classes';

import { AccountRow, AccountStatus, AnalysisJobDto, AnalyticsReportRow, AuditRow, DashboardDto, DashboardFilter, Decision, DetectionDto, DetectionReviewsDto, DisputeDto, FlightDto, MediaDto, MissionDto, MissionInput, NotificationRow, ReportReadiness, ReportRow, Role, ActivityRow, ReviewFrame, ReviewVersionDto, ShareRow, Verdict, SourceReviewsDto, BatchSourceReviewDto, OrgUnit, MissedRiskSourceDto, MissedRiskVersionDto } from '../core/models';

const now = () => new Date().toISOString();
const fail = (status: number, code: string) => throwError(() => ({ status, error: { code } }));
const det = (id: number, className: string, confidence: number, b: [number, number, number, number]) =>
  ({ id, className, confidence, xMin: b[0], yMin: b[1], xMax: b[2], yMax: b[3], imageWidth: 1280, imageHeight: 720, provenance: 'Mock', modelName: 'YOLO11', modelVersion: 'demo-mock' });

const mockDispute = (id: string, detectionId: number, frame: string, className: string, confidence: number, b: [number, number, number, number],
  timestampMs: number, against: Verdict, note: string): DisputeDto => ({
  id, state: 'Open', effectiveVerdict: null, version: 'v1', openedAtUtc: '2026-11-18T09:00:00Z', updatedAtUtc: '2026-11-18T09:00:00Z',
  detectionId, jobId: 'a1111111-0000-0000-0000-000000000001', missionCode: 'AG-2026-017', flightCode: 'AG-FLT-034', className, confidence, provenance: 'MOCK',
  sourceMediaId: null, sourceFrameId: frame, videoMediaId: 'm1', timestampMs, xMin: b[0], yMin: b[1], xMax: b[2], yMax: b[3], imageWidth: 1280, imageHeight: 720,
  currentVerdicts: [
    { reviewerPublicUid: 'PHI-0001', versionNo: 1, verdict: 'CORRECT', comment: 'Standing water visible', createdAtUtc: '2026-11-18T08:40:00Z', isCurrent: true, isMine: false },
    { reviewerPublicUid: 'PHI-0002', versionNo: 2, verdict: against, comment: note, createdAtUtc: '2026-11-18T09:00:00Z', isCurrent: true, isMine: false },
  ],
  history: [{ action: 'Opened', effectiveVerdict: null, reason: null, actorPublicUid: 'PHI-0002', occurredAtUtc: '2026-11-18T09:00:00Z' }],
  callerReviewed: false,
});

/**
 * DEV-ONLY deterministic mock data. Every value is synthetic: nothing here is real evidence, real AI output,
 * a real GPS position or a persisted server record. This file is excluded from production builds.
 */
@Injectable()
export class MockDataApi extends DataApi {
  override readonly isMock = true;
  private missionsDb: MissionDto[] = [
    { code: 'AG-2026-017', name: 'Canal bank survey', locationName: 'Demo location A', missionDate: '2026-11-12', notes: 'Synthetic sample', state: 'Active', organizationUnitCode: 'DEMO', createdByPublicUid: 'PHI-0001', isOwner: true, flightCount: 2, version: 'v1', access: 'OWNER' },
    { code: 'AG-2026-016', name: 'Market drainage', locationName: 'Demo location B', missionDate: '2026-11-08', notes: null, state: 'Draft', organizationUnitCode: 'DEMO', createdByPublicUid: 'PHI-0002', isOwner: false, flightCount: 1, version: 'v1', access: 'VIEWER' },
    { code: 'AG-2026-015', name: 'School perimeter', locationName: 'Demo location C', missionDate: '2026-11-02', notes: null, state: 'Completed', organizationUnitCode: 'DEMO', createdByPublicUid: 'PHI-0001', isOwner: true, flightCount: 1, version: 'v1', access: 'OWNER' },
  ];
  private accountsDb: AccountRow[] = [
    { uid: 'SPHI-0001', name: 'Demo SPHI One', email: 'sphi1@example.invalid', role: 'SPHI', status: 'ACTIVE', lastLogin: '2026-11-12', unit: 'DEMO' },
    { uid: 'PHI-0001', name: 'Demo PHI One', email: 'phi1@example.invalid', role: 'PHI', status: 'ACTIVE', lastLogin: '2026-11-12', unit: 'DEMO' },
    { uid: 'PHI-0002', name: 'Demo PHI Two', email: 'phi2@example.invalid', role: 'PHI', status: 'ACTIVE', lastLogin: '2026-11-11', unit: 'DEMO' },
    { uid: 'PHI-0003', name: 'Demo PHI Three', email: 'phi3@example.invalid', role: 'PHI', status: 'PENDING', lastLogin: null, unit: 'DEMO' },
    { uid: 'PHI-0004', name: 'Demo PHI Four', email: 'phi4@example.invalid', role: 'PHI', status: 'DISABLED', lastLogin: '2026-10-20', unit: 'DEMO' },
  ];
  private sharesDb: Record<string, ShareRow[]> = {
    'AG-2026-017': [{ uid: 'PHI-0001', name: 'Demo PHI One', grant: 'OWNER', status: 'ACTIVE' }, { uid: 'PHI-0002', name: 'Demo PHI Two', grant: 'EDITOR', status: 'ACTIVE' }],
  };
  private reportsDb: ReportRow[] = [
    { id: 'mock-rpt-2', code: 'MOCK-RPT-002', missionCode: 'AG-2026-017', versionNo: 2, kind: 'DRAFT', createdAtUtc: '2026-11-10T08:00:00Z', createdByPublicUid: 'PHI-0001', sizeBytes: 0, sha256: '', containsMock: true },
    { id: 'mock-rpt-1', code: 'MOCK-RPT-001', missionCode: 'AG-2026-017', versionNo: 1, kind: 'DRAFT', createdAtUtc: '2026-11-09T08:00:00Z', createdByPublicUid: 'PHI-0001', sizeBytes: 0, sha256: '', containsMock: true },
  ];
  private auth = inject(AuthService);
  /** Per-user read state so one user's reads never leak to another. */
  private readBy: Record<string, Set<string>> = {};
  /** DEV-ONLY notification fixtures. audience/recipients/missionCode model the server-side scoping the real API must apply. */
  private noteDb: (Omit<NotificationRow, 'link' | 'read'> & { links: Partial<Record<Role, string>> })[] = [
    { id: 'n1', text: 'AI analysis finished for flight AG-FLT-034: 3 completed. Potential findings are ready for human review.', category: 'AI', audience: ['PHI', 'SPHI'], missionCode: 'AG-2026-017', links: { PHI: '/flights/AG-FLT-034/review', SPHI: '/flights/AG-FLT-034/review' } },
    { id: 'n2', text: 'Review pending on AG-FLT-034', category: 'REVIEW', audience: ['PHI', 'SPHI'], missionCode: 'AG-2026-017', links: { PHI: '/flights/AG-FLT-034/review', SPHI: '/flights/AG-FLT-034/review' } },
    { id: 'n3', text: 'You were granted Editor access to AG-2026-016', category: 'MISSION', audience: ['PHI'], recipients: ['PHI-0001'], missionCode: 'AG-2026-016', links: { PHI: '/missions/AG-2026-016' } },
    { id: 'n4', text: 'Review pending on a mission outside your scope (AG-2026-099)', category: 'REVIEW', audience: ['PHI', 'SPHI'], missionCode: 'AG-2026-099', links: { PHI: '/missions/AG-2026-099', SPHI: '/missions/AG-2026-099' } },
    { id: 'n5', text: 'Dispute DSP-MOCK-006 opened in your group', category: 'SUPERVISION', audience: ['SPHI'], links: { SPHI: '/sphi/work-center' } },
    { id: 'n6', text: 'Account PHI-0003 is awaiting first login', category: 'ACCOUNT', audience: ['SA', 'SPHI'], links: { SA: '/admin/accounts/PHI-0003/status', SPHI: '/sphi/phis/PHI-0003/security' } },
    { id: 'n7', text: 'Account PHI-0004 was disabled', category: 'ACCOUNT', audience: ['SA', 'SPHI'], links: { SA: '/admin/accounts/PHI-0004/status', SPHI: '/sphi/phis/PHI-0004/security' } },
    { id: 'n8', text: 'One-time reset issued for PHI-0002', category: 'SECURITY', audience: ['SA'], links: { SA: '/admin/accounts/PHI-0002/reset' } },
    { id: 'n9', text: 'Draft report MOCK-RPT-002 is ready', category: 'REPORT', audience: ['PHI', 'SPHI'], missionCode: 'AG-2026-017', links: { PHI: '/reports', SPHI: '/reports' } },
  ];
  /** Missions each mock user may access (mission-level authorization, not role alone). Super Admin: none. */
  private accessible(uid: string, role: Role): ReadonlySet<string> | null {
    if (role === 'SA') return new Set();
    if (role === 'SPHI') return new Set(['AG-2026-017', 'AG-2026-016', 'AG-2026-015']);
    return uid === 'PHI-0001' ? new Set(['AG-2026-017', 'AG-2026-016', 'AG-2026-015']) : new Set();
  }
  private audit: AuditRow[] = [
    { time: '12 Nov 09:42', actor: 'SA-0001', target: 'PHI-0002', action: 'Account status reviewed', status: 'EXAMPLE' },
    { time: '11 Nov 16:24', actor: 'SA-0001', target: 'PHI-0003', action: 'Reset eligibility checked', status: 'EXAMPLE' },
    { time: '10 Nov 11:06', actor: 'SPHI-0001', target: 'PHI-0004', action: 'Account disabled', status: 'EXAMPLE' },
  ];
  private reviewDb: ReviewFrame[] = [
    { id: 'f1', name: 'IMG_00456.jpg', timestampMs: 0, gps: 'CAMERA_ONLY', detections: [det(1, 'Tire', 0.92, [150, 330, 700, 690]), det(2, 'Container', 0.87, [800, 90, 1180, 560])] },
    { id: 'f2', name: 'IMG_00457.jpg', timestampMs: 5000, gps: 'UNVERIFIED', detections: [det(3, 'Container', 0.91, [380, 260, 820, 640])] },
    { id: 'f3', name: 'IMG_00458.jpg', timestampMs: 10000, gps: 'ABSENT', detections: [] },
    { id: 'f4', name: 'IMG_00459.jpg', timestampMs: 15000, gps: 'UNVERIFIED', detections: [det(4, 'Drain-Inlet', 0.84, [900, 380, 1200, 650]), det(5, 'Tire', 0.77, [100, 100, 420, 330])] },
  ];

  /** Synthetic disputes on demo frames f1/f2: two mock reviewers disagree. Nothing is persisted. */
  private disputesDb: DisputeDto[] = [
    mockDispute('dsp-mock-1', 1, 'f1', 'Tire', 0.92, [150, 330, 700, 690], 0, 'FALSE_POSITIVE', 'Looks like a shadow'),
    mockDispute('dsp-mock-2', 3, 'f2', 'Container', 0.91, [380, 260, 820, 640], 5000, 'WRONG_CLASS', 'A bucket, not a container'),
  ];
  /**
   * R3 browser scenario (synthetic): flight AG-FLT-032, the only flight of mission AG-2026-015. Boxes at 0.05, 0.80 and
   * 0.30 need review; the 0.20 box already has an agreed verdict. That mission's readiness is derived from this state, so
   * the review page's count reconciles and the display filter really hides boxes.
   */
  private r3Db: ReviewFrame[] = [
    { id: 'r3a', name: 'R3_A.jpg', timestampMs: 0, gps: 'ABSENT', detections: [det(11, 'Container', 0.05, [100, 100, 300, 300]), det(12, 'Tire', 0.8, [600, 200, 900, 500])] },
    { id: 'r3b', name: 'R3_B.jpg', timestampMs: 5000, gps: 'ABSENT', detections: [det(13, 'Container', 0.3, [200, 150, 500, 450]), det(14, 'Tire', 0.2, [700, 300, 1000, 600])] },
  ];
  /**
   * R4 browser scenario (synthetic): flight AG-FLT-036, one video. Four Tire boxes within 2 s form one D19a
   * "possibly the same object" group (each still needs its own review); the Container box is not in the group.
   */
  private r4Db: ReviewFrame[] = [0, 500, 1000, 1500].map((ms, k) => ({ id: `g${k + 1}`, videoId: 'vr4', name: `R4_VID.mp4 · 00:0${Math.floor(ms / 1000)}`, timestampMs: ms, gps: 'ABSENT' as const,
    detections: [det(21 + k, 'Tire', 0.7 + k / 100, [200 + 20 * k, 200, 500 + 20 * k, 480]), ...(k === 2 ? [det(25, 'Container', 0.66, [700, 150, 1000, 420])] : [])] }));
  private reviewsDb: Record<number, ReviewVersionDto[]> = {
    14: [{ reviewerPublicUid: 'PHI-0002', versionNo: 1, verdict: 'FALSE_POSITIVE', comment: null, createdAtUtc: '2026-11-18T09:00:00Z', isCurrent: true, isMine: false }],
  };
  private reviewSummary(id: number): DetectionReviewsDto {
    const versions = this.reviewsDb[id] ?? []; const mine = versions.filter(v => v.isMine).map(v => v.versionNo);
    const d = this.disputesDb.find(x => x.detectionId === id);
    return { detectionId: id, myCurrentVersion: mine.length ? Math.max(...mine) : 0, versions, dispute: d ? { id: d.id, state: d.state, effectiveVerdict: d.effectiveVerdict, openedAtUtc: d.openedAtUtc, updatedAtUtc: d.updatedAtUtc, version: d.version } : null };
  }
  jobReviews() { return of(this.reviewDb.flatMap(f => f.detections.map(d => this.reviewSummary(d.id)))).pipe(delay(40)); }
  submitDetectionReview(id: number, verdict: Verdict, comment: string, expectedVersion: number, correctedClassId?: number) {
    const cls = APPROVED_CLASSES.find(c => c.id === correctedClassId);
    if (verdict === 'WRONG_CLASS' ? !comment.trim() || !cls : correctedClassId != null) return fail(400, 'VALIDATION_FAILED');
    const cur = this.reviewSummary(id).myCurrentVersion; if (cur !== expectedVersion) return fail(409, 'VERSION_CONFLICT');
    const uid = this.auth.user()?.uid ?? 'PHI-0001';
    this.reviewsDb[id] = [...(this.reviewsDb[id] ?? []).map(v => (v.isMine ? { ...v, isCurrent: false } : v)),
      { reviewerPublicUid: uid, versionNo: cur + 1, verdict, comment: comment.trim() || null, createdAtUtc: now(), isCurrent: true, isMine: true,
        correctedClassId: cls?.id ?? null, correctedClassName: verdict === 'WRONG_CLASS' ? cls?.name ?? null : null }];
    return of(this.reviewSummary(id)).pipe(delay(80));
  }
  disputes(state?: 'Open' | 'Resolved') { return of(this.disputesDb.filter(d => !state || d.state === state)).pipe(delay(60)); }
  resolveDispute(id: string, effectiveVerdict: Verdict, reason: string, expectedVersion: string, effectiveCorrectedClassId?: number) {
    const cls = APPROVED_CLASSES.find(c => c.id === effectiveCorrectedClassId)?.name ?? null;
    if (effectiveVerdict === 'UNSURE' || reason.trim().length < 3 || (effectiveVerdict === 'WRONG_CLASS') !== (cls !== null)) return fail(400, 'VALIDATION_FAILED');
    const cur = this.disputesDb.find(x => x.id === id); if (!cur) return fail(404, 'NOT_FOUND');
    if (cur.state !== 'Open') return fail(409, 'INVALID_STATE');
    if (cur.version !== expectedVersion) return fail(409, 'VERSION_CONFLICT');
    const next: DisputeDto = { ...cur, state: 'Resolved', effectiveVerdict, effectiveCorrectedClassName: cls, version: cur.version + 'r', updatedAtUtc: now(),
      history: [...cur.history, { action: 'Resolved', effectiveVerdict, reason: reason.trim(), actorPublicUid: this.auth.user()?.uid ?? 'SPHI-0001', occurredAtUtc: now(), effectiveCorrectedClassName: cls }] };
    this.disputesDb = this.disputesDb.map(x => (x.id === id ? next : x)); return of(next).pipe(delay(80));
  }
  /** Synthetic dashboard. The mission filter narrows the mission list; the counts are the same demo values for any selection. */
  dashboard(filter: DashboardFilter = {}) {
    const all = this.missionsDb.map(m => ({ code: m.code, name: m.name, state: m.state }));
    const selected = all.filter(m => (!filter.missionCode || m.code === filter.missionCode) && (!filter.missionName || m.name.trim().toLowerCase() === filter.missionName.trim().toLowerCase()));
    return of<DashboardDto>({
      scope: 'MOCK', unitCode: 'DEMO', missionsByState: { Active: 1, Draft: 1, Completed: 1 }, flightsByState: { Planned: 1 + this.flightsAdded.length, Uploaded: 2, Analyzed: 1 },
      images: 18, videos: 1, extractedFrames: 12, realDetections: 0, mockDetections: 5, notAvailable: ['reports'],
      selectedMissions: selected, availableMissions: all,
      reviewOutcomes: { findings: 5, notReviewed: 2, correct: 1, falsePositive: 0, wrongClass: 0, unsure: 0, disputed: 2 },
      currentAiFindings: 5, reviewThreshold: null, missedByAi: 0, aiPotentialFindingsByClass: {}, // MOCK has no REAL findings
      recentActivity: [
        { action: 'MEDIA_UPLOADED', missionCode: 'AG-2026-017', missionName: 'Canal bank survey', flightCode: 'AG-FLT-034', actorPublicUid: 'PHI-0001', occurredAtUtc: new Date(Date.now() - 8 * 60_000).toISOString() },
        { action: 'AI_JOB_CREATED', missionCode: 'AG-2026-017', missionName: 'Canal bank survey', flightCode: 'AG-FLT-034', actorPublicUid: 'PHI-0001', occurredAtUtc: new Date(Date.now() - 15 * 60_000).toISOString() },
        { action: 'REVIEW_DISPUTE_OPENED', missionCode: 'AG-2026-017', missionName: 'Canal bank survey', flightCode: 'AG-FLT-034', actorPublicUid: 'PHI-0002', occurredAtUtc: new Date(Date.now() - 32 * 60_000).toISOString() },
      ],
    }).pipe(delay(80));
  }
  missions(search = '', state = '') {
    const q = search.toLowerCase();
    const items = this.missionsDb.filter(m => (!q || (m.name + m.code + m.locationName).toLowerCase().includes(q)) && (!state || m.state === state));
    return of({ items, page: 1, pageSize: 20, totalCount: items.length }).pipe(delay(80));
  }
  mission(code: string) { const m = this.missionsDb.find(x => x.code === code); return m ? of(m) : fail(404, 'NOT_FOUND'); }
  createMission(m: MissionInput) {
    const x: MissionDto = { code: 'AG-MOCK-' + String(this.missionsDb.length + 1).padStart(3, '0'), name: m.name, locationName: m.locationName, missionDate: m.missionDate, notes: m.notes ?? null, state: 'Draft', organizationUnitCode: 'DEMO', createdByPublicUid: 'PHI-0001', isOwner: true, flightCount: 0, version: 'v1', access: 'OWNER', inspectionRadiusM: m.inspectionRadiusM ?? null };
    this.missionsDb = [x, ...this.missionsDb]; return of(x).pipe(delay(120));
  }
  updateMission(code: string, m: MissionInput, version: string) {
    const cur = this.missionsDb.find(x => x.code === code); if (!cur) return fail(404, 'NOT_FOUND');
    if (cur.version !== version) return fail(409, 'VERSION_CONFLICT');
    const { location: _location, ...fields } = m; // the mock keeps no structured location (real mode saves it, migration #9)
    const next: MissionDto = { ...cur, ...fields, notes: m.notes ?? null, version: 'v' + (parseInt(cur.version.slice(1), 10) + 1) };
    this.missionsDb = this.missionsDb.map(x => (x.code === code ? next : x)); return of(next);
  }
  transitionMission(code: string, target: string, reason: string, version: string) {
    const cur = this.missionsDb.find(x => x.code === code); if (!cur) return fail(404, 'NOT_FOUND');
    if (cur.version !== version) return fail(409, 'VERSION_CONFLICT');
    if (!cur.isOwner) return fail(403, 'FORBIDDEN');
    if (target === 'Archived' && !reason.trim()) return fail(400, 'VALIDATION_FAILED');
    const next = { ...cur, state: target, version: 'v' + (parseInt(cur.version.slice(1), 10) + 1) };
    this.missionsDb = this.missionsDb.map(x => (x.code === code ? next : x)); return of(next);
  }
  /** Session-local flight records created in the dev mock. Never persisted; lost on reload. */
  private flightsAdded: FlightDto[] = [];
  /** Seed flights per mission (counts match each mission's flightCount). Unknown/new missions have none. */
  private seedFlights(missionCode: string): FlightDto[] {
    const f = (code: string, flightNo: number, state: string, notes: string | null, capturedAtUtc: string | null): FlightDto => ({ code, missionCode, flightNo, state, notes, capturedAtUtc, version: 'v1' });
    return ({
      'AG-2026-017': [f('AG-FLT-034', 1, 'Uploaded', 'Morning pass', '2026-11-12T09:14:00Z'), f('AG-FLT-035', 2, 'Planned', null, null)],
      'AG-2026-016': [f('AG-FLT-033', 1, 'Planned', null, null)],
      'AG-2026-015': [f('AG-FLT-032', 1, 'Uploaded', 'School perimeter pass', '2026-11-02T08:30:00Z')],
    } as Record<string, FlightDto[]>)[missionCode] ?? [];
  }
  flights(missionCode: string) { return of<FlightDto[]>([...this.seedFlights(missionCode), ...this.flightsAdded.filter(f => f.missionCode === missionCode)]).pipe(delay(60)); }
  /** Mock flights never reach Reviewed (no mock evidence flow), so there is nothing to complete. */
  transitionFlight() { return fail(409, 'INVALID_STATE'); }
  /** The MOCK engine always draws at least one box, so there is never a no-box image to decide (C-04 4.1 is real mode only). */
  noBoxSources(): Observable<SourceReviewsDto[]> { return of<SourceReviewsDto[]>([]).pipe(delay(40)); }
  submitSourceReview(): Observable<SourceReviewsDto> { return fail(400, 'MOCK_NO_SOURCE_REVIEW'); }
  batchSourceReview(): Observable<BatchSourceReviewDto> { return fail(400, 'MOCK_NO_SOURCE_REVIEW'); }
  /** R4c in MOCK: every demo frame with boxes is a target; records live in this tab only (same rules as the server). */
  private missedDb: { key: string; attemptId: string; uid: string; versions: MissedRiskVersionDto[] }[] = [];
  private missedTargets(flightCode: string): MissedRiskSourceDto[] {
    const frames = flightCode === 'AG-FLT-032' ? this.r3Db : flightCode === 'AG-FLT-036' ? this.r4Db : this.reviewDb;
    const uid = this.auth.user()?.uid ?? 'PHI-0001';
    return frames.filter(f => f.detections.length).map(f => ({ attemptId: 'mock-att-' + f.id, mediaId: f.id, frameId: null, mediaName: f.name, timestampMs: f.timestampMs,
      imageWidth: null, imageHeight: null, records: this.missedDb.filter(r => r.attemptId === 'mock-att-' + f.id).map(r => ({
        recordKey: r.key, reviewerPublicUid: r.uid, isMine: r.uid === uid, current: r.versions[r.versions.length - 1], versions: r.versions })) }));
  }
  missedRisks(flightCode: string) { return of(this.missedTargets(flightCode)).pipe(delay(40)); }
  createMissedRisk(attemptId: string, riskClass: string | null, comment: string) {
    if (comment.trim().length < 3) return fail(400, 'VALIDATION');
    const key = 'mock-mr-' + (this.missedDb.length + 1);
    this.missedDb = [...this.missedDb, { key, attemptId, uid: this.auth.user()?.uid ?? 'PHI-0001',
      versions: [{ versionNo: 1, riskClass, comment: comment.trim(), box: null, isWithdrawn: false, createdAtUtc: now() }] }];
    return of(this.missedTargetOf(attemptId));
  }
  missedRiskVersion(recordKey: string, expectedVersion: number, change: { riskClass: string | null; comment: string } | 'WITHDRAW') {
    const r = this.missedDb.find(x => x.key === recordKey);
    if (!r) return fail(404, 'NOT_FOUND');
    const head = r.versions[r.versions.length - 1];
    if (head.versionNo !== expectedVersion) return fail(409, 'STALE');
    if (head.isWithdrawn) return fail(409, 'INVALID_STATE');
    r.versions = [...r.versions, change === 'WITHDRAW' ? { ...head, versionNo: head.versionNo + 1, isWithdrawn: true, createdAtUtc: now() }
      : { versionNo: head.versionNo + 1, riskClass: change.riskClass, comment: change.comment.trim(), box: null, isWithdrawn: false, createdAtUtc: now() }];
    return of(this.missedTargetOf(r.attemptId));
  }
  private missedTargetOf(attemptId: string): MissedRiskSourceDto {
    return [...this.missedTargets('AG-FLT-032'), ...this.missedTargets('AG-FLT-036'), ...this.missedTargets('')].find(t => t.attemptId === attemptId)!;
  }
  updateFlight(): Observable<FlightDto> { return fail(400, 'MOCK_NO_FLIGHT_SITE'); } // flight sites are saved in real mode only (migration #9)
  createFlight(missionCode: string, name: string, notes: string, _site?: unknown) { // the mock keeps no flight site
    const m = this.missionsDb.find(x => x.code === missionCode);
    if (!m) return fail(404, 'NOT_FOUND');
    if (!m.isOwner) return fail(403, 'FORBIDDEN');
    if (notes.length > 200 || name.trim().length > 100) return fail(400, 'VALIDATION_FAILED');
    const taken = new Set(['AG-2026-017', 'AG-2026-016', 'AG-2026-015'].flatMap(c => this.seedFlights(c).map(f => f.code)).concat(this.flightsAdded.map(f => f.code)));
    let n = this.flightsAdded.length + 1; while (taken.has('AG-FLT-M' + String(n).padStart(3, '0'))) n++;   // identifiers are unique by construction
    const f: FlightDto = { code: 'AG-FLT-M' + String(n).padStart(3, '0'), missionCode, flightNo: this.seedFlights(missionCode).length + this.flightsAdded.filter(x => x.missionCode === missionCode).length + 1, name: name.trim() || null, state: 'Planned', notes: notes.trim() || null, capturedAtUtc: null, version: 'v1', synthetic: true };
    this.flightsAdded = [...this.flightsAdded, f];
    this.missionsDb = this.missionsDb.map(x => (x.code === missionCode ? { ...x, flightCount: x.flightCount + 1 } : x));
    return of(f).pipe(delay(120));
  }
  private missionOf(flightCode: string): string { return ['AG-2026-017', 'AG-2026-016', 'AG-2026-015'].find(c => this.seedFlights(c).some(f => f.code === flightCode)) ?? this.flightsAdded.find(f => f.code === flightCode)?.missionCode ?? 'AG-2026-017'; }
  media(flightCode: string) {
    return of<MediaDto[]>([
      { id: 'm1', flightCode, missionCode: this.missionOf(flightCode), kind: 'Video', contentType: 'video/mp4', originalFileName: 'flight1.mp4', sizeBytes: 120_000_000, evidenceSource: 'MOCK', capturedAtUtc: null, processingState: 'Completed', frameIntervalMs: 5000, processingError: null, frameCount: 4, duplicateOfMediaId: null },
      { id: 'm2', flightCode, missionCode: this.missionOf(flightCode), kind: 'Image', contentType: 'image/jpeg', originalFileName: 'AG_00456.jpg', sizeBytes: 8_400_000, evidenceSource: 'MOCK', capturedAtUtc: null, processingState: 'NotRequired', frameIntervalMs: null, processingError: null, frameCount: 0, duplicateOfMediaId: null },
      { id: 'm3', flightCode, missionCode: this.missionOf(flightCode), kind: 'Video', contentType: 'video/quicktime', originalFileName: 'flight2.mov', sizeBytes: 90_000_000, evidenceSource: 'MOCK', capturedAtUtc: null, processingState: 'Failed', frameIntervalMs: 5000, processingError: 'Frame extraction failed (synthetic example)', frameCount: 0, duplicateOfMediaId: null },
      // R6a duplicate scenario on AG-FLT-032 only, so every other flight keeps the three shared fixtures.
      ...(flightCode === 'AG-FLT-032' ? [
        { id: 'm4', flightCode, missionCode: this.missionOf(flightCode), kind: 'Image', contentType: 'image/jpeg', originalFileName: 'AG_00456_resend.jpg', sizeBytes: 8_400_000, evidenceSource: 'MOCK', capturedAtUtc: null, processingState: 'NotRequired', frameIntervalMs: null, processingError: null, frameCount: 0, duplicateOfMediaId: 'm2' },
        { id: 'm5', flightCode, missionCode: this.missionOf(flightCode), kind: 'Image', contentType: 'image/jpeg', originalFileName: 'IMG_0099.jpg', sizeBytes: 5_100_000, evidenceSource: 'MOCK', capturedAtUtc: null, processingState: 'NotRequired', frameIntervalMs: null, processingError: null, frameCount: 0, duplicateOfMediaId: 'm-not-visible' },
      ] : []),
    ]).pipe(delay(60));
  }
  /**
   * Simulated: nothing is transferred anywhere. Rejects names containing "fail" so error/retry UI can be exercised.
   * R6a: a name containing "duplicate" is flagged as a copy of AG_00456.jpg (m2, listed for every flight); a name
   * containing "orphan" is flagged as a copy of an original this list does not show. The real server flags by SHA-256.
   * E1: a name containing "slow" takes 4 s, so a running upload can be cancelled by hand.
   * E2: honours the Idempotency-Key like the server: the body counts as received when the request starts, so a Retry
   * with the same key replays the stored result (even after a cancel); the same key with a different file is a 409.
   */
  private uploadKeys = new Map<string, { sig: string; dto: MediaDto }>();
  uploadMedia(flightCode: string, file: File, key: string): Observable<Uploaded> {
    if (/fail/i.test(file.name)) return fail(500, 'INTERNAL_ERROR').pipe(delay(150));
    const sig = [flightCode, file.name, file.size, file.lastModified].join('|'), seen = this.uploadKeys.get(key);
    if (seen) return seen.sig === sig ? of<Uploaded>({ ...seen.dto, replayed: true }).pipe(delay(250)) : fail(409, 'IDEMPOTENCY_CONFLICT').pipe(delay(150));
    const duplicateOfMediaId = /duplicate/i.test(file.name) ? 'm2' : /orphan/i.test(file.name) ? 'm-not-visible' : null;
    const dto: MediaDto = { id: 'mock-' + key.slice(0, 8), flightCode, missionCode: this.missionOf(flightCode), kind: file.type.startsWith('video') ? 'Video' : 'Image', contentType: file.type, originalFileName: file.name, sizeBytes: file.size, evidenceSource: 'MOCK', capturedAtUtc: null, processingState: file.type.startsWith('video') ? 'Pending' : 'NotRequired', frameIntervalMs: null, processingError: null, frameCount: 0, duplicateOfMediaId };
    this.uploadKeys.set(key, { sig, dto });
    return of<Uploaded>(dto).pipe(delay(/slow/i.test(file.name) ? 4000 : 250));
  }
  removeDuplicate(_id: string, _reason: string, _confirmation: string) { return fail(409, 'INVALID_STATE'); } // the mock keeps no duplicates to remove
  frames(mediaId: string) { return of(mediaId === 'm1' ? this.reviewDb.map((f, i) => ({ id: f.id, mediaId, frameIndex: i, timestampMs: f.timestampMs, sizeBytes: 1000 })) : []); }
  /** Synthetic demonstration frames (development builds only; the watermark says so). */
  frameBlob(id: string) { return from(fetch(`/demo/frame-${id.replace(/\D/g, '')}.jpg`).then(r => (r.ok ? r.blob() : new Blob([]))).catch(() => new Blob([]))); }
  jobs(flightCode: string) {
    return of<AnalysisJobDto[]>([
      { id: 'a1111111-0000-0000-0000-000000000001', flightCode, missionCode: this.missionOf(flightCode), selectionMode: 'All', state: 'Complete', itemCount: 4, currentAttemptStates: { Completed: 4 }, requestedByPublicUid: 'PHI-0001', createdAtUtc: '2026-11-12T10:02:00Z', provenances: ['MOCK'] },
      { id: 'a2222222-0000-0000-0000-000000000002', flightCode, missionCode: this.missionOf(flightCode), selectionMode: 'Selected', state: 'Partial', itemCount: 3, currentAttemptStates: { Completed: 2, Failed: 1 }, requestedByPublicUid: 'PHI-0001', createdAtUtc: '2026-11-12T11:15:00Z', provenances: ['MOCK'] },
    ]);
  }
  createJob(flightCode: string, mode: 'ALL' | 'SINGLE' | 'SELECTED') {
    return of<AnalysisJobDto>({ id: 'a3333333-0000-0000-0000-000000000003', flightCode, missionCode: this.missionOf(flightCode), selectionMode: mode, state: 'Queued', itemCount: mode === 'ALL' ? 4 : 1, currentAttemptStates: { Queued: 1 }, requestedByPublicUid: 'PHI-0001', createdAtUtc: now(), provenances: [] }).pipe(delay(150));
  }
  detections(jobId: string) {
    const all = this.reviewDb.flatMap(f => f.detections.map(d => ({ ...d, jobId, sourceMediaId: null, sourceFrameId: f.id, coordinateFrame: 'IMAGE_PIXELS', engineName: 'mock', modelName: d.modelName, modelVersion: d.modelVersion } as DetectionDto)));
    return of(all);
  }
  /** Synthetic coverage: the Partial run covered f1–f3, every other run all four demo frames. */
  job(jobId: string) {
    return this.jobs('AG-FLT-001').pipe(map(list => {
      const j = list.find(x => x.id === jobId) ?? { ...list[0], id: jobId };
      const frames = jobId.startsWith('a222') ? ['f1', 'f2', 'f3'] : ['f1', 'f2', 'f3', 'f4'];
      return { ...j, items: frames.map((f, i) => ({ id: `${jobId}-${i}`, ordinal: i + 1, mediaId: null, frameId: f })) };
    }));
  }
  mediaJobs(mediaId: string) { return mediaId === 'm1' ? this.jobs('AG-FLT-001').pipe(delay(40)) : of<AnalysisJobDto[]>([]); }
  /** No demonstration video file exists: the player shows its "no playable video" state and the frames still work. */
  playbackUrl() { return of({ url: '', expiresAtUtc: now() }); }
  retryFailed(jobId: string) { return this.jobs('AG-FLT-001').pipe(delay(60), map(j => ({ ...(j.find(x => x.id === jobId) ?? j[0]), state: 'Processing' }))); }
  createSphi(fullName: string) { this.accountsDb = [...this.accountsDb, { uid: 'SPHI-MOCK', name: fullName, email: 'new@example.invalid', role: 'SPHI', status: 'PENDING', lastLogin: null, unit: 'DEMO' }]; return of({ publicUid: 'SPHI-MOCK', roleKey: 'SPH', temporaryPassword: 'MOCK-not-a-real-secret' }); }
  createPhi(fullName: string, email: string) { this.accountsDb = [...this.accountsDb, { uid: 'PHI-MOCK', name: fullName, email: email || 'none', role: 'PHI', status: 'PENDING', lastLogin: null, unit: 'DEMO' }]; return of({ publicUid: 'PHI-MOCK', roleKey: 'PHI', temporaryPassword: 'MOCK-not-a-real-secret' }); }
  promote(uid: string) { return of({ publicUid: uid, fullName: 'Mock', roleKey: 'SPH', accountStatus: 'Active', organizationUnitCode: 'DEMO' }); }
  notifications() {
    const u = this.auth.user(); if (!u) return of<NotificationRow[]>([]);
    const mine = this.accessible(u.uid, u.role); const seen = this.readBy[u.uid] ?? new Set<string>();
    const rows = this.noteDb.map(({ links, ...n }) => ({ ...n, link: links[u.role] ?? '', read: seen.has(n.id) })).filter(n => isVisible(n, u, mine));
    return of(rows);
  }
  markRead(id: string) { const u = this.auth.user(); if (u) (this.readBy[u.uid] ??= new Set()).add(id); return of(void 0); }
  accountDirectory() { return of(this.accountsDb).pipe(delay(60)); }
  setAccountStatus(uid: string, status: AccountStatus, reason: string) {
    if (!reason.trim()) return fail(400, 'VALIDATION_FAILED');
    const a = this.accountsDb.find(x => x.uid === uid); if (!a) return fail(404, 'NOT_FOUND');
    const n = { ...a, status }; this.accountsDb = this.accountsDb.map(x => (x.uid === uid ? n : x));
    this.audit = [{ time: 'now', actor: 'SA-0001', target: uid, action: `Status set to ${status}`, status: 'MOCK' }, ...this.audit]; return of(n);
  }
  transferPhi(_uid: string, _unitCode: string, _reason: string) { return fail(501, 'BLOCKED'); }
  resetAccount(uid: string, _verificationMethod: string, _reference: string) { return of({ publicUid: uid, roleKey: 'PHI', temporaryPassword: 'MOCK-not-a-real-secret' }); }
  correctAccountEmail(_uid: string, _email: string, _verificationMethod: string, _reference: string) { return fail(501, 'BLOCKED'); }
  shares(code: string) { return of(this.sharesDb[code] ?? [{ uid: 'PHI-0001', name: 'Demo PHI One', grant: 'OWNER' as const, status: 'ACTIVE' as const }]); }
  grantShare(code: string, uid: string, grant: 'EDITOR' | 'VIEWER') {
    const acc = this.accountsDb.find(a => a.uid === uid && a.role === 'PHI'); if (!acc) return fail(404, 'NOT_FOUND');
    const row: ShareRow = { uid, name: acc.name, grant, status: 'ACTIVE' };
    this.sharesDb[code] = [...(this.sharesDb[code] ?? []).filter(s => s.uid !== uid), row]; return of(row);
  }
  shareCandidates(code: string) { return of(this.accountsDb.filter(a => a.role === 'PHI' && a.status === 'ACTIVE' && !(this.sharesDb[code] ?? []).some(s => s.uid === a.uid && s.grant === 'OWNER')).map(a => ({ uid: a.uid, name: a.name }))); }
  /** Mock: illustrative rows only, clearly marked in the page; the real list comes from the redacted audit endpoint. */
  missionActivity(_code: string) {
    return of<ActivityRow[]>([
      { occurredAtUtc: '2026-11-12T08:14:00Z', action: 'MEDIA_UPLOADED', actorUid: 'PHI-0001', flightCode: 'AG-FLT-034', summary: null },
      { occurredAtUtc: '2026-11-12T08:02:00Z', action: 'MISSION_STATE_CHANGED', actorUid: 'PHI-0001', flightCode: null, summary: 'Draft->Active' },
    ]);
  }
  revokeShare(code: string, uid: string) { this.sharesDb[code] = (this.sharesDb[code] ?? []).filter(s => s.uid !== uid || s.grant === 'OWNER'); return of(void 0); }
  /** Demo frames with the in-tab review state (shared with the video page's mock reviews). Nothing is persisted. */
  reviewFrames(flightCode?: string) {
    return of<ReviewFrame[]>((flightCode === 'AG-FLT-032' ? this.r3Db : flightCode === 'AG-FLT-036' ? this.r4Db : this.reviewDb).map(f => ({ ...f, kind: 'frame' as const, detections: f.detections.map(d => {
      const r = this.reviewSummary(d.id);
      return { ...d, myCurrentVersion: r.myCurrentVersion, myVerdict: r.versions.find(v => v.isMine && v.isCurrent)?.verdict ?? null, dispute: r.dispute?.state ?? null, required: effectiveVerdict(r) === null, history: r.versions };
    }) }))).pipe(delay(60));
  }
  submitReview(frame: ReviewFrame, decisions: Record<number, Decision>, note: string, classes: Record<number, number> = {}) {
    const changed = reviewChanges(frame, decisions, note, classes);
    return changed.length ? forkJoin(changed.map(d => this.submitDetectionReview(d.id, decisions[d.id], note, d.myCurrentVersion ?? 0, classes[d.id]))) : of([]);
  }
  mediaBlob() { return of(new Blob([])); }
  reports(m: string) { return of(this.reportsDb.filter(r => r.missionCode === m)); }
  /** Mock readiness: FINAL always locked (no mock review flow reaches full coverage). */
  reportReadiness(m: string) {
    if (m === 'AG-2026-015') return this.r3Readiness(m);
    const counts = { flights: 2, flightsWithoutEvidence: 1, sources: 5, sourcesAnalysed: 5, sourcesFailed: 0, sourcesInProgress: 0, sourcesNotAnalysed: 0, sourcesWithoutBoxes: 2,
      videosExtracting: 0, videosExtractionFailed: 0, detections: 5, detectionsResolved: 2, detectionsNotReviewed: 3, detectionsUnsure: 0, openDisputes: 0, mockDetections: 5, realDetections: 0, mockSources: 5 };
    return of<ReportReadiness>({ missionCode: m, missionState: 'Active', canGenerate: true, canGenerateDraft: true, canGenerateFinal: false, canSignOffFinal: false,
      blockers: [{ code: 'NOT_REVIEWED', text: '3 AI finding(s) have no human review.' }],
      disclosures: [{ code: 'MOCK', text: 'AI results are SYNTHETIC MOCK output, not AI inference.' }], counts }).pipe(delay(60));
  }
  /** R3 scenario: review counts follow the synthetic review state (same rule as the server: no effective verdict). */
  private r3Readiness(m: string) {
    const dets = this.r3Db.flatMap(f => f.detections).map(d => this.reviewSummary(d.id));
    const open = dets.filter(r => effectiveVerdict(r) === null);
    const notReviewed = open.filter(r => !r.versions.length).length;
    const counts = { flights: 1, flightsWithoutEvidence: 0, sources: 2, sourcesAnalysed: 2, sourcesFailed: 0, sourcesInProgress: 0, sourcesNotAnalysed: 0, sourcesWithoutBoxes: 0,
      videosExtracting: 0, videosExtractionFailed: 0, detections: dets.length, detectionsResolved: dets.length - open.length, detectionsNotReviewed: notReviewed,
      detectionsUnsure: open.length - notReviewed, openDisputes: 0, mockDetections: dets.length, realDetections: 0, mockSources: 2, noBoxNotReviewed: 0, noBoxUnresolved: 0 };
    return of<ReportReadiness>({ missionCode: m, missionState: 'Active', canGenerate: true, canGenerateDraft: true, canGenerateFinal: false, canSignOffFinal: false,
      blockers: open.length ? [{ code: 'NOT_REVIEWED', text: `${open.length} AI finding(s) have no effective human review.` }] : [],
      disclosures: [{ code: 'MOCK', text: 'AI results are SYNTHETIC MOCK output, not AI inference.' }], counts }).pipe(delay(60));
  }
  generateReport(m: string, kind: 'DRAFT' | 'FINAL') {
    if (kind === 'FINAL') return fail(409, 'INVALID_STATE');
    const n = this.reportsDb.filter(r => r.missionCode === m).length + 1;
    const r: ReportRow = { id: 'mock-rpt-' + m + '-' + n, code: `MOCK-RPT-${String(n).padStart(3, '0')}`, missionCode: m, versionNo: n, kind, createdAtUtc: now(), createdByPublicUid: 'PHI-0001', sizeBytes: 0, sha256: '', containsMock: true };
    this.reportsDb = [r, ...this.reportsDb]; return of(r).pipe(delay(200));
  }
  /** Honest placeholder: clearly NOT a report, never a PDF. */
  reportPdf(id: string) { return of(new Blob([`AeroGuard MOCK PLACEHOLDER - NOT A REAL INSPECTION REPORT
${id}
Generated by the development mock adapter.
`], { type: 'text/plain' })); }
  analyticsReports(_m: string): Observable<AnalyticsReportRow[]> { return of([]); }
  generateAnalyticsReport(_m: string): Observable<AnalyticsReportRow> { return fail(501, 'BLOCKED'); }
  analyticsReportPdf(_m: string, _v: number): Observable<Blob> { return fail(501, 'BLOCKED'); }
  analytics(m: string) { return of({ missionCode: m, findings: 5, reviewed: 2, pending: 3, disputed: 0, mockFindings: 5, realFindings: 0, sourcesAnalysed: 4, sourcesFailed: 0, byClass: { Tire: 2, Container: 2, 'Drain-Inlet': 1 }, byFlight: { 'AG-FLT-034': 5 } }); }
  accountAudit() { return of(this.audit); }
  // No invented places or coordinates in mock mode: location search shows its "unavailable" state.
  placeSearch() { return blocked(); }
  placeReverse() { return blocked(); }
  basemapUrl() { return null; }
  /** One synthetic unit (the mock SPHI's unit), so the single-unit state shows. */
  orgUnits() { return of<OrgUnit[]>([{ code: 'DEMO', name: 'Demo unit (mock)' }]).pipe(delay(60)); }
}

export { blocked };
