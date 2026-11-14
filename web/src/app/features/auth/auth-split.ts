import { Component, input } from '@angular/core';

/** Approved split-screen auth layout: hero (drone imagery) left, white card right. */
@Component({
  selector: 'app-auth-split',
  template: `
    <div class="split">
      <section class="hero" aria-label="AeroGuard Phase 2">
        <img class="art" src="assets/login-hero.jpg" alt="Drone scanning a water-holding tyre for mosquito breeding risk" />
        <div class="txt">
          <p class="brand"><b>AeroGuard</b><span>DRONE | AI | PUBLIC HEALTH</span></p>
          <h1>Drone-Assisted Mosquito <em>Breeding-Risk Monitoring</em></h1>
          <p class="lead">AI-powered analysis of post-flight drone imagery to identify potential mosquito breeding environments and support public health inspections.</p>
          <ul class="feat">@for (f of features(); track f) { <li>{{ f }}</li> }</ul>
        </div>
      </section>
      <main class="panel"><div class="card box"><ng-content /></div></main>
    </div>`,
  styles: `
    .split { display: grid; grid-template-columns: 1.1fr 1fr; min-height: 100vh; }
    .hero { color: #fff; padding: 3rem; position: relative; overflow: hidden; background: radial-gradient(circle at 30% 70%, #1c8a3e 0%, #0b4a30 45%, #052b1b 100%); }
    .txt { position: relative; z-index: 1; max-width: 56%; }
    .brand { margin: 0 0 2.5rem; b { font-size: 30px; } span { display: block; letter-spacing: .2em; font-size: 13px; opacity: .85; } }
    h1 { font-size: clamp(30px, 3.6vw, 50px); line-height: 1.08; font-style: italic; margin: 0 0 1.5rem; } em { color: var(--ag-lime); }
    .lead { border-left: 4px solid var(--ag-lime); padding-left: 1rem; opacity: .95; }
    .feat { display: flex; gap: .6rem; list-style: none; padding: 0; margin-top: 1.75rem; flex-wrap: wrap; } .feat li { border: 1px solid #3a9b66; border-radius: 12px; padding: .5rem .8rem; font-size: 14px; background: rgb(0 0 0 / 18%); }
    .art { position: absolute; right: 0; top: 0; height: 100%; width: 46%; object-fit: cover; mask-image: linear-gradient(to right, transparent, #000 30%); -webkit-mask-image: linear-gradient(to right, transparent, #000 30%); }
    .panel { display: grid; place-items: center; padding: 2rem; background: linear-gradient(160deg, #fff, #e7f4ec); } .box { width: min(520px, 100%); padding: 2rem; border-radius: 24px; }
    @media (max-width: 860px) { .split { grid-template-columns: 1fr; } .hero { padding: 1.5rem 1.25rem; min-height: 240px; } .txt { max-width: 62%; } .art { width: 40%; } .lead, .feat { display: none; } .brand { margin-bottom: 1rem; } }`,
})
export class AuthSplit { features = input<string[]>(['Aerial Survey', 'AI Detection', 'Breeding Site Review']); }
