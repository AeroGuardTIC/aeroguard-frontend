import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, concat, forkJoin, map, of, switchMap, throwError, toArray } from 'rxjs';
import { environment } from '../../environments/environment';
import { buildReviewQueue, reviewChanges } from './review-queue';
import { slStamp } from './format-time';
import { LocationInput, AccountSummaryDto, AnalysisJobDto, CreatedAccountDto, DashboardDto, DashboardFilter, DetectionDto, FlightDto, FrameDto, MediaDto, MissionDto, MissionInput, PagedResult, PlaybackUrlDto, AccountRow, AccountStatus, ShareRow, Decision, ReviewFrame, ReportRow, ReportReadiness, AuditRow, asUtc, ActivityRow, ShareCandidate, roleFromKey, NotificationRow, NotificationCategory, Role, AnalyticsDto, AnalyticsReportRow, DetectionReviewsDto, DisputeDto, Verdict, PlaceDto, SourceReviewsDto, SourceVerdict, BatchSourceReviewDto, classLabel, OrgUnit, MissedRiskSourceDto } from './models';

/** D33: every API response that carries an AI class name is relabelled once here, so every screen shows the same label. */
const labelled = <T extends { className: string }>(x: T): T => ({ ...x, className: classLabel(x.className) });

/** Backend integration port. Real adapter = HttpDataApi (verified endpoints only); anything without an endpoint reports 501 BLOCKED. */
export abstract class DataApi {
  readonly isMock: boolean = false;
  abstract dashboard(filter?: DashboardFilter): Observable<DashboardDto>;
  abstract missions(search?: string, state?: string, page?: number, pageSize?: number): Observable<PagedResult<MissionDto>>;
  abstract mission(code: string): Observable<MissionDto>;
  abstract createMission(m: MissionInput): Observable<MissionDto>;
  abstract updateMission(code: string, m: MissionInput, version: string): Observable<MissionDto>;
  abstract transitionMission(code: string, target: string, reason: string, version: string): Observable<MissionDto>;
  abstract flights(missionCode: string): Observable<FlightDto[]>;
  /** PATCH replaces name and notes (send the current ones); a missing site leaves it unchanged, an empty site clears it. */
  abstract updateFlight(code: string, body: { name: string | null; notes: string; site?: LocationInput; siteOverrideReason?: string }, version: string): Observable<FlightDto>;
  /** `site`: the flight site a person chose (migration #9 / D1), never drone GPS. */
  /** siteOverrideReason: required by the server only when the site lies beyond the warning radius (SITE_OUTSIDE_MISSION_AREA). */
  abstract createFlight(missionCode: string, name: string, notes: string, site?: LocationInput | null, siteOverrideReason?: string): Observable<FlightDto>;
  /** Manual flight steps only (Reviewed → Completed, Completed → Reviewed with a reason); the other states are system-derived. */
  abstract transitionFlight(code: string, target: string, reason: string, version: string): Observable<FlightDto>;
  abstract media(flightCode: string): Observable<MediaDto[]>;
  /** E2: key = the upload item's Idempotency-Key, created once per logical upload and reused on every retry of it. */
  abstract uploadMedia(flightCode: string, file: File, key: string): Observable<Uploaded>;
  abstract frames(mediaId: string): Observable<FrameDto[]>;
  /** R9 / DEC-B1: permanently removes a later byte-identical copy (owner or supervising SPHI; server enforces every rule). */
  abstract removeDuplicate(mediaId: string, reason: string, confirmation: string): Observable<unknown>;
  abstract frameBlob(frameId: string): Observable<Blob>;
  /** A still image's protected original (Bearer-authenticated), for the review viewer. */
  abstract mediaBlob(mediaId: string): Observable<Blob>;
  abstract jobs(flightCode: string): Observable<AnalysisJobDto[]>;
  abstract createJob(flightCode: string, mode: 'ALL' | 'SINGLE' | 'SELECTED', mediaIds: string[], frameIds: string[]): Observable<AnalysisJobDto>;
  abstract detections(jobId: string): Observable<DetectionDto[]>;
  /** Analysis runs that covered this image or any frame of this video, newest first. */
  abstract mediaJobs(mediaId: string): Observable<AnalysisJobDto[]>;
  /** One job with its frozen items (which images/frames it covers). */
  abstract job(jobId: string): Observable<AnalysisJobDto>;
  abstract playbackUrl(mediaId: string): Observable<PlaybackUrlDto>;
  /** New attempt for the failed/blocked items of a run only. */
  abstract retryFailed(jobId: string): Observable<AnalysisJobDto>;
  abstract createSphi(fullName: string, email: string, unit: string): Observable<CreatedAccountDto>;
  /** R7: every organization unit (SA only); creation still validates the code on the server. */
  abstract orgUnits(): Observable<OrgUnit[]>;
  abstract createPhi(fullName: string, email: string): Observable<CreatedAccountDto>;
  abstract promote(uid: string, reason: string): Observable<AccountSummaryDto>;
  /** D49 in-app notifications, account administration (B1A), sharing (S06), analytics (D66) and activity (CR-AUDIT-01). */
  abstract notifications(): Observable<NotificationRow[]>;
  abstract markRead(id: string): Observable<void>;
  abstract accountDirectory(): Observable<AccountRow[]>;
  abstract setAccountStatus(uid: string, status: AccountStatus, reason: string): Observable<AccountRow>;
  /** D22/D16/D24: the PHI's supervising SPHI moves it to another unit (sessions end; old-group access ends). */
  abstract transferPhi(uid: string, unitCode: string, reason: string): Observable<AccountRow>;
  /** Assisted recovery: the officer records how identity was verified (PHONE | IN_PERSON) and the request reference. */
  abstract resetAccount(uid: string, verificationMethod: string, reference: string): Observable<CreatedAccountDto>;
  /** F-plan #8 (M16): officer corrects an UNVERIFIED address after an identity check; it stays unverified. */
  abstract correctAccountEmail(uid: string, email: string, verificationMethod: string, reference: string): Observable<AccountRow>;
  abstract shares(missionCode: string): Observable<ShareRow[]>;
  abstract grantShare(missionCode: string, uid: string, grant: 'EDITOR' | 'VIEWER'): Observable<ShareRow>;
  abstract revokeShare(missionCode: string, uid: string): Observable<void>;
  /** Active PHIs of the mission's unit (owner/SPHI only); the picker never needs the full account directory. */
  abstract shareCandidates(missionCode: string): Observable<ShareCandidate[]>;
  abstract missionActivity(missionCode: string): Observable<ActivityRow[]>;
  /** The flight's review queue: images/frames with current AI findings and the caller's own review state. */
  abstract reviewFrames(flightCode: string): Observable<ReviewFrame[]>;
  /** Saves a new review version for every detection of the frame whose decision changed (or was never saved). */
  /** classes: R4b corrected class per WRONG_CLASS detection id. */
  abstract submitReview(frame: ReviewFrame, decisions: Record<number, Decision>, note: string, classes?: Record<number, number>): Observable<DetectionReviewsDto[]>;
  /** S10 Inspection reports V1 (real endpoints). */
  abstract reports(missionCode: string): Observable<ReportRow[]>;
  abstract reportReadiness(missionCode: string): Observable<ReportReadiness>;
  abstract generateReport(missionCode: string, kind: 'DRAFT' | 'FINAL'): Observable<ReportRow>;
  abstract reportPdf(id: string): Observable<Blob>;
  abstract analytics(missionCode: string): Observable<AnalyticsDto>;
  /** C06: separate analytics PDF (same readers as analytics). */
  abstract analyticsReports(missionCode: string): Observable<AnalyticsReportRow[]>;
  abstract generateAnalyticsReport(missionCode: string): Observable<AnalyticsReportRow>;
  abstract analyticsReportPdf(missionCode: string, versionNo: number): Observable<Blob>;
  abstract accountAudit(): Observable<AuditRow[]>;
  /** S09 human review (real endpoints). */
  abstract jobReviews(jobId: string): Observable<DetectionReviewsDto[]>;
  abstract submitDetectionReview(detectionId: number, verdict: Verdict, comment: string, expectedVersion: number, correctedClassId?: number): Observable<DetectionReviewsDto>;
  abstract disputes(state?: 'Open' | 'Resolved'): Observable<DisputeDto[]>;
  /** C-04 4.1: the flight's analysed images/frames without an AI box (current runs) with every reviewer's decisions. */
  abstract noBoxSources(flightCode: string): Observable<SourceReviewsDto[]>;
  abstract submitSourceReview(attemptId: string, verdict: SourceVerdict, comment: string, expectedVersion: number): Observable<SourceReviewsDto>;
  /** CORRECT only, for an explicit list the reviewer has looked at (no select-all); all or nothing on the server. */
  abstract batchSourceReview(attemptIds: string[]): Observable<BatchSourceReviewDto>;
  /** R4c (D12): missed-risk records on the flight's boxed images/frames (current runs only). */
  abstract missedRisks(flightCode: string): Observable<MissedRiskSourceDto[]>;
  abstract createMissedRisk(attemptId: string, riskClass: string | null, comment: string): Observable<MissedRiskSourceDto>;
  abstract missedRiskVersion(recordKey: string, expectedVersion: number, change: { riskClass: string | null; comment: string } | 'WITHDRAW'): Observable<MissedRiskSourceDto>;
  abstract resolveDispute(id: string, effectiveVerdict: Verdict, reason: string, expectedVersion: string, effectiveCorrectedClassId?: number): Observable<DisputeDto>;
  /** Location search prototype (Abi, 25 Nov): suggestions while typing, optionally ranked around a point. */
  abstract placeSearch(q: string, near?: { lat: number; lon: number } | null): Observable<PlaceDto[]>;
  abstract placeReverse(lat: number, lon: number): Observable<PlaceDto>;
  /** URL of the offline Sri Lanka basemap (one PMTiles file), or null when this adapter has none. */
  abstract basemapUrl(): string | null;
}

