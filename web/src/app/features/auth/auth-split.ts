import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { Icon } from '../shared/ui';

/** Approved split-screen auth layout: status bar, hero (drone imagery) left, white card with hexagon badge and steps right.
 *  The step list class is `trail`, not `steps` (N-11): the global `.steps li::before` counter repeated every step number. */
@Component({
  selector: 'app-auth-split',
  imports: [Icon],
  template: `
    <header class="bar">
      <span class="brand"><img class="ag" src="assets/brand/ag-mark-dark.png" alt="" width="63" height="34" /><b>AeroGuard</b></span>
      <span class="tags"><span>Drone</span><span>AI Detection</span><span>Public Health</span></span>
      <span class="right"><span class="ver"><ag-icon name="info" /> v0.1</span><span class="ver"><ag-icon name="calendar" /> {{ now() }}</span></span>
    </header>
    <div class="split">
      <section class="hero" aria-label="AeroGuard">
        <img class="art" src="assets/login-hero.jpg" alt="Drone scanning a water-holding tyre for mosquito breeding risk" />
        <div class="txt">
          <p class="tagline">AeroGuard</p>
          <h1>Drone-Assisted Mosquito <em>Breeding-Risk Monitoring</em></h1>
          <p class="lead">AI-powered analysis of post-flight drone imagery to identify potential mosquito breeding environments and support public health inspections.</p>
          <ul class="feat">@for (f of features(); track f) { <li>{{ f }}</li> }</ul>
        </div>
      </section>
      <main class="panel"><div class="card box">
        @if (icon() === 'brand') { <img class="mono" src="assets/brand/ag-mark-light.png" alt="" width="120" height="65" /> }
        @else { <span class="hex" aria-hidden="true"><ag-icon [name]="icon()" /></span> }
        @if (steps().length) { <ol class="trail" aria-label="Progress">@for (s of steps(); track s; let i = $index) { <li [class.on]="i + 1 === step()" [class.done]="i + 1 < step()"><span>{{ i + 1 < step() ? '✓' : i + 1 }}</span>{{ s }}</li> }</ol> }
        <ng-content />
      </div></main>
    </div>
    @if (hint) { <aside class="dev" aria-label="Development notice"><p class="badge mock">{{ hint }}</p></aside> }`,
  styles: `
    :host { display: block; }
    .bar { display: flex; align-items: center; gap: 1.5rem; padding: .6rem 1.5rem; background: #06311f; color: #fff; flex-wrap: wrap; font-size: 14px; }
    .brand { display: inline-flex; align-items: center; gap: .6rem; font-size: 22px; .ag { height: 34px; width: auto; display: block; } } .tags { display: flex; gap: 1rem; opacity: .85; flex: 1; span + span { border-left: 1px solid rgb(255 255 255 / 35%); padding-left: 1rem; } }
    .right { display: flex; gap: 1rem; align-items: center; } .phase { background: #0f7a45; border: 1px solid #3ddc57; border-radius: 999px; padding: .15rem .8rem; font-weight: 600; } .ver { display: inline-flex; gap: .35rem; align-items: center; }
    .split { display: grid; grid-template-columns: 1.1fr 1fr; min-height: calc(100vh - 56px); }
    .hero { color: #fff; padding: 3rem; position: relative; overflow: hidden; background: radial-gradient(circle at 30% 70%, #1c8a3e 0%, #0b4a30 45%, #052b1b 100%); }
    .txt { position: relative; z-index: 1; max-width: 56%; } .tagline { font-size: 20px; font-weight: 600; margin: 0 0 1rem; }
    h1 { font-size: clamp(30px, 3.6vw, 50px); line-height: 1.08; font-style: italic; margin: 0 0 1.5rem; } em { color: var(--ag-lime); }
    .lead { border-left: 4px solid var(--ag-lime); padding-left: 1rem; opacity: .95; }
    .feat { display: flex; gap: .6rem; list-style: none; padding: 0; margin-top: 1.75rem; flex-wrap: wrap; } .feat li { border: 1px solid #3a9b66; border-radius: 12px; padding: .5rem .8rem; font-size: 14px; background: rgb(0 0 0 / 18%); }
    .art { position: absolute; right: 0; top: 0; height: 100%; width: 46%; object-fit: cover; mask-image: linear-gradient(to right, transparent, #000 30%); -webkit-mask-image: linear-gradient(to right, transparent, #000 30%); }
    .panel { display: grid; place-items: center; padding: 2rem; min-width: 0; > * { min-width: 0; } background: linear-gradient(160deg, #fff, #e7f4ec); } .box { width: min(520px, 100%); padding: 2rem; border-radius: 28px; position: relative; }
    .hex { position: absolute; top: 1.2rem; right: 1.2rem; width: 64px; height: 72px; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); background: linear-gradient(145deg, #2faa63, #0f6241); color: #fff; display: grid; place-items: center; font-size: 30px; }
    .trail { list-style: none; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; padding: 0; margin: 3.4rem 0 1rem; li { display: flex; flex-wrap: wrap; gap: .3rem; align-items: center; justify-content: center; min-width: 0; text-align: center; overflow-wrap: anywhere; background: #eef1ef; border: 1px solid var(--ag-border); border-radius: 8px; padding: .4rem; font-size: 12px; font-weight: 600; color: var(--ag-muted); }
      li.on { background: var(--ag-primary-soft); border-color: var(--ag-primary); color: var(--ag-primary-hover); } li.done { color: var(--ag-success); } li span { background: #fff; border: 1px solid var(--ag-border); border-radius: 50%; width: 20px; height: 20px; display: grid; place-items: center; font-size: 11px; } }
    .dev { position: fixed; bottom: 8px; left: 8px; z-index: 5; p { margin: 0; } }
    /* Revision 04 (25 Nov): upright display type (Segoe UI has no true italic, so the slant looked synthetic), one radius scale,
       calm tags and a flat panel ground. Layout, copy and imagery unchanged. */
    h1 { font-style: normal; font-weight: 750; letter-spacing: -.025em; line-height: 1.06; } em { font-style: normal; }
    .tagline { font-size: 15px; letter-spacing: .02em; color: #cfe6d8; }
    .lead { font-size: 15.5px; line-height: 1.6; border-left-width: 3px; }
    .feat li { border-color: rgb(255 255 255 / 22%); border-radius: 999px; padding: .35rem .85rem; font-size: 13px; background: rgb(255 255 255 / 6%); }
    .panel { background: #f4f8f5; } .box { border-radius: 16px; border-color: var(--ag-line); box-shadow: 0 1px 2px rgb(16 56 38 / 5%), 0 16px 40px rgb(16 56 38 / 8%); padding: 2.25rem; }
    .hex { width: 56px; height: 63px; font-size: 26px; background: var(--ag-primary); }
    /* Step 5b (AG branding): the sign-in card shows the AG monogram where the brand hexagon was; step pages keep their hexagon icon */
    .mono { position: absolute; top: 1.2rem; right: 1.2rem; width: 120px; height: auto; }
    .bar { font-size: 13px; } .tags { opacity: .75; }
    .trail li { font-size: 13px; transition: background-color var(--ag-t-base), border-color var(--ag-t-base), color var(--ag-t-base); } .trail li span { font-size: 12px; transition: inherit; }
    .trail li.done span { background: var(--ag-success); border-color: var(--ag-success); color: #fff; }
    @media (max-width: 860px) { .split { grid-template-columns: 1fr; } .hero { padding: 1.5rem 1.25rem; min-height: 220px; } .txt { max-width: 62%; } .art { width: 40%; } .lead, .feat, .tags, .ver { display: none; } .bar { gap: .75rem; } .hex { width: 48px; height: 54px; font-size: 22px; } .mono { width: 84px; } .brand .ag { height: 28px; } .trail { margin-top: 2.8rem; } .panel { padding: 1rem; } .box { padding: 1.25rem; } .bar { flex-wrap: wrap; } .brand { font-size: 18px; } }`,
})
export class AuthSplit {
  features = input<string[]>(['Aerial Survey', 'AI Detection', 'Breeding Site Review']);
  /** 'brand' (sign-in) shows the AG monogram; step pages pass a functional icon (lock, key, shield, mail) for the hexagon. */
  icon = input('brand'); steps = input<string[]>([]); step = input(1);
  hint = environment.devHint;
  now = signal(new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }));
  constructor() { const t = setInterval(() => this.now.set(new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })), 30_000); inject(DestroyRef).onDestroy(() => clearInterval(t)); }
}
