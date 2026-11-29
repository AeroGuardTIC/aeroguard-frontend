import { Directive, ElementRef, OnDestroy, inject, input } from '@angular/core';

let seq = 0;

/**
 * Styled tooltip that replaces the browser's plain `title` (Abi, 24 Nov 2026). It opens on hover and on keyboard focus,
 * stays open while the pointer moves onto it, follows the host on scroll, and closes with Esc or when the host goes away (WCAG 1.4.13).
 * It is appended to <body> with fixed positioning, so scrolling or clipped containers never cut it off.
 * An empty text disables it (for example nav labels that are only tooltips while the sidebar is collapsed).
 */
@Directive({
  selector: '[agTip]',
  host: { '(mouseenter)': 'show()', '(mouseleave)': 'hideSoon()', '(focusin)': 'show()', '(focusout)': 'hide()', '(document:keydown.escape)': 'hide()' },
})
export class Tip implements OnDestroy {
  agTip = input<string | null | undefined>();
  /** Preferred side; it flips to the other side when there is no room. */
  agTipSide = input<'top' | 'right'>('top');
  private host: HTMLElement = inject(ElementRef).nativeElement;
  private el?: HTMLElement;
  private timer?: ReturnType<typeof setTimeout>;
  private readonly id = `ag-tip-${++seq}`;
  /** Follows the host while the page or a panel scrolls, instead of being left behind. */
  private readonly onScroll = () => this.el && this.place(this.el);

  show() {
    clearTimeout(this.timer);
    const text = this.agTip()?.trim();
    if (!text) return this.hide();
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.id = this.id; this.el.className = 'ag-tip'; this.el.setAttribute('role', 'tooltip');
      this.el.addEventListener('mouseenter', () => clearTimeout(this.timer));
      this.el.addEventListener('mouseleave', () => this.hideSoon());
      // Inside the page's <main> landmark (axe "region"); it is position: fixed, so it renders in the same place.
      (document.querySelector('main') ?? document.body).append(this.el);
      addEventListener('scroll', this.onScroll, true);
    }
    this.el.textContent = text;
    this.host.setAttribute('aria-describedby', this.id);
    this.place(this.el);
  }

  /** A short grace period lets the pointer travel from the host onto the tooltip without it vanishing. */
  hideSoon() { clearTimeout(this.timer); this.timer = setTimeout(() => this.hide(), 120); }

  hide() {
    clearTimeout(this.timer);
    if (!this.el) return;
    this.el.remove(); this.el = undefined;
    this.host.removeAttribute('aria-describedby');
    removeEventListener('scroll', this.onScroll, true);
  }

  ngOnDestroy() { this.hide(); }

  private place(el: HTMLElement) {
    const r = this.host.getBoundingClientRect(), t = el.getBoundingClientRect(), gap = 8, edge = 8;
    const clamp = (v: number, max: number) => Math.max(edge, Math.min(v, max - edge));
    let side: 'top' | 'bottom' | 'right' = this.agTipSide();
    if (side === 'right' && r.right + gap + t.width > innerWidth - edge) side = 'top';
    if (side === 'top' && r.top - gap - t.height < edge) side = 'bottom';
    const left = side === 'right' ? r.right + gap : clamp(r.left + r.width / 2 - t.width / 2, innerWidth - t.width);
    const top = side === 'right' ? clamp(r.top + r.height / 2 - t.height / 2, innerHeight - t.height)
      : side === 'top' ? r.top - gap - t.height : r.bottom + gap;
    el.dataset['side'] = side;
    // The arrow keeps pointing at the host's centre even when the bubble is pushed in from the screen edge.
    el.style.setProperty('--arrow', side === 'right' ? `${r.top + r.height / 2 - top}px` : `${r.left + r.width / 2 - left}px`);
    el.style.left = `${left}px`; el.style.top = `${top}px`;
  }
}