interface AccountRowApi { uid: string; name: string; email: string | null; roleKey: string; status: AccountStatus; lastLoginUtc: string | null; unit: string | null }
const toAccountRow = (a: AccountRowApi): AccountRow => ({
  uid: a.uid, name: a.name, email: a.email ?? '—', role: roleFromKey(a.roleKey) ?? 'PHI', status: a.status,
  lastLogin: a.lastLoginUtc, unit: a.unit,
});

export const blocked = () => throwError(() => ({ status: 501, code: 'BLOCKED', message: 'No backend endpoint exists for this feature yet.' }));
/** Idempotency-Key value: a UUID matches the server rule (8-64 of A-Z, a-z, 0-9, '-', '_'). */
export const newKey = () => crypto.randomUUID();
/** E2: an upload result. replayed = the server answered 200: an earlier attempt with the same key already stored it, so no second copy was made. */
export type Uploaded = MediaDto & { replayed?: boolean };

@Injectable()
export class HttpDataApi extends DataApi {
  private http = inject(HttpClient);
  private b = environment.apiBaseUrl;
  private idem = () => ({ 'Idempotency-Key': newKey() });
  /** Uncommitted backend work in progress (BE-6) at the time of inspection; 404 here means "not deployed yet". */
  dashboard(filter: DashboardFilter = {}) {
    const q = new URLSearchParams();
    if (filter.missionCode) q.set('missionCode', filter.missionCode);
    if (filter.missionName) q.set('missionName', filter.missionName);
    return this.http.get<DashboardDto>(`${this.b}/dashboard${q.size ? '?' + q : ''}`);
  }
  missions(search = '', state = '', page = 1, pageSize = 20) {
    const q = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (search) q.set('search', search); if (state) q.set('state', state);
    return this.http.get<PagedResult<MissionDto>>(`${this.b}/missions?${q}`);
  }
  mission(code: string) { return this.http.get<MissionDto>(`${this.b}/missions/${encodeURIComponent(code)}`); }
  createMission(m: MissionInput) { return this.http.post<MissionDto>(`${this.b}/missions`, m, { headers: this.idem() }); }
  updateMission(code: string, m: MissionInput, version: string) { return this.http.patch<MissionDto>(`${this.b}/missions/${encodeURIComponent(code)}`, { ...m, expectedVersion: version }); }
  transitionMission(code: string, targetState: string, reason: string, version: string) { return this.http.post<MissionDto>(`${this.b}/missions/${encodeURIComponent(code)}/transitions`, { targetState, reason, expectedVersion: version }); }
  flights(m: string) { return this.http.get<FlightDto[]>(`${this.b}/missions/${encodeURIComponent(m)}/flights`); }
  updateFlight(code: string, body: { name: string | null; notes: string; site?: LocationInput; siteOverrideReason?: string }, version: string) { return this.http.patch<FlightDto>(`${this.b}/flights/${encodeURIComponent(code)}`, { ...body, expectedVersion: version }); }
  transitionFlight(code: string, targetState: string, reason: string, version: string) { return this.http.post<FlightDto>(`${this.b}/flights/${encodeURIComponent(code)}/transitions`, { targetState, reason, expectedVersion: version }); }
  createFlight(m: string, name: string, notes: string, site?: LocationInput | null, siteOverrideReason?: string) { return this.http.post<FlightDto>(`${this.b}/missions/${encodeURIComponent(m)}/flights`, { ...(siteOverrideReason ? { siteOverrideReason } : {}), name: name || null, notes, site: site ?? null }, { headers: this.idem() }); }
  media(f: string) { return this.http.get<MediaDto[]>(`${this.b}/flights/${encodeURIComponent(f)}/media`); }
  uploadMedia(f: string, file: File, key: string): Observable<Uploaded> {
    const fd = new FormData(); fd.append('file', file, file.name);
    return this.http.post<MediaDto>(`${this.b}/flights/${encodeURIComponent(f)}/media`, fd, { headers: { 'Idempotency-Key': key }, observe: 'response' })
      .pipe(map(r => ({ ...r.body!, replayed: r.status === 200 }))); // 201 = stored now, 200 = replay of an earlier attempt
  }
  frames(id: string) { return this.http.get<FrameDto[]>(`${this.b}/media/${id}/frames`); }
  removeDuplicate(id: string, reason: string, confirmation: string) { return this.http.post(`${this.b}/media/${encodeURIComponent(id)}/remove-duplicate`, { reason, confirmation }); }
  frameBlob(id: string) { return this.http.get(`${this.b}/frames/${id}/content`, { responseType: 'blob' }); }
  mediaBlob(id: string) { return this.http.get(`${this.b}/media/${id}/content`, { responseType: 'blob' }); }
  jobs(f: string) { return this.http.get<AnalysisJobDto[]>(`${this.b}/flights/${encodeURIComponent(f)}/ai-jobs`); }
  createJob(f: string, mode: 'ALL' | 'SINGLE' | 'SELECTED', mediaIds: string[], frameIds: string[]) {
    return this.http.post<AnalysisJobDto>(`${this.b}/flights/${encodeURIComponent(f)}/ai-jobs`, { selectionMode: mode, mediaIds, frameIds }, { headers: this.idem() });
  }
/** D34: raw boxes below a test/demo review threshold stay stored on the server but are not findings, so no screen shows them. */
  detections(id: string) {
    return this.http.get<DetectionDto[]>(`${this.b}/ai-jobs/${id}/detections`)
      .pipe(map(l => l.filter(d => !d.belowReviewThreshold).map(labelled)));
  }
  mediaJobs(id: string) { return this.http.get<AnalysisJobDto[]>(`${this.b}/media/${id}/ai-jobs`); }
  job(id: string) { return this.http.get<AnalysisJobDto>(`${this.b}/ai-jobs/${id}`); }
  playbackUrl(id: string) { return this.http.post<PlaybackUrlDto>(`${this.b}/media/${id}/playback-url`, {}); }
  retryFailed(id: string) { return this.http.post<AnalysisJobDto>(`${this.b}/ai-jobs/${id}/retry-failed`, {}); }
  createSphi(fullName: string, email: string, organizationUnitCode: string) { return this.http.post<CreatedAccountDto>(`${this.b}/accounts/sphi`, { fullName, email, organizationUnitCode }); }
  orgUnits() { return this.http.get<OrgUnit[]>(`${this.b}/org-units`); }
  createPhi(fullName: string, email: string) { return this.http.post<CreatedAccountDto>(`${this.b}/accounts/phi`, { fullName, email: email || null }); }
  promote(uid: string, reason: string) { return this.http.post<AccountSummaryDto>(`${this.b}/accounts/${encodeURIComponent(uid)}/promote-to-sphi`, { reason }); }
  /** The server returns only the caller's own rows, re-checked against current mission access. */
  notifications() {
    return this.http.get<{ id: string; category: NotificationCategory; text: string; link: string; missionCode: string | null; read: boolean }[]>(`${this.b}/notifications`)
      .pipe(map(l => l.map(n => ({ id: n.id, text: n.text, read: n.read, link: n.link, category: n.category, audience: ['SA', 'SPHI', 'PHI'] as Role[], missionCode: n.missionCode ?? undefined }))));
  }
  markRead(id: string) { return this.http.post<void>(`${this.b}/notifications/${encodeURIComponent(id)}/read`, {}); }
  accountDirectory() { return this.http.get<AccountRowApi[]>(`${this.b}/accounts`).pipe(map(l => l.map(toAccountRow))); }
  transferPhi(uid: string, unitCode: string, reason: string) { return this.http.post<AccountRowApi>(`${this.b}/accounts/${encodeURIComponent(uid)}/transfer`, { unitCode, reason: reason.trim() }).pipe(map(toAccountRow)); }
  setAccountStatus(uid: string, status: AccountStatus, reason: string) { return this.http.post<AccountRowApi>(`${this.b}/accounts/${encodeURIComponent(uid)}/status`, { status, reason }).pipe(map(toAccountRow)); }
  resetAccount(uid: string, verificationMethod: string, reference: string) { return this.http.post<CreatedAccountDto>(`${this.b}/accounts/${encodeURIComponent(uid)}/reset`, { verificationMethod, reference: reference.trim() }); }
  correctAccountEmail(uid: string, email: string, verificationMethod: string, reference: string) {
    return this.http.post<AccountRowApi>(`${this.b}/accounts/${encodeURIComponent(uid)}/email`, { email: email.trim(), verificationMethod, reference: reference.trim() }).pipe(map(toAccountRow));
  }
  shares(m: string) { return this.http.get<ShareRow[]>(`${this.b}/missions/${encodeURIComponent(m)}/shares`); }
  grantShare(m: string, uid: string, grant: 'EDITOR' | 'VIEWER') { return this.http.post<ShareRow>(`${this.b}/missions/${encodeURIComponent(m)}/shares`, { uid, grant }); }
  revokeShare(m: string, uid: string) { return this.http.delete<void>(`${this.b}/missions/${encodeURIComponent(m)}/shares/${encodeURIComponent(uid)}`); }
  shareCandidates(m: string) { return this.http.get<ShareCandidate[]>(`${this.b}/missions/${encodeURIComponent(m)}/share-candidates`); }
  missionActivity(m: string) { return this.http.get<ActivityRow[]>(`${this.b}/missions/${encodeURIComponent(m)}/activity`); }
  /**
   * Composed from existing endpoints (no review-queue route exists): media + runs of the flight, then each run's items,
   * detections and reviews, and the frames of its videos. shortcut: 3 requests per run + 1 per video; fine for the few
   * runs a flight has, add a server-side queue endpoint if flights grow large.
   */
  reviewFrames(flight: string): Observable<ReviewFrame[]> {
    return forkJoin([this.media(flight), this.jobs(flight)]).pipe(switchMap(([media, jobs]) => {
      if (!jobs.length) return of<ReviewFrame[]>([]);
      const videos = media.filter(m => m.kind === 'Video' && m.processingState === 'Completed');
      return forkJoin([
        forkJoin(jobs.map(j => this.job(j.id))),
        forkJoin(jobs.map(j => this.detections(j.id))),
        forkJoin(jobs.map(j => this.jobReviews(j.id))),
        videos.length ? forkJoin(videos.map(v => this.frames(v.id))) : of<FrameDto[][]>([]),
      ]).pipe(map(([details, dets, reviews, frames]) => buildReviewQueue(media, details, dets.flat(), reviews.flat(), frames.flat())));
    }));
  }
  submitReview(frame: ReviewFrame, decisions: Record<number, Decision>, note: string, classes: Record<number, number> = {}): Observable<DetectionReviewsDto[]> {
    const changed = reviewChanges(frame, decisions, note, classes);
    if (!changed.length) return of([]);
    // One at a time: each save is its own version; a 409 stops the rest so nothing is saved against a stale view.
    return concat(...changed.map(d => this.submitDetectionReview(d.id, decisions[d.id], note, d.myCurrentVersion ?? 0, classes[d.id]))).pipe(toArray());
  }
  reports(m: string) { return this.http.get<ReportRow[]>(`${this.b}/missions/${encodeURIComponent(m)}/reports`); }
  reportReadiness(m: string) { return this.http.get<ReportReadiness>(`${this.b}/missions/${encodeURIComponent(m)}/reports/readiness`); }
  generateReport(m: string, kind: 'DRAFT' | 'FINAL') { return this.http.post<ReportRow>(`${this.b}/missions/${encodeURIComponent(m)}/reports`, { kind }); }
  reportPdf(id: string) { return this.http.get(`${this.b}/reports/${encodeURIComponent(id)}/pdf`, { responseType: 'blob' }); }
  analyticsReports(m: string) { return this.http.get<AnalyticsReportRow[]>(`${this.b}/missions/${encodeURIComponent(m)}/analytics/reports`); }
  generateAnalyticsReport(m: string) { return this.http.post<AnalyticsReportRow>(`${this.b}/missions/${encodeURIComponent(m)}/analytics/reports`, {}); }
  analyticsReportPdf(m: string, v: number) { return this.http.get(`${this.b}/missions/${encodeURIComponent(m)}/analytics/reports/${v}/pdf`, { responseType: 'blob' }); }
  analytics(m: string) {
    return this.http.get<AnalyticsDto>(`${this.b}/missions/${encodeURIComponent(m)}/analytics`).pipe(map(a => ({ ...a,
      byClass: Object.entries(a.byClass).reduce<Record<string, number>>((o, [k, n]) => ((o[classLabel(k)] = (o[classLabel(k)] ?? 0) + n), o), {}) })));
  }
  accountAudit() {
    return this.http.get<{ occurredAtUtc: string; actorUid: string | null; targetUid: string | null; eventType: string; detail: string | null;
        actorKind?: string | null; initiatedByUid?: string | null; processName?: string | null; maintainerRef?: string | null; approvalRef?: string | null;
        changes?: { field: string; oldValue: string | null; newValue: string | null; valuePolicy: string }[] | null }[]>(`${this.b}/account-audit`)
      // F10 A2: a null actor means no in-app actor was recorded (self-service sign-in/out, offline recovery); never "system".
      // M16: newer rows also say who acted (USER self-service / officer, ANONYMOUS link or sign-in, MAINTAINER console, SYSTEM).
      .pipe(map(l => l.map(e => ({ time: slStamp(e.occurredAtUtc) ?? '', utc: asUtc(e.occurredAtUtc),
        actor: e.actorUid ?? e.initiatedByUid ?? (e.actorKind === 'MAINTAINER' ? `maintainer: ${e.maintainerRef ?? 'not recorded'}` : 'not recorded'),
        target: e.targetUid ?? '—', action: e.eventType, status: 'RECORDED', detail: e.detail ?? '', actorKind: e.actorKind ?? undefined,
        changes: e.changes?.length ? e.changes.map(c => `${c.field}: ${c.oldValue ?? '—'} → ${c.newValue ?? '—'}`) : undefined }))));
  }
  jobReviews(id: string) { return this.http.get<DetectionReviewsDto[]>(`${this.b}/ai-jobs/${id}/reviews`); }
  noBoxSources(flight: string): Observable<SourceReviewsDto[]> {
    // Each job lists only the sources whose CURRENT run it holds, so the union over the flight's jobs has no duplicates.
    return this.jobs(flight).pipe(switchMap(jobs => jobs.length
      ? forkJoin(jobs.map(j => this.http.get<SourceReviewsDto[]>(`${this.b}/ai-jobs/${j.id}/source-reviews`))).pipe(map(l => l.flat()))
      : of<SourceReviewsDto[]>([])));
  }
  submitSourceReview(id: string, verdict: SourceVerdict, comment: string, expectedVersion: number) {
    return this.http.post<SourceReviewsDto>(`${this.b}/analysis-attempts/${id}/source-reviews`, { verdict, comment: comment.trim() || null, expectedVersion });
  }
  batchSourceReview(attemptIds: string[]) { return this.http.post<BatchSourceReviewDto>(`${this.b}/source-reviews/batch`, { verdict: 'CORRECT', attemptIds }); }
  missedRisks(flight: string): Observable<MissedRiskSourceDto[]> {
    return this.jobs(flight).pipe(switchMap(jobs => jobs.length
      ? forkJoin(jobs.map(j => this.http.get<MissedRiskSourceDto[]>(`${this.b}/ai-jobs/${j.id}/missed-risks`))).pipe(map(l => l.flat()))
      : of<MissedRiskSourceDto[]>([])));
  }
  createMissedRisk(attemptId: string, riskClass: string | null, comment: string) {
    return this.http.post<MissedRiskSourceDto>(`${this.b}/analysis-attempts/${attemptId}/missed-risks`, { riskClass, comment: comment.trim(), box: null });
  }
  missedRiskVersion(recordKey: string, expectedVersion: number, change: { riskClass: string | null; comment: string } | 'WITHDRAW') {
    return this.http.post<MissedRiskSourceDto>(`${this.b}/missed-risks/${recordKey}/versions`, change === 'WITHDRAW'
      ? { expectedVersion, withdraw: true } : { expectedVersion, riskClass: change.riskClass, comment: change.comment.trim(), box: null, withdraw: false });
  }
  submitDetectionReview(id: number, verdict: Verdict, comment: string, expectedVersion: number, correctedClassId?: number) {
    return this.http.post<DetectionReviewsDto>(`${this.b}/detections/${id}/reviews`,
      { verdict, comment: comment.trim() || null, expectedVersion, ...(verdict === 'WRONG_CLASS' ? { correctedClassId: correctedClassId ?? null } : {}) });
  }
  disputes(state?: 'Open' | 'Resolved') { return this.http.get<DisputeDto[]>(`${this.b}/review-disputes${state ? '?state=' + state : ''}`).pipe(map(l => l.map(labelled))); }
  resolveDispute(id: string, effectiveVerdict: Verdict, reason: string, expectedVersion: string, effectiveCorrectedClassId?: number) {
    return this.http.post<DisputeDto>(`${this.b}/review-disputes/${id}/resolution`,
      { effectiveVerdict, reason, expectedVersion, ...(effectiveVerdict === 'WRONG_CLASS' ? { effectiveCorrectedClassId: effectiveCorrectedClassId ?? null } : {}) }).pipe(map(labelled));
  }
  placeSearch(q: string, near?: { lat: number; lon: number } | null) {
    const p = new URLSearchParams({ q });
    if (near) { p.set('lat', near.lat.toFixed(5)); p.set('lon', near.lon.toFixed(5)); }
    return this.http.get<PlaceDto[]>(`${this.b}/places/search?${p}`);
  }
  placeReverse(lat: number, lon: number) { return this.http.get<PlaceDto>(`${this.b}/places/reverse?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`); }
  basemapUrl() { return `${this.b}/map/basemap.pmtiles`; }
}
