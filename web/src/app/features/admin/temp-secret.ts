import { Component, ElementRef, effect, input, output, viewChild } from '@angular/core';

/** One-time credential modal (shown once, in the originating response; never stored or replayed). */
@Component({
  selector: 'app-temp-secret',
  template: `
    <dialog #dlg aria-labelledby="ts-t" (close)="closed.emit()">
      <h2 id="ts-t">One-time temporary password</h2>
      <p>UserID <b>{{ uid() }}</b> (permanent). Hand this password over securely. It is shown only once and cannot be retrieved again.</p>
      @if (mock()) { <p class="badge mock">MOCK — not a real credential</p> }
      <p><code class="secret">{{ secret() }}</code></p>
      <button class="btn" type="button" (click)="dlg.close()">I have recorded it — close</button>
    </dialog>`,
  styles: `dialog { border: 1px solid var(--ag-border); border-radius: 14px; max-width: 480px; } .secret { font-size: 20px; background: var(--ag-primary-soft); padding: .4rem .6rem; border-radius: 8px; word-break: break-all; }`,
})
export class TempSecret {
  uid = input.required<string>(); secret = input.required<string>(); mock = input(false); closed = output();
  private dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  constructor() { effect(() => { const d = this.dlg().nativeElement; if (!d.open) d.showModal(); }); }
}
