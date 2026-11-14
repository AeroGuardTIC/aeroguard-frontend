// Fails if the production bundle contains mock adapters, demo credentials or browser-storage use.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const walk = d => readdirSync(d).flatMap(f => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const banned = ['Demo#', 'demo.mock', 'sa-0001', 'MockDataApi', 'MockAuthApi', 'localStorage', 'sessionStorage', 'DSP-MOCK', 'Analysis job finished', 'One-time reset issued', 'noteDb'];
const hits = walk('dist/aeroguard-web/browser').filter(f => /\.(js|html|css)$/.test(f)).flatMap(f => { const t = readFileSync(f, 'utf8'); return banned.filter(b => t.includes(b)).map(b => `${f}: ${b}`); });
if (existsSync('dist/aeroguard-web/browser/demo')) hits.push('dist/aeroguard-web/browser/demo: demonstration assets must not ship');
if (hits.length) { console.error('PROD BUNDLE CHECK FAILED\n' + hits.join('\n')); process.exit(1); }
console.log('prod bundle check passed');
