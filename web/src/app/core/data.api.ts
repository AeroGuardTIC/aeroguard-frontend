import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, concat, forkJoin, map, of, switchMap, throwError, toArray } from 'rxjs';
import { environment } from '../../environments/environment';
import { buildReviewQueue } from './review-queue';
import { AccountSummaryDto, AnalysisJobDto, CreatedAccountDto, DashboardDto, DashboardFilter, DetectionDto, FlightDto, FrameDto, MediaDto, MissionDto, MissionInput, PagedResult, PlaybackUrlDto, AccountRow, AccountStatus, ShareRow, Decision, ReviewFrame, ReportRow, ReportReadiness, AuditRow, NotificationRow, AnalyticsDto, DetectionReviewsDto, DisputeDto, Verdict } from './models';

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
  abstract createFlight(missionCode: string, notes: string): Observable<FlightDto>;
  /** Manual flight steps only (Reviewed → Completed, Completed → Reviewed with a reason); the other states are system-derived. */
  abstract transitionFlight(code: string, target: string, reason: string, version: string): Observable<FlightDto>;
  abstract media(flightCode: string): Observable<MediaDto[]>;
  abstract uploadMedia(flightCode: string, file: File): Observable<MediaDto>;
  abstract frames(mediaId: string): Observable<FrameDto[]>;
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
  abstract createPhi(fullName: string, email: string): Observable<CreatedAccountDto>;
  abstract promote(uid: string, reason: string): Observable<AccountSummaryDto>;
  /** No backend endpoint exists yet for the following; real mode reports BLOCKED. */
  abstract notifications(): Observable<NotificationRow[]>;
  abstract markRead(id: string): Observable<void>;
  abstract accountDirectory(): Observable<AccountRow[]>;
  abstract setAccountStatus(uid: string, status: AccountStatus, reason: string): Observable<AccountRow>;
  abstract resetAccount(uid: string): Observable<CreatedAccountDto>;
  abstract shares(missionCode: string): Observable<ShareRow[]>;
  abstract grantShare(missionCode: string, uid: string, grant: 'EDITOR' | 'VIEWER'): Observable<ShareRow>;
  abstract revokeShare(missionCode: string, uid: string): Observable<void>;
  /** The flight's review queue: images/frames with current AI findings and the caller's own review state. */
  abstract reviewFrames(flightCode: string): Observable<ReviewFrame[]>;
  /** Saves a new review version for every detection of the frame whose decision changed (or was never saved). */
  abstract submitReview(frame: ReviewFrame, decisions: Record<number, Decision>, note: string): Observable<DetectionReviewsDto[]>;
  /** S10 Inspection reports V1 (real endpoints). */
  abstract reports(missionCode: string): Observable<ReportRow[]>;
  abstract reportReadiness(missionCode: string): Observable<ReportReadiness>;
  abstract generateReport(missionCode: string, kind: 'DRAFT' | 'FINAL'): Observable<ReportRow>;
  abstract reportPdf(id: string): Observable<Blob>;
  abstract analytics(): Observable<AnalyticsDto>;
  abstract accountAudit(): Observable<AuditRow[]>;
  /** S09 human review (real endpoints). */
  abstract jobReviews(jobId: string): Observable<DetectionReviewsDto[]>;
  abstract submitDetectionReview(detectionId: number, verdict: Verdict, comment: string, expectedVersion: number): Observable<DetectionReviewsDto>;
  abstract disputes(state?: 'Open' | 'Resolved'): Observable<DisputeDto[]>;
  abstract resolveDispute(id: string, effectiveVerdict: Verdict, reason: string, expectedVersion: string): Observable<DisputeDto>;
}

