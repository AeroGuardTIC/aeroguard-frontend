import { ActivatedRouteSnapshot, BaseRouteReuseStrategy } from '@angular/router';

/**
 * Angular reuses a routed component when only a path parameter changes (e.g. /missions/A/flights -> /missions/B/flights).
 * Screens read their mission/flight code once at construction, so they would keep showing the previous record
 * (cross-record data leakage). Recreating the component whenever a path parameter changes resets all local state.
 * Query-parameter changes (e.g. ?q=) still reuse the component.
 */
export class ParamAwareReuseStrategy extends BaseRouteReuseStrategy {
  override shouldReuseRoute(future: ActivatedRouteSnapshot, curr: ActivatedRouteSnapshot): boolean {
    return super.shouldReuseRoute(future, curr) && JSON.stringify(future.params) === JSON.stringify(curr.params);
  }
}
