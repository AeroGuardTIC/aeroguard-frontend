import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { PRIMARY_OUTLET, RouterStateSnapshot, TitleStrategy } from '@angular/router';

@Injectable()
export class AeroGuardTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const explicit = this.buildTitle(snapshot);
    let label: string | undefined;
    for (let route = snapshot.root; route; ) {
      if (typeof route.data['t'] === 'string') label = route.data['t'];
      const child = route.children.find(candidate => candidate.outlet === PRIMARY_OUTLET);
      if (!child) break;
      route = child;
    }
    this.title.setTitle(explicit ?? (label ? label + ' \u00b7 AeroGuard' : 'AeroGuard'));
  }
}
