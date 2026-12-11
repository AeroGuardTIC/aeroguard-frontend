// DTOs mirror AeroGuardTIC/aeroguard-backend @ 92217b5 (source-verified, not runtime-verified). See docs/backend-contract-evidence.md.
export type Role = 'SA' | 'SPHI' | 'PHI';
export const ROLE_LABEL: Record<Role, string> = { SA: 'Super Admin', SPHI: 'SPHI – Supervising Public Health Inspector', PHI: 'Public Health Inspector' };
/** Backend RoleKeys: SUPER_ADMIN, SPH, PHI. */
export function roleFromKey(key: string): Role | null { return key === 'SUPER_ADMIN' ? 'SA' : key === 'SPH' ? 'SPHI' : key === 'PHI' ? 'PHI' : null; }

/** mustChangePassword: signed in with a temporary password; only the password-change dialog is available. */
export interface User { uid: string; displayName: string; role: Role; mustChangePassword?: boolean; email?: string | null; emailVerified?: boolean; pendingEmail?: string | null; /** As sent in the login/refresh profile (ACTIVE, DISABLED); display only. */ accountStatus?: string }
export interface Session { accessToken: string; user: User }
export interface UserProfileDto { publicUid: string; roleKey: string; displayName: string; accountStatus: string; mustChangePassword?: boolean; email?: string | null; emailVerified?: boolean; /** F4 (M16): requested new address awaiting its link. */ pendingEmail?: string | null }
export interface AuthResponseDto { accessToken: string; accessTokenExpiresAtUtc: string; tokenType: string; user: UserProfileDto }

export interface MissionDto { /** Migration #9 / D1: the chosen or pinned place; null = "Location unavailable" (never drone GPS). */ location?: LocationDto | null; /** R11 / migration #13: inspection radius in metres; null = not set. */ inspectionRadiusM?: number | null; code: string; name: string; locationName: string; missionDate: string; notes: string | null; state: string; organizationUnitCode: string; createdByPublicUid: string; isOwner: boolean; flightCount: number; version: string; /** S06 relation of the caller */ access: MissionAccess }
export type MissionAccess = 'OWNER' | 'SUPERVISOR' | 'EDITOR' | 'VIEWER';
/** Editor writes evidence (S06); Viewer reads only. */
export const canEditMission = (m: { access: MissionAccess } | null | undefined) => !!m && m.access !== 'VIEWER';
/** Share, change states, generate Inspection reports: Owner or supervising SPHI only. */
export const canManageMission = (m: { access: MissionAccess } | null | undefined) => !!m && (m.access === 'OWNER' || m.access === 'SUPERVISOR');
/**
 * D33 (Abi, 26 Nov): the AI class "Breeding Place" is displayed as "Potential Breeding Place", because AI findings are potential
 * risks only. Display only: the stored class name and class ID stay exactly as the model returned them.
 */
export const classLabel = (name: string) => (name.trim().toLowerCase() === 'breeding place' ? 'Potential Breeding Place' : name);

export interface MissionInput { name: string; locationName: string; missionDate: string; notes?: string; /** Omitted = unchanged on update; no coordinates = cleared. */ location?: LocationInput | null; /** R11: omitted = unchanged on update. */ inspectionRadiusM?: number }
/** R11 / DEC-A2: inspection radius 50-5000 m in 50 m steps. Empty = not set. Returns the reason the value is refused, or null. */
export const radiusError = (v: string | number | null | undefined): string | null => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 50 && n <= 5000 && n % 50 === 0 ? null : 'Use 50 to 5000 metres, in steps of 50.';
};
/** The radius to send: a number when set, otherwise omitted (unchanged). */
export const radiusField = (v: string | number | null | undefined): { inspectionRadiusM?: number } => v === '' || v === null || v === undefined ? {} : { inspectionRadiusM: Number(v) };

/** A stored location (migration #9 / D1). WGS84, the place a person chose or pinned, never drone GPS. */
export interface LocationDto { placeName: string | null; address: string | null; lat: number; lon: number; source: PlaceSource; osmRef: string | null; dataVersion: string | null }

export interface LocationInput { placeName?: string | null; address?: string | null; lat?: number | null; lon?: number | null; source?: PlaceSource | null; osmRef?: string | null }

/** A place from the self-hosted OpenStreetMap geocoder (prototype). lat/lon are the map's point for the place, never drone GPS. */
export interface PlaceDto { name: string; label: string; lat: number; lon: number; kind: string; osmRef: string }

