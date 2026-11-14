// Fails if a user-facing product name other than "AeroGuard" appears in source templates or the built bundle.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const walk = d => readdirSync(d).flatMap(f => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const banned = [/Phase\s*2/i, /AeroguardWeb/, /Aeroguard(?!\w)(?<!AeroGuard)/];
const files = [...walk('src').filter(f => /\.(ts|html|scss)$/.test(f) && !/\.spec\.ts$/.test(f)), ...(existsSync('dist/aeroguard-web/browser') ? walk('dist/aeroguard-web/browser').filter(f => /\.(js|html)$/.test(f)) : [])];
const hits = files.flatMap(f => { const t = readFileSync(f, 'utf8'); return banned.filter(b => b.test(t)).map(b => `${f}: ${b}`); });
if (hits.length) { console.error('BRANDING CHECK FAILED (use "AeroGuard")\n' + hits.join('\n')); process.exit(1); }
console.log('branding check passed (' + files.length + ' files)');
