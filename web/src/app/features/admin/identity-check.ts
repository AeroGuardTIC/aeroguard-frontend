import { Component, model } from '@angular/core';

/** Same rule as the backend (AccountService.ResetAsync): 3–64 letters, digits or . _ / # : - */
export const REFERENCE = /^[A-Za-z0-9 ._/#:-]{3,64}$/;
export const identityOk = (method: string, reference: string) => !!method && REFERENCE.test(reference.trim());

/** Assisted recovery (Abi 9 Dec, Decision 3; F-plan #3): the officer records how the person's identity was checked. */
@Component({
  selector: 'app-identity-check',
  template: `
    <fieldset class="idc"><legend>Identity verified before this reset (required)</legend>
      <div class="opts">
        @for (m of methods; track m.value) {
          <label class="opt"><input type="radio" name="idc-method" [value]="m.value" [checked]="method() === m.value" (change)="method.set(m.value)" /> {{ m.label }}</label>
        }
      </div>
      <label for="idc-ref">Request reference</label>
      <input id="idc-ref" [value]="reference()" (input)="reference.set($any($event.target).value)" maxlength="64" autocomplete="off" aria-describedby="idc-hint" />
      <small id="idc-hint">Ticket or logbook number: 3–64 letters, digits or . _ / # : -. Recorded in the audit with your UserID and the time.</small>
    </fieldset>`,
  styles: `.idc { display: grid; gap: .4rem; border: 1px solid var(--ag-border); border-radius: 10px; margin: .7rem 0; padding: .6rem .9rem; }
    .opts { display: flex; gap: 1.2rem; flex-wrap: wrap; } .opt { display: flex; gap: .5rem; align-items: center; font-weight: 500; min-height: 36px; }
    .opt input { width: 22px; height: 22px; min-height: 0; flex: none; } small { color: var(--ag-muted); }`,
})
export class IdentityCheck {
  method = model('');
  reference = model('');
  readonly methods = [{ value: 'PHONE', label: 'Phone call' }, { value: 'IN_PERSON', label: 'In person' }];
}
