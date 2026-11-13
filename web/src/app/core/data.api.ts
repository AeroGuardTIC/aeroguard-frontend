import { Injectable } from '@angular/core';
import { Observable, delay, of, throwError } from 'rxjs';
import { AccountRow, AnalysisJob, AppNotification, FrameImage, Mission } from './models';

/** Missions/media/AI/review/report contracts are NOT yet verified against a backend. */
export abstract class DataApi {
  readonly isMock: boolean = false;
  abstract missions(): Observable<Mission[]>;
  abstract frames(flightId: string): Observable<FrameImage[]>;
  abstract jobs(flightId: string): Observable<AnalysisJob[]>;
  abstract notifications(): Observable<AppNotification[]>;
  abstract accounts(): Observable<AccountRow[]>;
}

/** Real-mode placeholder: honest "unavailable" until endpoints are verified. Never falls back to mock. */
@Injectable()
export class UnavailableDataApi extends DataApi {
  private no = () => throwError(() => ({ status: 501, message: 'Backend endpoint not yet available' }));
  missions() { return this.no(); }
  frames() { return this.no(); }
  jobs() { return this.no(); }
  notifications() { return this.no(); }
  accounts() { return this.no(); }
}

/** DEV-ONLY illustrative data; every screen using it shows a MOCK badge. */
@Injectable()
export class MockDataApi extends DataApi {
  override readonly isMock = true;
  missions() {
    return of<Mission[]>([
      { id: 'AG-2026-017', name: 'Canal bank survey', location: 'Demo location A', date: '2026-11-12', access: 'OWNED', status: 'ACTIVE', flights: 2 },
      { id: 'AG-2026-016', name: 'Market drainage', location: 'Demo location B', date: '2026-11-08', access: 'SHARED · EDITOR', status: 'ACTIVE', flights: 1 },
      { id: 'AG-2026-015', name: 'School perimeter', location: 'Demo location C', date: '2026-11-02', access: 'SHARED · VIEWER', status: 'ARCHIVED', flights: 1 },
    ]).pipe(delay(150));
  }
  frames() {
    return of<FrameImage[]>([
      { id: 'i3', name: 'IMG_00456.jpg', timestamp: '00:01:12', gps: null, detections: [
        { id: 'd1', label: 'Tire', confidence: 0.92, box: [8, 40, 55, 50], verdict: 'PENDING' },
        { id: 'd2', label: 'Container', confidence: 0.87, box: [62, 10, 30, 70], verdict: 'PENDING' }] },
      { id: 'i4', name: 'IMG_00457.jpg', timestamp: '00:01:14', gps: null, detections: [] },
    ]).pipe(delay(150));
  }
  jobs() { return of<AnalysisJob[]>([{ id: 'job-1', flightId: 'AG-FLT-034', scope: 'ALL', status: 'DONE', model: 'YOLO11', modelVersion: 'demo-mock' }]); }
  notifications() { return of<AppNotification[]>([{ id: 'n1', text: 'Analysis job-1 finished (mock)', read: false }, { id: 'n2', text: 'Review pending on AG-FLT-034 (mock)', read: true }]); }
  accounts() {
    return of<AccountRow[]>([
      { uid: 'SPHI-0001', name: 'Demo SPHI', role: 'SPHI', status: 'ACTIVE' },
      { uid: 'PHI-0001', name: 'Demo PHI', role: 'PHI', status: 'ACTIVE' },
      { uid: 'PHI-0002', name: 'Demo PHI 2', role: 'PHI', status: 'PENDING' }]);
  }
}
