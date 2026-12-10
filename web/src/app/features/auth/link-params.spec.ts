import { Location } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { linkParams } from './link-params';

@Component({ template: '' })
class LinkPage {
  readonly link = linkParams();
}

describe('email link fragments', () => {
  for (const path of ['verify-email', 'reset-password']) {
    it(`retains the original Base64 token after Angular parses and strips /${path}`, async () => {
      TestBed.configureTestingModule({ providers: [provideRouter([{ path, component: LinkPage }])] });
      const harness = await RouterTestingHarness.create();
      const expected = 'x+y/z==';
      const page = await harness.navigateByUrl(`/${path}#uid=AG-000002&token=${encodeURIComponent(expected)}`, LinkPage);
      expect(page.link()).toEqual({ uid: 'AG-000002', token: expected });
      expect(TestBed.inject(Location).path(true)).toBe(`/${path}`);
    });
  }
});
