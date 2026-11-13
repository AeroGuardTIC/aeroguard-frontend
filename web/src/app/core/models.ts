export type Role = 'SA' | 'SPHI' | 'PHI';
export const ROLE_LABEL: Record<Role, string> = { SA: 'Super Admin', SPHI: 'SPHI – Supervising Public Health Inspector', PHI: 'Public Health Inspector' };
export interface User { uid: string; displayName: string; role: Role }
export interface Session { accessToken: string; user: User }

export type Access = 'OWNED' | 'SHARED · EDITOR' | 'SHARED · VIEWER';
export interface Mission { id: string; name: string; location: string; date: string; access: Access; status: string; flights: number }
export interface Detection { id: string; label: string; confidence: number; box: [number, number, number, number]; verdict: 'PENDING' | 'CORRECT' | 'FALSE_POSITIVE' | 'WRONG_CLASS' | 'UNSURE' }
export interface FrameImage { id: string; name: string; timestamp: string; gps: null; detections: Detection[] }
export interface AnalysisJob { id: string; flightId: string; scope: 'SINGLE' | 'SELECTED' | 'ALL'; status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED'; model: string; modelVersion: string }
export interface AppNotification { id: string; text: string; read: boolean }
export interface AccountRow { uid: string; name: string; role: Role; status: 'ACTIVE' | 'DISABLED' | 'PENDING' }