/** Where a chosen point came from: a search result, or a pin the user placed or moved on the map. */
export type PlaceSource = 'GEOCODER' | 'MAP_PIN';
export interface PagedResult<T> { items: T[]; page: number; pageSize: number; totalCount: number }
export interface FlightDto { /** Migration #9 / D1 flight site; null = none recorded. */ site?: LocationDto | null;
  /** Set only while the site lies beyond the configurable warning radius around the mission location, with the recorded reason. */
  siteOutsideKm?: number | null; siteOverrideReason?: string | null; code: string; missionCode: string; flightNo: number; /** Optional display name; not unique (the code is the identity). */ name?: string | null; state: string; notes: string | null; capturedAtUtc: string | null; version: string; /** set only by the development mock adapter for session-local records */ synthetic?: boolean }
export interface MediaDto { id: string; flightCode: string; missionCode: string; kind: string; contentType: string; originalFileName: string; sizeBytes: number; evidenceSource: string; capturedAtUtc: string | null; processingState: string; frameIntervalMs: number | null; processingError: string | null; frameCount: number; duplicateOfMediaId: string | null }
export interface FrameDto { id: string; mediaId: string; frameIndex: number; timestampMs: number; sizeBytes: number }
/** Short-lived same-origin URL a &lt;video&gt; element can load without the Bearer header. */
export interface PlaybackUrlDto { url: string; expiresAtUtc: string }
export interface AnalysisJobDto { id: string; flightCode: string; missionCode: string; selectionMode: string; state: string; itemCount: number; currentAttemptStates: Record<string, number>; requestedByPublicUid: string; createdAtUtc: string; items?: AnalysisItemDto[] | null;
  /** Distinct engine provenances of the job's finished attempts ("MOCK" / "REAL"); empty until one has run. */
  provenances?: string[] }
/** One frozen source of a job (GET /ai-jobs/{id} only; lists omit items). */
export interface AnalysisItemDto { id: string; ordinal: number; mediaId: string | null; frameId: string | null }
export interface DetectionDto { /** D34: below the test/demo review threshold (kept on the server, not a finding). */ belowReviewThreshold?: boolean; id: number; jobId: string; sourceMediaId: string | null; sourceFrameId: string | null; className: string; confidence: number; xMin: number; yMin: number; xMax: number; yMax: number; imageWidth: number; imageHeight: number; coordinateFrame: string; provenance: string; engineName: string | null; modelName: string | null; modelVersion: string | null }
export interface DashboardDto {
  scope: string; unitCode: string; missionsByState: Record<string, number>; flightsByState: Record<string, number>; images: number; videos: number; extractedFrames: number;
  /** Current findings only: per image/frame the newest run that analysed it. */
  realDetections: number; mockDetections: number; notAvailable: string[];
  /** Missions the counts cover, and every mission the picker can offer (whole scope). */
  selectedMissions: DashboardMissionDto[]; availableMissions: DashboardMissionDto[];
  reviewOutcomes: ReviewOutcomesDto; recentActivity: ActivityDto[];
  /** R8 (DEC-B6, G6). Optional: a backend without R8 omits them, and the dashboard then says "not available". */
  currentAiFindings?: number; reviewThreshold?: number | null; missedByAi?: number;
  /** REAL current findings at or above the threshold, by the model's class label. Never MOCK. */
  aiPotentialFindingsByClass?: Record<string, number>;
}
export interface DashboardMissionDto { code: string; name: string; state: string }
export interface ReviewOutcomesDto { findings: number; notReviewed: number; correct: number; falsePositive: number; wrongClass: number; unsure: number; disputed: number }
export interface ActivityDto { action: string; missionCode: string; missionName: string; flightCode: string | null; actorPublicUid: string; occurredAtUtc: string }
/** Dashboard scope: nothing = all missions; one mission by code; or every mission sharing a name. */
export interface DashboardFilter { missionCode?: string; missionName?: string }
export interface CreatedAccountDto { publicUid: string; roleKey: string; temporaryPassword: string }
export interface AccountSummaryDto { publicUid: string; fullName: string; roleKey: string; accountStatus: string; organizationUnitCode: string | null }

/** Features with NO verified backend endpoint (mock-only in dev, BLOCKED in real mode). */

