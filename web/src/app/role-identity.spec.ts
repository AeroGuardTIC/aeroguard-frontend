import { TestBed } from '@angular/core/testing';
import { Role } from './core/models';
import { ROLE_IDENTITY, RoleIdentity } from './features/shared/role-identity';

describe('role credential tile (redesign, presentation only)', () => {
  const render = (role: Role, size: 'sm' | 'md' | 'lg', name = '', uid = '', label = '') => {
    const f = TestBed.createComponent(RoleIdentity);
    for (const [k, v] of Object.entries({ role, size, name, uid, label })) f.componentRef.setInput(k, v);
    f.detectChanges(); return f.nativeElement as HTMLElement;
  };
  const t = (el: HTMLElement, sel: string) => el.querySelector(sel)!.textContent!.trim();

  it('each role has its own scope line and colour', () => {
    expect([ROLE_IDENTITY.SA.sub, ROLE_IDENTITY.SPHI.sub, ROLE_IDENTITY.PHI.sub]).toEqual(['System Authority', 'Unit Supervision', 'Field Inspection']);
    expect(new Set(Object.values(ROLE_IDENTITY).map(r => r.base)).size).toBe(3);
  });
  it('each role draws a different glyph; the tile is decorative and has no text (no initials)', () => {
    const glyphs = (['SA', 'SPHI', 'PHI'] as Role[]).map(r => render(r, 'sm').querySelector('svg > g:last-of-type')!.innerHTML);
    expect(new Set(glyphs).size).toBe(3);
    const el = render('PHI', 'sm');
    expect(el.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(el.textContent!.trim()).toBe('');
  });
  it('md shows the session name, role key with its scope, and the permanent UID', () => {
    const el = render('SPHI', 'md', 'Test SPHI One', 'AG-000002');
    expect([t(el, '.txt > b'), t(el, '.line'), t(el, '.txt small')]).toEqual(['Test SPHI One', 'SPHI · Unit Supervision', 'UserID AG-000002']);
  });
  it('lg is the profile credential band: name, full role label and scope, with the contour only at this size', () => {
    const el = render('SA', 'lg', 'Super Administrator', '', 'Super Admin');
    expect([t(el, '.nm'), t(el, '.lbl'), t(el, '.scope')]).toEqual(['Super Administrator', 'Super Admin', 'System Authority']);
    expect(el.querySelector('.topo')).not.toBeNull();
    expect(render('SA', 'md').querySelector('.topo')).toBeNull();
  });
});
