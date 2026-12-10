import { inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Location } from '@angular/common';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter, take } from 'rxjs';

/**
 * Reads uid/token from the e-mail link's URL fragment (browsers never send it to a server), then removes the fragment
 * from the address bar once the current navigation has finished (the router would otherwise write it back).
 * Call from a field initializer.
 */
export function linkParams() {
  const route = inject(ActivatedRoute), router = inject(Router), location = inject(Location);
  const link = signal<{ uid: string; token: string } | null>(null);
  route.fragment.pipe(takeUntilDestroyed()).subscribe(f => {
    // Angular has already URI-decoded the fragment. Preserve literal plus signs in Identity's Base64 token.
    const p = new URLSearchParams((f ?? '').replace(/\+/g, '%2B'));
    const uid = p.get('uid') ?? '', token = p.get('token') ?? '';
    if (!uid || !token) return;
    link.set({ uid, token });
    const strip = () => location.replaceState(location.path(false).split('#')[0]);
    if (router.getCurrentNavigation()) router.events.pipe(filter(e => e instanceof NavigationEnd), take(1)).subscribe(strip);
    else strip();
  });
  return link;
}