// ---- Frontend-only (no verified backend endpoint): served by mock adapters in dev, BLOCKED in real mode ----
export type AccountStatus = 'ACTIVE' | 'PENDING' | 'DISABLED';
/** lastLogin: the server's UTC instant, unchanged (demo rows may hold a date only); screens format it with ag-time (R1). */
export interface AccountRow { uid: string; name: string; email: string; role: Role; status: AccountStatus; lastLogin: string | null; unit: string | null }
export interface ShareRow { uid: string; name: string; grant: 'OWNER' | 'EDITOR' | 'VIEWER'; status: 'ACTIVE' }
/** S09 detection verdict (Thikal, 2026-11-19): a human judgement of the AI box, never a confirmed breeding site. */
export type Verdict = 'CORRECT' | 'FALSE_POSITIVE' | 'WRONG_CLASS' | 'UNSURE';
export type Decision = Verdict;
export interface ReviewDetection {
  id: number; className: string; confidence: number; xMin: number; yMin: number; xMax: number; yMax: number; imageWidth: number; imageHeight: number; provenance: string; modelName: string; modelVersion: string;
  /** The caller's own review state from the server (absent in old mock data = not reviewed). */
  myCurrentVersion?: number; myVerdict?: Verdict | null; dispute?: 'Open' | 'Resolved' | null;
  /** R3: no effective verdict across all reviewers yet (server ReviewCoverage.Effective), so a human review is still required. */
  required?: boolean;
  /** R4: every reviewer's versions of this detection (existing GET ai-jobs/{id}/reviews), shown as history. */
  history?: ReviewVersionDto[];
}
export type GpsState = "ABSENT" | "UNVERIFIED" | "CAMERA_ONLY";
/** One review target: a video frame (id = frame id) or a still image (id = media id). */
export interface ReviewFrame { id: string; name: string; timestampMs: number; gps: GpsState; detections: ReviewDetection[]; kind?: 'frame' | 'image'; sortKey?: string;
  /** R4 (D19a): the video a frame belongs to, for presentation-only grouping. */
  videoId?: string }
/** One immutable Inspection report version (S10 V1). The PDF itself is fetched with the Bearer token. */
export interface ReportRow { id: string; code: string; missionCode: string; versionNo: number; kind: 'DRAFT' | 'FINAL'; createdAtUtc: string; createdByPublicUid: string; sizeBytes: number; sha256: string; containsMock: boolean }
export interface ReadinessItem { code: string; text: string }
export interface ReadinessCounts {
  flights: number; flightsWithoutEvidence: number; sources: number; sourcesAnalysed: number; sourcesFailed: number; sourcesInProgress: number; sourcesNotAnalysed: number; sourcesWithoutBoxes: number;
  videosExtracting: number; videosExtractionFailed: number; detections: number; detectionsResolved: number; detectionsNotReviewed: number; detectionsUnsure: number; openDisputes: number;
  mockDetections: number; realDetections: number; mockSources: number;
  /** C-04 4.1: no-box images/frames without a decision, unresolved (UNSURE or disagreement), and with a reported missed risk. */
  noBoxNotReviewed?: number; noBoxUnresolved?: number; noBoxMissedRisk?: number;
}
/** Server-computed readiness: Angular never decides FINAL eligibility itself. */
export interface ReportReadiness { missionCode: string; missionState: string; canGenerate: boolean; canGenerateDraft: boolean; canGenerateFinal: boolean; blockers: ReadinessItem[]; disclosures: ReadinessItem[]; counts: ReadinessCounts;
  /** C-04 4.4: the caller is an SPHI of the unit who does not own the mission, so its FINAL is the supervisory sign-off. */
  canSignOffFinal: boolean }
/** F10 A1/A4, R1: time = Sri Lanka time (was the reader's local time), utc = the exact UTC instant (kept for evidence); detail shown in full. */
export interface AuditRow { time: string; utc?: string; actor: string; target: string; action: string; status: string; detail?: string; /** F10 (M16): USER, SYSTEM, MAINTAINER, ANONYMOUS (absent on older rows). */ actorKind?: string; /** F10: changed fields as stored (e-mail addresses masked; never a secret). */ changes?: string[] }
/** Server timestamps are UTC; some arrive without a zone suffix, so one is added before converting. */
export const asUtc = (s: string) => (/([zZ]|[+-]\d\d:\d\d)$/.test(s) ? s : s + 'Z');
export type NotificationCategory = 'ACCOUNT' | 'SECURITY' | 'SUPERVISION' | 'MISSION' | 'FLIGHT' | 'AI' | 'REVIEW' | 'REPORT';
/** A notification as delivered to the signed-in user (the server decides audience; the frontend re-checks defensively). */
export interface NotificationRow { id: string; text: string; read: boolean; link: string; category: NotificationCategory; audience: Role[]; recipients?: string[]; missionCode?: string }
/** D66 one-mission analytics from the current run per image/frame (server). */
export interface AnalyticsDto { missionCode: string; findings: number; reviewed: number; pending: number; disputed: number; mockFindings: number; realFindings: number; sourcesAnalysed: number; sourcesFailed: number; byClass: Record<string, number>; byFlight: Record<string, number> }
/** C06: one stored analytics PDF version (hashes are lower-case hex). */
export interface AnalyticsReportRow { code: string; versionNo: number; createdAtUtc: string; createdByUid: string; templateId: string; snapshotSha256: string; pdfSha256: string; sizeBytes: number; containsMock: boolean }
/** CR-AUDIT-01 redacted mission activity row. */
export interface ActivityRow { occurredAtUtc: string; action: string; actorUid: string; flightCode: string | null; summary: string | null }
export interface ShareCandidate { uid: string; name: string }
/** R7: an organization unit offered to the Super Admin's Create SPHI form (GET /api/v1/org-units, SA only). */
export interface OrgUnit { code: string; name: string }

