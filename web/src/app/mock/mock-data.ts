import { Injectable } from '@angular/core';
import { delay, of } from 'rxjs';
import { DataApi, blocked } from '../core/data.api';
import { AnalysisJobDto, DetectionDto, FlightDto, MediaDto, MissionDto, MissionInput } from '../core/models';

const missions: MissionDto[] = [
  { code: 'AG-2026-017', name: 'Canal bank survey', locationName: 'Demo location A', missionDate: '2026-11-12', notes: null, state: 'Active', organizationUnitCode: 'DEMO', createdByPublicUid: 'PHI-0001', isOwner: true, flightCount: 2, version: 'v1' },
  { code: 'AG-2026-016', name: 'Market drainage', locationName: 'Demo location B', missionDate: '2026-11-08', notes: null, state: 'Draft', organizationUnitCode: 'DEMO', createdByPublicUid: 'PHI-0002', isOwner: false, flightCount: 1, version: 'v1' },
];
const now = () => new Date().toISOString();

/** DEV-ONLY illustrative data (MOCK). Never bundled in production. */
@Injectable()
export class MockDataApi extends DataApi {
  override readonly isMock = true;
  dashboard() { return of({ scope: 'MOCK', unitCode: 'DEMO', missionsByState: { Active: 1, Draft: 1 }, flightsByState: { Planned: 1, Uploaded: 1 }, images: 18, videos: 1, extractedFrames: 12, realDetections: 0, mockDetections: 2, notAvailable: ['reports', 'review'] }).pipe(delay(100)); }
  missions(search = '') { const items = missions.filter(m => !search || (m.name + m.code).toLowerCase().includes(search.toLowerCase())); return of({ items, page: 1, pageSize: 20, totalCount: items.length }).pipe(delay(100)); }
  mission(code: string) { const m = missions.find(x => x.code === code); return m ? of(m) : blocked(); }
  createMission(m: MissionInput) { const x: MissionDto = { code: 'AG-MOCK-' + (missions.length + 1), name: m.name, locationName: m.locationName, missionDate: m.missionDate, notes: m.notes ?? null, state: 'Draft', organizationUnitCode: 'DEMO', createdByPublicUid: 'PHI-0001', isOwner: true, flightCount: 0, version: 'v1' }; missions.push(x); return of(x).pipe(delay(150)); }
  updateMission(code: string, m: MissionInput) { return of({ ...missions.find(x => x.code === code)!, ...m, notes: m.notes ?? null }); }
  transitionMission(code: string, target: string) { return of({ ...missions.find(x => x.code === code)!, state: target }); }
  flights(missionCode: string) { return of<FlightDto[]>([{ code: 'AG-FLT-034', missionCode, flightNo: 1, state: 'Uploaded', notes: null, capturedAtUtc: null, version: 'v1' }]); }
  createFlight(missionCode: string, notes: string) { return of<FlightDto>({ code: 'AG-FLT-MOCK', missionCode, flightNo: 2, state: 'Planned', notes, capturedAtUtc: null, version: 'v1' }); }
  media(flightCode: string) { return of<MediaDto[]>([{ id: 'm1', flightCode, missionCode: 'AG-2026-017', kind: 'Video', contentType: 'video/mp4', originalFileName: 'flight1.mp4', sizeBytes: 120_000_000, evidenceSource: 'MOCK', capturedAtUtc: null, processingState: 'Completed', frameIntervalMs: 5000, processingError: null, frameCount: 3, duplicateOfMediaId: null }]); }
  uploadMedia(flightCode: string, file: File) { return of<MediaDto>({ id: 'mock-' + file.name, flightCode, missionCode: 'AG-2026-017', kind: 'Image', contentType: file.type, originalFileName: file.name, sizeBytes: file.size, evidenceSource: 'MOCK', capturedAtUtc: null, processingState: 'NotRequired', frameIntervalMs: null, processingError: null, frameCount: 0, duplicateOfMediaId: null }).pipe(delay(300)); }
  frames() { return of([0, 1, 2].map(i => ({ id: 'f' + i, mediaId: 'm1', frameIndex: i, timestampMs: i * 5000, sizeBytes: 1000 }))); }
  frameBlob() { return of(new Blob([])); }
  jobs(flightCode: string) { return of<AnalysisJobDto[]>([{ id: 'job-1', flightCode, missionCode: 'AG-2026-017', selectionMode: 'All', state: 'Complete', itemCount: 3, currentAttemptStates: { Completed: 3 }, requestedByPublicUid: 'PHI-0001', createdAtUtc: now() }]); }
  createJob(flightCode: string) { return of<AnalysisJobDto>({ id: 'job-2', flightCode, missionCode: 'AG-2026-017', selectionMode: 'All', state: 'Queued', itemCount: 0, currentAttemptStates: {}, requestedByPublicUid: 'PHI-0001', createdAtUtc: now() }).pipe(delay(200)); }
  detections() { return of<DetectionDto[]>([
    { id: 1, jobId: 'job-1', sourceMediaId: null, sourceFrameId: 'f0', className: 'Tire', confidence: 0.92, xMin: 80, yMin: 360, xMax: 640, yMax: 700, imageWidth: 1280, imageHeight: 720, coordinateFrame: 'IMAGE_PIXELS', provenance: 'Mock', engineName: 'mock', modelName: 'YOLO11', modelVersion: 'demo' },
    { id: 2, jobId: 'job-1', sourceMediaId: null, sourceFrameId: 'f0', className: 'Container', confidence: 0.87, xMin: 800, yMin: 80, xMax: 1180, yMax: 600, imageWidth: 1280, imageHeight: 720, coordinateFrame: 'IMAGE_PIXELS', provenance: 'Mock', engineName: 'mock', modelName: 'YOLO11', modelVersion: 'demo' }]); }
  createSphi(fullName: string) { return of({ publicUid: 'SPHI-MOCK', roleKey: 'SPH', temporaryPassword: 'MOCK-not-a-real-secret' }); }
  createPhi() { return of({ publicUid: 'PHI-MOCK', roleKey: 'PHI', temporaryPassword: 'MOCK-not-a-real-secret' }); }
  promote(uid: string) { return of({ publicUid: uid, fullName: 'Mock', roleKey: 'SPH', accountStatus: 'Active', organizationUnitCode: 'DEMO' }); }
  notifications() { return of([{ id: 'n1', text: 'Analysis job-1 finished (mock)', read: false }]); }
}
