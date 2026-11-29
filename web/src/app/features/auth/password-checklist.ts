import { Component, computed, input } from '@angular/core';
import { Icon } from '../shared/ui';
import { passwordChecks } from './password-policy';

/**
 * Live password checklist (D56-A1), shared by the first-login page, the temporary-password popup and Profile & Security.
 * Link it to the new-password input with aria-describedby="<listId>". Each row also carries its state as text for screen
 * readers; there is no live region, so typing is not announced character by character.
 */
@Component({
  selector: 'ag-password-checklist',
  imports: [Icon],
  template: `
    <ul class="pwc" [id]="listId()" aria-label="Password requirements">
      @for (c of rows(); track c.key) {
        <li [class.met]="c.met"><span class="mk" aria-hidden="true">@if (c.met) { <ag-icon name="check" /> }</span>{{ c.label }}<span class="sr-only">{{ c.met ? ': met' : ': not met yet' }}</span></li>
      }
      <li class="info"><span class="mk" aria-hidden="true"><ag-icon name="shield" /></span>Not a common or compromised password (checked when you save)</li>
    </ul>`,
  styles: `:host { display: block; }
    .pwc { list-style: none; margin: .35rem 0 0; padding: 0; display: grid; gap: .3rem 1rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); }
    li { display: flex; align-items: center; gap: .45rem; font-size: 13px; line-height: 1.4; color: var(--ag-muted); transition: color var(--ag-t-fast, 160ms) ease; }
    li.met { color: var(--ag-success); }
    li.info { grid-column: 1 / -1; }
    .mk { flex: none; display: inline-grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; border: 1.5px solid currentColor; font-size: 11px;
      transition: background-color var(--ag-t-fast, 160ms) ease, border-color var(--ag-t-fast, 160ms) ease; }
    li.met .mk { background: var(--ag-success); border-color: var(--ag-success); color: #fff; }
    li.info .mk { border: 0; width: 16px; font-size: 15px; }`,
})
export class PasswordChecklist {
  /** The new password being typed. */
  password = input('');
  /** The confirmation; when given, a "match" row is shown. */
  confirm = input<string | null>(null);
  /** The temporary or current password; when given, a "different from" row is shown. */
  other = input<string | null>(null);
  otherLabel = input('current password');
  listId = input('pw-req');

  rows = computed(() => {
    const pw = this.password() ?? '';
    const rows: { key: string; label: string; met: boolean }[] = passwordChecks(pw);
    if (this.confirm() !== null) rows.push({ key: 'match', label: 'Matches the confirmation', met: !!pw && pw === this.confirm() });
    if (this.other() !== null) rows.push({ key: 'differs', label: `Different from your ${this.otherLabel()}`, met: !!pw && pw !== this.other() });
    return rows;
  });
}
