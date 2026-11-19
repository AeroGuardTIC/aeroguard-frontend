// DTOs mirror AeroGuardTIC/aeroguard-backend @ 92217b5 (source-verified, not runtime-verified). See docs/backend-contract-evidence.md.
export type Role = 'SA' | 'SPHI' | 'PHI';
export const ROLE_LABEL: Record<Role, string> = { SA: 'Super Admin', SPHI: 'SPHI – Supervising Public Health Inspector', PHI: 'Public Health Inspector' };
/** Backend RoleKeys: SUPER_ADMIN, SPH, PHI. */
export function roleFromKey(key: string): Role | null { return key === 'SUPER_ADMIN' ? 'SA' : key === 'SPH' ? 'SPHI' : key === 'PHI' ? 'PHI' : null; }

/** mustChangePassword: signed in with a temporary password; only the password-change dialog is available. */
export interface User { uid: string; displayName: string; role: Role; mustChangePassword?: boolean; email?: string | null }
export interface Session { accessToken: string; user: User }
export interface UserProfileDto { publicUid: string; roleKey: string; displayName: string; accountStatus: string; mustChangePassword?: boolean; email?: string | null }
export interface AuthResponseDto { accessToken: string; accessTokenExpiresAtUtc: string; tokenType: string; user: UserProfileDto }

export interface MissionDto { code: string; name: string; locationName: string; missionDate: string; notes: string | null; state: string; organizationUnitCode: string; createdByPublicUid: string; isOwner: boolean; flightCount: number; version: string }
export interface MissionInput { name: string; locationName: string; missionDate: string; notes?: string }
export interface PagedResult<T> { items: T[]; page: number; pageSize: number; totalCount: number }
export interface FlightDto { code: string; missionCode: string; flightNo: number; state: string; notes: string | null; capturedAtUtc: string | null; version: string; /** set only by the development mock adapter for session-local records */ synthetic?: boolean }
export interface MediaDto { id: string; flightCode: string; missionCode: string; kind: string; contentType: string; originalFileName: string; sizeBytes: number; evidenceSource: string; capturedAtUtc: string | null; processingState: string; frameIntervalMs: number | null; processingError: string | null; frameCount: number; duplicateOfMediaId: string | null }
export interface FrameDto { id: string; mediaId: string; frameIndex: number; timestampMs: number; sizeBytes: number }
/** Short-lived same-origin URL a &lt;video&gt; element can load without the Bearer header. */
export interface PlaybackUrlDto { url: string; expiresAtUtc: string }
export interface AnalysisJobDto { id: string; flightCode: string; missionCode: string; selectionMode: string; state: string; itemCount: number; currentAttemptStates: Record<string, number>; requestedByPublicUid: string; createdAtUtc: string }
export interface DetectionDto { id: number; jobId: string; sourceMediaId: string | null; sourceFrameId: string | null; className: string; confidence: number; xMin: number; yMin: number; xMax: number; yMax: number; imageWidth: number; imageHeight: number; coordinateFrame: string; provenance: string; engineName: string | null; modelName: string | null; modelVersion: string | null }
export interface DashboardDto { scope: string; unitCode: string; missionsByState: Record<string, number>; flightsByState: Record<string, number>; images: number; videos: number; extractedFrames: number; realDetections: number; mockDetections: number; notAvailable: string[] }
export interface CreatedAccountDto { publicUid: string; roleKey: string; temporaryPassword: string }
export interface AccountSummaryDto { publicUid: string; fullName: string; roleKey: string; accountStatus: string; organizationUnitCode: string | null }

/** Features with NO verified backend endpoint (mock-only in dev, BLOCKED in real mode). */

// ---- Frontend-only (no verified backend endpoint): served by mock adapters in dev, BLOCKED in real mode ----
export type AccountStatus = 'ACTIVE' | 'PENDING' | 'DISABLED';
export interface AccountRow { uid: string; name: string; email: string; role: Role; status: AccountStatus; lastLogin: string | null; unit: string | null }
export interface ShareRow { uid: string; name: string; grant: 'OWNER' | 'EDITOR' | 'VIEWER'; status: 'ACTIVE' }
export type Decision = 'CONFIRM' | 'NOT_BREEDING' | 'UNCERTAIN' | 'ESCALATE';
export interface ReviewDetection { id: number; className: string; confidence: number; xMin: number; yMin: number; xMax: number; yMax: number; imageWidth: number; imageHeight: number; provenance: string; modelName: string; modelVersion: string }
export type GpsState = "ABSENT" | "UNVERIFIED" | "CAMERA_ONLY";
export interface ReviewFrame { id: string; name: string; timestampMs: number; gps: GpsState; detections: ReviewDetection[] }
export interface ReportRow { id: string; type: 'DRAFT' | 'FINAL'; status: 'SUCCEEDED' | 'HISTORICAL' | 'FAILED'; created: string; version: number }
export interface AuditRow { time: string; actor: string; target: string; action: string; status: string }
export type NotificationCategory = 'ACCOUNT' | 'SECURITY' | 'SUPERVISION' | 'MISSION' | 'FLIGHT' | 'AI' | 'REVIEW' | 'REPORT';
/** A notification as delivered to the signed-in user (the server decides audience; the frontend re-checks defensively). */
export interface NotificationRow { id: string; text: string; read: boolean; link: string; category: NotificationCategory; audience: Role[]; recipients?: string[]; missionCode?: string }
export interface AnalyticsDto { byClass: Record<string, number>; byFlight: Record<string, number>; reviewed: number; pending: number }

export type DisputeOutcome = "CONFIRM_RISK" | "NO_SUPPORTED_CANDIDATE" | "KEEP_PENDING";
export interface DisputeRow { id: string; claim: string; confidence: number; status: "OPEN" | "RESOLVED"; frameId: string; detectionId: number; reviews: { phi: string; version: string; note: string }[]; history: { time: string; actor: string; event: string }[] }
