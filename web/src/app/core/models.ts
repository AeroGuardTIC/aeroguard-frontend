// DTOs mirror AeroGuardTIC/aeroguard-backend @ 92217b5 (source-verified, not runtime-verified). See docs/backend-contract-evidence.md.
export type Role = 'SA' | 'SPHI' | 'PHI';
export const ROLE_LABEL: Record<Role, string> = { SA: 'Super Admin', SPHI: 'SPHI – Supervising Public Health Inspector', PHI: 'Public Health Inspector' };
/** Backend RoleKeys: SUPER_ADMIN, SPH, PHI. */
export function roleFromKey(key: string): Role | null { return key === 'SUPER_ADMIN' ? 'SA' : key === 'SPH' ? 'SPHI' : key === 'PHI' ? 'PHI' : null; }

export interface User { uid: string; displayName: string; role: Role }
export interface Session { accessToken: string; user: User }
export interface UserProfileDto { publicUid: string; roleKey: string; displayName: string; accountStatus: string }
export interface AuthResponseDto { accessToken: string; accessTokenExpiresAtUtc: string; tokenType: string; user: UserProfileDto }

export interface MissionDto { code: string; name: string; locationName: string; missionDate: string; notes: string | null; state: string; organizationUnitCode: string; createdByPublicUid: string; isOwner: boolean; flightCount: number; version: string }
export interface MissionInput { name: string; locationName: string; missionDate: string; notes?: string }
export interface PagedResult<T> { items: T[]; page: number; pageSize: number; totalCount: number }
export interface FlightDto { code: string; missionCode: string; flightNo: number; state: string; notes: string | null; capturedAtUtc: string | null; version: string }
export interface MediaDto { id: string; flightCode: string; missionCode: string; kind: string; contentType: string; originalFileName: string; sizeBytes: number; evidenceSource: string; capturedAtUtc: string | null; processingState: string; frameIntervalMs: number | null; processingError: string | null; frameCount: number; duplicateOfMediaId: string | null }
export interface FrameDto { id: string; mediaId: string; frameIndex: number; timestampMs: number; sizeBytes: number }
export interface AnalysisJobDto { id: string; flightCode: string; missionCode: string; selectionMode: string; state: string; itemCount: number; currentAttemptStates: Record<string, number>; requestedByPublicUid: string; createdAtUtc: string }
export interface DetectionDto { id: number; jobId: string; sourceMediaId: string | null; sourceFrameId: string | null; className: string; confidence: number; xMin: number; yMin: number; xMax: number; yMax: number; imageWidth: number; imageHeight: number; coordinateFrame: string; provenance: string; engineName: string | null; modelName: string | null; modelVersion: string | null }
export interface DashboardDto { scope: string; unitCode: string; missionsByState: Record<string, number>; flightsByState: Record<string, number>; images: number; videos: number; extractedFrames: number; realDetections: number; mockDetections: number; notAvailable: string[] }
export interface CreatedAccountDto { publicUid: string; roleKey: string; temporaryPassword: string }
export interface AccountSummaryDto { publicUid: string; fullName: string; roleKey: string; accountStatus: string; organizationUnitCode: string | null }

/** Features with NO verified backend endpoint (mock-only in dev, BLOCKED in real mode). */
export interface MockReviewDetection { id: string; label: string; confidence: number; box: [number, number, number, number] }
export interface MockNotification { id: string; text: string; read: boolean }
export type Verdict = 'CORRECT' | 'FALSE_POSITIVE' | 'WRONG_CLASS' | 'UNSURE';
