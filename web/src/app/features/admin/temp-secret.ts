import { Component, ElementRef, effect, input, output, signal, viewChild } from '@angular/core';
import { Icon } from '../shared/ui';

/**
 * One-time credential modal (a dialog, not a route). The secret is shown once, masked by default, never copied
 * to storage, and cleared when the dialog closes.
 */
@Component({
  selector: 'app-temp-secret',
  imports: [Icon],
  template: `
    <dialog #dlg aria-labelledby="ts-t" (close)="reveal.set(false); closed.emit()">
      <header><span class="key"><ag-icon name="key" /></span><span><h2 id="ts-t">One-Time Credential</h2><small>Authorized account setup · this is a modal, not a separate page</small></span>
        <button type="button" class="x" aria-label="Close" (click)="dlg.close()"><ag-icon name="x" /></button></header>
      <div class="body">
        <p class="done"><ag-icon name="check" /> Account action completed @if (mock()) { <span class="badge mock">MOCK · not a real credential</span> }</p>
        <label for="ts-uid">Account reference (UserID is permanent)</label><input id="ts-uid" [value]="uid()" readonly />
        <label for="ts-sec">One-time temporary password · display once</label>
        <div class="sec"><input id="ts-sec" [type]="reveal() ? 'text' : 'password'" [value]="secret()" readonly autocomplete="off" />
          <button type="button" class="rowbtn" (click)="reveal.set(!reveal())" [attr.aria-pressed]="reveal()" [attr.aria-label]="reveal() ? 'Hide secret' : 'Reveal secret'"><ag-icon name="eye" /></button></div>
        <p class="note-box warn"><ag-icon name="alert" /><span><b>Security notice.</b> The real secret appears only in the originating authorized response and cannot be viewed again after closing, reloading or logout.</span></p>
        <div class="check"><b>Secure handover checklist</b>
          <ul><li><ag-icon name="check" /> Confirm the authorized recipient</li><li><ag-icon name="check" /> Share through an approved private channel</li><li><ag-icon name="check" /> Require password change and onboarding</li></ul></div>
        <button class="btn done-btn" type="button" (click)="dlg.close()"><ag-icon name="check" /> I have saved it securely · Close</button>
        <small class="foot">No copy stored in the browser · No replay endpoint</small>
      </div>
    </dialog>`,
  styles: `dialog { padding: 0; border: 1px solid var(--ag-border); border-radius: 20px; width: min(600px, 94vw); overflow: hidden; }
    header { display: flex; gap: 1rem; align-items: center; padding: 1.1rem 1.4rem; color: #fff; background: linear-gradient(100deg, #0b4a30, #1f9d52); h2 { margin: 0; font-size: 24px; } small { opacity: .9; } }
    .key { background: rgb(255 255 255 / 15%); border: 2px solid #fff; border-radius: 14px; width: 54px; height: 54px; display: grid; place-items: center; font-size: 28px; flex: none; } .x { margin-left: auto; background: none; border: 0; color: #fff; font-size: 22px; cursor: pointer; min-width: 44px; min-height: 44px; }
    .body { padding: 1.2rem 1.4rem 1rem; display: grid; gap: .4rem; } .done { display: flex; align-items: center; gap: .5rem; margin: 0; color: var(--ag-success); font-weight: 700; font-size: 13px; }
    .sec { display: flex; gap: .4rem; align-items: center; input { flex: 1; font-family: monospace; font-size: 17px; letter-spacing: .06em; } }
    .check { background: #f3f8f4; border: 1px solid var(--ag-border); border-radius: 10px; padding: .7rem 1rem; ul { list-style: none; margin: .4rem 0 0; padding: 0; display: grid; gap: .25rem; font-size: 14px; } li { display: flex; gap: .5rem; align-items: center; color: var(--ag-primary-hover); } }
    .done-btn { justify-content: center; border-radius: 999px; min-height: 50px; margin-top: .4rem; } .foot { text-align: center; color: var(--ag-muted); }`,
})
export class TempSecret {
  uid = input.required<string>(); secret = input.required<string>(); mock = input(false); closed = output();
  reveal = signal(false);
  private dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  constructor() { effect(() => { const d = this.dlg().nativeElement; if (!d.open) (d.showModal ? d.showModal() : d.setAttribute("open", "")); }); }
}