// ---- S09 human review (backend ReviewController) ----
export interface ReviewVersionDto { reviewerPublicUid: string; versionNo: number; verdict: Verdict; comment: string | null; createdAtUtc: string; isCurrent: boolean; isMine: boolean;
  /** R4b: structured corrected class (WRONG_CLASS only; older reviews have none). */
  correctedClassId?: number | null; correctedClassName?: string | null }
/** C-04 4.1: decision on an analysed image/frame without an AI box. */
export type SourceVerdict = 'CORRECT' | 'INCORRECT' | 'UNSURE';
export type SourceReviewVersionDto = Omit<ReviewVersionDto, 'verdict'> & { verdict: SourceVerdict };
/** One no-box image/frame (its current AI run); myCurrentVersion is the expectedVersion for the caller's next save. */
export interface SourceReviewsDto { attemptId: string; mediaId: string; frameId: string | null; mediaName: string; timestampMs: number | null; provenance: string | null;
  myCurrentVersion: number; versions: SourceReviewVersionDto[]; effective: SourceVerdict | null }
/** R4c (D12): a human-marked missed risk on an image/frame that HAS AI boxes. Optional, disclosure only, append-only versions. */
export interface MissedRiskBox { xMin: number; yMin: number; xMax: number; yMax: number }
export interface MissedRiskVersionDto { versionNo: number; riskClass: string | null; comment: string; box: MissedRiskBox | null; isWithdrawn: boolean; createdAtUtc: string }
export interface MissedRiskRecordDto { recordKey: string; reviewerPublicUid: string; isMine: boolean; current: MissedRiskVersionDto; versions: MissedRiskVersionDto[] }
export interface MissedRiskSourceDto { attemptId: string; mediaId: string; frameId: string | null; mediaName: string; timestampMs: number | null;
  imageWidth: number | null; imageHeight: number | null; records: MissedRiskRecordDto[];
  /** Active records on superseded runs of this image/frame: not carried over by a re-run, offered for re-confirmation (I-7.6). */
  earlierRuns?: MissedRiskRecordDto[] }
export interface BatchSourceReviewDto { batchId: string; count: number; sources: SourceReviewsDto[] }
export interface DisputeSummaryDto { id: string; state: 'Open' | 'Resolved'; effectiveVerdict: Verdict | null; openedAtUtc: string; updatedAtUtc: string; version: string; effectiveCorrectedClassName?: string | null }
/** All review evidence for one detection; myCurrentVersion is the expectedVersion for the caller's next save. */
export interface DetectionReviewsDto { detectionId: number; myCurrentVersion: number; versions: ReviewVersionDto[]; dispute: DisputeSummaryDto | null }
export interface DisputeEventDto { action: 'Opened' | 'Resolved' | 'Reopened'; effectiveVerdict: Verdict | null; reason: string | null; actorPublicUid: string; occurredAtUtc: string; effectiveCorrectedClassName?: string | null }
export interface DisputeDto {
  id: string; state: 'Open' | 'Resolved'; effectiveVerdict: Verdict | null; version: string; openedAtUtc: string; updatedAtUtc: string;
  effectiveCorrectedClassName?: string | null;
  detectionId: number; jobId: string; missionCode: string; flightCode: string; className: string; confidence: number; provenance: string;
  /** videoMediaId: the video a frame belongs to, so the dispute can open that video's analysis page. */
  sourceMediaId: string | null; sourceFrameId: string | null; videoMediaId: string | null; timestampMs: number | null;
  xMin: number; yMin: number; xMax: number; yMax: number; imageWidth: number; imageHeight: number;
  currentVerdicts: ReviewVersionDto[]; history: DisputeEventDto[]; callerReviewed: boolean;
}
