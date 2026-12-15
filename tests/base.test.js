// Base rows B1, B2, B3, B5: checks that need no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fmtDate } from '../app/src/format.js';
import { STATUS_LABELS } from '../app/src/ui.js';

const app = path.resolve('app');
const read = f => fs.readFileSync(path.join(app, f), 'utf8');
const srcFiles = fs.existsSync(path.join(app, 'src')) ? fs.readdirSync(path.join(app, 'src')).filter(f => f.endsWith('.js')).map(f => 'src/' + f) : [];

test('B1 every player state has a word label', () => {
  for (const k of ['active', 'banked', 'busted', 'locked']) assert.ok(STATUS_LABELS[k] && /^[A-Za-z ]+$/.test(STATUS_LABELS[k]), k);
  assert.ok(STATUS_LABELS.turn);
});

function lum(hex) {
  const v = hex.replace('#', ''); const f = v.length === 3 ? v.replace(/./g, '$&$&') : v;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const tokens = block => Object.fromEntries([...block.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\s*;/g)].map(m => [m[1], m[2]]));

test('B2 text and state colours meet WCAG AA in light and dark', () => {
  const css = read('style.css');
  const light = tokens(css.match(/:root\s*\{([^}]*)\}/)[1]);
  const dark = tokens(css.match(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/)[1]);
  const media = tokens(css.match(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\)\s*\{([^}]*)\}/)[1]);
  assert.deepEqual(media, dark, 'system dark theme matches the dark theme');
  const text = [['text', 'bg'], ['text', 'surface'], ['muted', 'bg'], ['muted', 'surface'], ['on-accent', 'accent'], ['on-danger', 'danger'], ['on-ok', 'ok'], ['on-warn', 'warn'], ['accent-ink', 'surface'], ['danger-ink', 'surface'], ['ok-ink', 'surface'], ['text', 'sunken'], ['muted', 'sunken']];
  for (const [name, set] of [['light', light], ['dark', dark]]) {
    for (const [a, b] of text) { assert.ok(set[a] && set[b], `${name} defines ${a}, ${b}`); assert.ok(ratio(set[a], set[b]) >= 4.5, `${name} ${a} on ${b} = ${ratio(set[a], set[b]).toFixed(2)}`); }
    for (const [a, b] of [['line', 'bg'], ['line', 'surface']]) assert.ok(ratio(set[a], set[b]) >= 3, `${name} ${a} on ${b} border`);
  }
});

test('B3 dates show the weekday, numbers sit right, units are metric', () => {
  assert.equal(fmtDate(new Date(2026, 10, 19)), 'Thu 19 Nov');
  assert.equal(fmtDate(new Date(2027, 0, 5)), 'Tue 5 Jan');
  for (const f of srcFiles) {
    const t = read(f);
    if (f !== 'src/format.js') assert.ok(!/toLocale(Date|Time)?String|toDateString|toISOString\(\)\.(slice|substr)|getFullYear\(\)/.test(t), f + ' formats a date by hand');
    assert.ok(!/\b(miles?|pounds?|lbs?|inches|feet|°F)\b/i.test(t), f + ' uses imperial units');
  }
  const css = read('style.css');
  assert.match(css, /\.num\s*\{[^}]*text-align:\s*right/, 'number cells are right-aligned');
});

test('B5 action buttons use plain verbs and no status icons', () => {
  const all = ['index.html', ...srcFiles].map(f => read(f)).join('\n');
  const labels = [...all.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map(m => m[1].replace(/<[^>]*>/g, '').trim()).filter(t => t && !t.includes('${'));
  assert.ok(labels.length >= 8, 'found buttons: ' + labels.length);
  for (const l of labels) assert.ok(/^[A-Za-z0-9 ,.'+-]+$/.test(l), `button "${l}" has a symbol`);
  assert.ok(labels.includes('Hit') && labels.includes('Bank'));
  assert.ok(!/[✓✔✗✕✖►▶●■]/.test(all.match(/<button[\s\S]*?<\/button>/g)?.join('') || ''));
});

test('service worker precaches every file the app ships', () => {
  const sw = read('sw.js');
  const listed = [...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]).filter(f => f !== './');
  const walk = d => fs.readdirSync(path.join(app, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const shipped = walk('').filter(f => f !== 'sw.js');
  assert.deepEqual(listed.sort(), shipped.sort());
});
