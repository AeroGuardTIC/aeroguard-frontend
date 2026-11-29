import { AfterViewInit, Component, ElementRef, OnDestroy, effect, inject, input, output, signal, viewChild } from '@angular/core';
import type * as Leaflet from 'leaflet';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';

export interface LatLon { lat: number; lon: number }

/** Sri Lanka with a margin, so the map cannot be dragged to an empty ocean. */
const SRI_LANKA: [[number, number], [number, number]] = [[5.6, 79.2], [10.1, 82.2]];
const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors · <a href="https://protomaps.com" target="_blank" rel="noopener">Protomaps</a>';
const PIN = '<svg viewBox="0 0 24 32" width="30" height="40" aria-hidden="true"><path d="M12 0C5.4 0 0 5.2 0 11.7 0 20.5 12 32 12 32s12-11.5 12-20.3C24 5.2 18.6 0 12 0z" fill="#0f6241"/><circle cx="12" cy="11.5" r="4.6" fill="#fff"/></svg>';

/** Loads Leaflet, the map renderer and Leaflet's stylesheet once, only when a map is first shown. */
let libs: Promise<[typeof Leaflet, typeof import('protomaps-leaflet'), typeof import('pmtiles')]> | null = null;
function loadLibs() {
  if (!document.querySelector('link[data-ag-leaflet]')) {
    const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'leaflet.css' });
    css.dataset['agLeaflet'] = ''; document.head.append(css);
  }
  return (libs ??= import('leaflet').then(async m => {
    const L = ((m as unknown as { default?: typeof Leaflet }).default ?? m) as typeof Leaflet;
    (globalThis as unknown as { L: typeof Leaflet }).L = L; // protomaps-leaflet extends the global L.GridLayer
    return Promise.all([L, import('protomaps-leaflet'), import('pmtiles')]);
  }));
}

/**
 * Map with one pin, drawn from AeroGuard's own offline Sri Lanka basemap (no third-party tile server).
 * With editable: a click or a drag moves the pin, and "Place pin at map centre" does it from the keyboard.
 */
@Component({
  selector: 'ag-place-map',
  template: `
    <div #box class="map" role="group" [attr.aria-label]="editable() ? 'Map. Click the map or drag the pin to move it; arrow keys pan the map.' : 'Map showing the selected location'"></div>
    @if (problem()) { <p class="note" role="status">{{ problem() }}</p> }
    @if (editable()) { <p class="acts"><button type="button" class="btn outline sm" (click)="pinAtCentre()">Place pin at map centre</button></p> }`,
  styles: `:host { display: block; } .map { height: 280px; border: 1px solid var(--ag-line); border-radius: 12px; overflow: hidden; background: #eef1ef; }
    .note { margin: .4rem 0 0; font-size: 13px; color: #7a4a0c; } .acts { margin: .5rem 0 0; }
    :host ::ng-deep .ag-pin { background: none; border: 0; filter: drop-shadow(0 2px 2px rgb(0 0 0 / 30%)); }`,
})
export class PlaceMap implements AfterViewInit, OnDestroy {
  point = input<LatLon | null>(null);
  editable = input(true);
  /** The user moved the pin (map click, drag, or the centre button). */
  moved = output<LatLon>();
  problem = signal('');

  private box = viewChild.required<ElementRef<HTMLElement>>('box');
  private api = inject(DataApi); private auth = inject(AuthService);
  private L?: typeof Leaflet; private map?: Leaflet.Map; private marker?: Leaflet.Marker;

  constructor() { effect(() => this.show(this.point())); }

  async ngAfterViewInit() {
    const [L, { leafletLayer }, { PMTiles, FetchSource }] = await loadLibs();
    if (this.map !== undefined || !this.box().nativeElement.isConnected) return;
    this.L = L;
    const map = (this.map = L.map(this.box().nativeElement, { maxBounds: SRI_LANKA, maxBoundsViscosity: 1, minZoom: 7, maxZoom: 18 }).fitBounds(SRI_LANKA));
    const url = this.api.basemapUrl();
    if (url) {
      // pmtiles reads the file in HTTP ranges with fetch(), outside Angular's HttpClient, so it sends the token itself.
      // shortcut: the token is read once; a map left open past the access-token lifetime stops loading new tiles until reopened.
      const token = this.auth.token();
      const tiles = new PMTiles(new FetchSource(new URL(url, location.href).href, new Headers(token ? { Authorization: `Bearer ${token}` } : {})));
      tiles.getHeader().catch(() => this.problem.set('The offline map is not available. The coordinates shown are still exact.'));
      (leafletLayer({ url: tiles, flavor: 'light', lang: 'en', attribution: ATTRIBUTION, maxDataZoom: 15 }) as unknown as Leaflet.GridLayer).addTo(map);
    } else {
      this.problem.set('No offline map in this mode.');
    }
    map.on('click', e => this.editable() && this.place(e.latlng.lat, e.latlng.lng));
    this.show(this.point());
  }

  ngOnDestroy() { this.map?.remove(); }

  pinAtCentre() { const c = this.map?.getCenter(); if (c) this.place(c.lat, c.lng); }

  private place(lat: number, lon: number) { this.moved.emit({ lat: +lat.toFixed(6), lon: +lon.toFixed(6) }); }

  private show(p: LatLon | null) {
    const L = this.L, map = this.map;
    if (!L || !map) return;
    if (!p) { this.marker?.remove(); this.marker = undefined; return; }
    if (!this.marker) {
      this.marker = L.marker([p.lat, p.lon], { draggable: this.editable(), keyboard: false, title: 'Selected location',
        icon: L.divIcon({ className: 'ag-pin', html: PIN, iconSize: [30, 40], iconAnchor: [15, 40] }) }).addTo(map);
      this.marker.on('dragend', () => { const ll = this.marker!.getLatLng(); this.place(ll.lat, ll.lng); });
    } else this.marker.setLatLng([p.lat, p.lon]);
    if (!map.getBounds().pad(-0.2).contains([p.lat, p.lon]) || map.getZoom() < 14) map.setView([p.lat, p.lon], Math.max(map.getZoom(), 15));
  }
}