export const blocked = () => throwError(() => ({ status: 501, code: 'BLOCKED', message: 'No backend endpoint exists for this feature yet.' }));
const newKey = () => crypto.randomUUID();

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
  transitionFlight(code: string, targetState: string, reason: string, version: string) { return this.http.post<FlightDto>(`${this.b}/flights/${encodeURIComponent(code)}/transitions`, { targetState, reason, expectedVersion: version }); }
  createFlight(m: string, notes: string) { return this.http.post<FlightDto>(`${this.b}/missions/${encodeURIComponent(m)}/flights`, { notes }, { headers: this.idem() }); }
  media(f: string) { return this.http.get<MediaDto[]>(`${this.b}/flights/${encodeURIComponent(f)}/media`); }
  uploadMedia(f: string, file: File) { const fd = new FormData(); fd.append('file', file, file.name); return this.http.post<MediaDto>(`${this.b}/flights/${encodeURIComponent(f)}/media`, fd, { headers: this.idem() }); }
  frames(id: string) { return this.http.get<FrameDto[]>(`${this.b}/media/${id}/frames`); }
  frameBlob(id: string) { return this.http.get(`${this.b}/frames/${id}/content`, { responseType: 'blob' }); }
  mediaBlob(id: string) { return this.http.get(`${this.b}/media/${id}/content`, { responseType: 'blob' }); }
  jobs(f: string) { return this.http.get<AnalysisJobDto[]>(`${this.b}/flights/${encodeURIComponent(f)}/ai-jobs`); }
  createJob(f: string, mode: 'ALL' | 'SINGLE' | 'SELECTED', mediaIds: string[], frameIds: string[]) {
    return this.http.post<AnalysisJobDto>(`${this.b}/flights/${encodeURIComponent(f)}/ai-jobs`, { selectionMode: mode, mediaIds, frameIds }, { headers: this.idem() });
  }
  detections(id: string) { return this.http.get<DetectionDto[]>(`${this.b}/ai-jobs/${id}/detections`); }
  mediaJobs(id: string) { return this.http.get<AnalysisJobDto[]>(`${this.b}/media/${id}/ai-jobs`); }
  job(id: string) { return this.http.get<AnalysisJobDto>(`${this.b}/ai-jobs/${id}`); }
  playbackUrl(id: string) { return this.http.post<PlaybackUrlDto>(`${this.b}/media/${id}/playback-url`, {}); }
  retryFailed(id: string) { return this.http.post<AnalysisJobDto>(`${this.b}/ai-jobs/${id}/retry-failed`, {}); }
  createSphi(fullName: string, email: string, organizationUnitCode: string) { return this.http.post<CreatedAccountDto>(`${this.b}/accounts/sphi`, { fullName, email, organizationUnitCode }); }
  createPhi(fullName: string, email: string) { return this.http.post<CreatedAccountDto>(`${this.b}/accounts/phi`, { fullName, email: email || null }); }
  promote(uid: string, reason: string) { return this.http.post<AccountSummaryDto>(`${this.b}/accounts/${encodeURIComponent(uid)}/promote-to-sphi`, { reason }); }
  notifications() { return blocked(); }
  markRead() { return blocked(); }
  accountDirectory() { return blocked(); }
  setAccountStatus() { return blocked(); }
  resetAccount() { return blocked(); }
  shares() { return blocked(); }
  grantShare() { return blocked(); }
  revokeShare() { return blocked(); }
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
  submitReview(frame: ReviewFrame, decisions: Record<number, Decision>, note: string): Observable<DetectionReviewsDto[]> {
    const changed = frame.detections.filter(d => decisions[d.id] && (decisions[d.id] !== d.myVerdict || !d.myCurrentVersion || note.trim()));
    if (!changed.length) return of([]);
    // One at a time: each save is its own version; a 409 stops the rest so nothing is saved against a stale view.
    return concat(...changed.map(d => this.submitDetectionReview(d.id, decisions[d.id], note, d.myCurrentVersion ?? 0))).pipe(toArray());
  }
  reports(m: string) { return this.http.get<ReportRow[]>(`${this.b}/missions/${encodeURIComponent(m)}/reports`); }
  reportReadiness(m: string) { return this.http.get<ReportReadiness>(`${this.b}/missions/${encodeURIComponent(m)}/reports/readiness`); }
  generateReport(m: string, kind: 'DRAFT' | 'FINAL') { return this.http.post<ReportRow>(`${this.b}/missions/${encodeURIComponent(m)}/reports`, { kind }); }
  reportPdf(id: string) { return this.http.get(`${this.b}/reports/${encodeURIComponent(id)}/pdf`, { responseType: 'blob' }); }
  analytics() { return blocked(); }
  accountAudit() { return blocked(); }
  jobReviews(id: string) { return this.http.get<DetectionReviewsDto[]>(`${this.b}/ai-jobs/${id}/reviews`); }
  submitDetectionReview(id: number, verdict: Verdict, comment: string, expectedVersion: number) {
    return this.http.post<DetectionReviewsDto>(`${this.b}/detections/${id}/reviews`, { verdict, comment: comment.trim() || null, expectedVersion });
  }
  disputes(state?: 'Open' | 'Resolved') { return this.http.get<DisputeDto[]>(`${this.b}/review-disputes${state ? '?state=' + state : ''}`); }
  resolveDispute(id: string, effectiveVerdict: Verdict, reason: string, expectedVersion: string) {
    return this.http.post<DisputeDto>(`${this.b}/review-disputes/${id}/resolution`, { effectiveVerdict, reason, expectedVersion });
  }
}
