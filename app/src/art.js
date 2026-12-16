// All art is drawn in code: card faces, number patterns, player faces, icons.
export const MAX_NUMBER = 12;
const hue = n => ((n - 1) * 47 + 12) % 360;
const ink = n => `hsl(${hue(n)} 62% 32%)`;
const tint = n => `hsl(${hue(n)} 75% 86%)`;
const S = n => `fill="${ink(n)}" stroke="${ink(n)}"`;   // pattern ink; shape does the work, colour only helps

// One tile each, 12 x 12. Shapes differ so no number is told apart by colour alone.
export const PATTERNS = {
  1: `<path d="M-2 14L14 -2M-2 8L8 -2M4 14L14 4" stroke="${ink(1)}" stroke-width="2.4" fill="none"/>`,
  2: `<circle cx="6" cy="6" r="2.6" ${S(2)}/>`,
  3: `<rect x="0" y="0" width="6" height="6" ${S(3)}/><rect x="6" y="6" width="6" height="6" ${S(3)}/>`,
  4: `<rect x="0" y="1" width="12" height="3.4" ${S(4)}/>`,
  5: `<rect x="1" y="0" width="3.4" height="12" ${S(5)}/>`,
  6: `<path d="M0 9L3 3L6 9L9 3L12 9" stroke="${ink(6)}" stroke-width="2" fill="none"/>`,
  7: `<path d="M6 2V10M2 6H10" stroke="${ink(7)}" stroke-width="2.4" fill="none"/>`,
  8: `<circle cx="6" cy="6" r="4" stroke="${ink(8)}" stroke-width="2" fill="none"/>`,
  9: `<path d="M6 0.5L11.5 6L6 11.5L0.5 6Z" ${S(9)}/>`,
  10: `<path d="M6 1L11 10H1Z" ${S(10)}/>`,
  11: `<path d="M0 6Q3 0 6 6T12 6" stroke="${ink(11)}" stroke-width="2.2" fill="none"/>`,
  12: `<path d="M2 2L10 10M10 2L2 10" stroke="${ink(12)}" stroke-width="2.4" fill="none"/>`,
};
const MODPAT = `<path d="M6 0L7.6 4.4L12 6L7.6 7.6L6 12L4.4 7.6L0 6L4.4 4.4Z" fill="#7a5a00"/>`;
const ACTPAT = `<rect x="0" y="0" width="6" height="6" fill="#2b2f6b"/><rect x="6" y="6" width="6" height="6" fill="#2b2f6b"/>`;

export function patternDefs() {
  const tile = (id, body) => `<pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse">${body}</pattern>`;
  let out = '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>';
  for (let n = 1; n <= MAX_NUMBER; n++) out += tile('pat-' + n, PATTERNS[n]);
  out += tile('pat-mod', MODPAT) + tile('pat-act', ACTPAT);
  return out + '</defs></svg>';
}

const FRAME = (fill, pat) => `<rect x="2" y="2" width="96" height="136" rx="10" fill="${fill}" stroke="#1b1b1f" stroke-width="2.5"/><rect x="2" y="2" width="96" height="136" rx="10" fill="url(#${pat})" opacity=".75"/>`;
const PANEL = '<rect x="14" y="14" width="72" height="112" rx="8" fill="#fffdf7" stroke="#1b1b1f" stroke-width="2"/>';
const wrap = (label, body, cls = '') => `<svg class="card ${cls}" viewBox="0 0 100 140" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
const NUM = (t, size = 54) => `<text x="50" y="86" text-anchor="middle" font-family="system-ui,Arial,sans-serif" font-weight="800" font-size="${size}" fill="#1b1b1f">${t}</text>`;

export function numberCard(n) {
  const corner = `<text x="21" y="31" font-family="system-ui,Arial,sans-serif" font-weight="800" font-size="15" fill="#1b1b1f">${n}</text><text x="79" y="121" text-anchor="end" font-family="system-ui,Arial,sans-serif" font-weight="800" font-size="15" fill="#1b1b1f">${n}</text>`;
  return wrap('Number ' + n, FRAME(tint(n), 'pat-' + n).replace('opacity=".75"', 'opacity=".9"') + PANEL + corner + NUM(n, n > 9 ? 44 : 56), 'num');
}
export function modCard(mod, n) {
  const t = mod === 'x2' ? 'x2' : '+' + n;
  const word = mod === 'x2' ? 'DOUBLE' : 'BONUS';
  return wrap(mod === 'x2' ? 'Double the number sum' : `Plus ${n}`, FRAME('#fbe7a6', 'pat-mod') + PANEL + NUM(t, 46) + `<text x="50" y="112" text-anchor="middle" font-family="system-ui,Arial,sans-serif" font-weight="700" font-size="11" letter-spacing="1" fill="#1b1b1f">${word}</text>`, 'mod');
}
const ICON = {
  lock: '<rect x="33" y="52" width="34" height="28" rx="5" fill="#1b1b1f"/><path d="M39 52V44a11 11 0 0 1 22 0V52" fill="none" stroke="#1b1b1f" stroke-width="6"/><circle cx="50" cy="66" r="4" fill="#fffdf7"/>',
  triple: '<g fill="#1b1b1f"><path d="M26 74L50 52L74 74L66 74L50 60L34 74Z"/><path d="M26 62L50 40L74 62L66 62L50 48L34 62Z"/><path d="M26 50L50 28L74 50L66 50L50 36L34 50Z"/></g>',
  shield: '<path d="M50 30L72 38V60C72 74 62 82 50 88C38 82 28 74 28 60V38Z" fill="#1b1b1f"/><path d="M50 40L63 45V60C63 69 57 74 50 78Z" fill="#fffdf7"/>',
};
const ACTCOL = { lock: '#f2b8b0', triple: '#bcd0f5', shield: '#bfe8c8' };
export function actionCard(act) {
  return wrap({ lock: 'Lock', triple: 'Triple', shield: 'Shield' }[act], FRAME(ACTCOL[act], 'pat-act') + PANEL + ICON[act] + `<text x="50" y="112" text-anchor="middle" font-family="system-ui,Arial,sans-serif" font-weight="800" font-size="13" letter-spacing="1" fill="#1b1b1f">${act.toUpperCase()}</text>`, 'act');
}
export function cardArt(c) {
  if (c.kind === 'num') return numberCard(c.n);
  if (c.kind === 'mod') return modCard(c.mod, c.n);
  return actionCard(c.act);
}
export const cardBack = () => wrap('Face-down card', `<rect x="2" y="2" width="96" height="136" rx="10" fill="#27306b" stroke="#1b1b1f" stroke-width="2.5"/><rect x="2" y="2" width="96" height="136" rx="10" fill="url(#pat-act)" opacity=".5"/><rect x="14" y="14" width="72" height="112" rx="8" fill="none" stroke="#fffdf7" stroke-width="3"/><text x="50" y="80" text-anchor="middle" font-family="system-ui,Arial,sans-serif" font-weight="800" font-size="26" fill="#fffdf7">B/B</text>`, 'back');

// ---- faces: three computer styles, each with its own look; the human gets a plain smile
const SKIN = ['#f1c9a5', '#d9a679', '#a9704a', '#f6d7bd', '#8a5a3c'];
export function face(style, seat = 0) {
  const skin = SKIN[seat % SKIN.length];
  const head = `<circle cx="32" cy="34" r="22" fill="${skin}" stroke="#1b1b1f" stroke-width="2.5"/>`;
  const parts = {
    cautious: `<path d="M12 28Q32 -2 52 28Z" fill="#3b6fb6" stroke="#1b1b1f" stroke-width="2.5"/>` +
      `<circle cx="24" cy="35" r="6" fill="#fff" stroke="#1b1b1f" stroke-width="2"/><circle cx="40" cy="35" r="6" fill="#fff" stroke="#1b1b1f" stroke-width="2"/><path d="M30 35H34" stroke="#1b1b1f" stroke-width="2"/><circle cx="24" cy="36" r="2" fill="#1b1b1f"/><circle cx="40" cy="36" r="2" fill="#1b1b1f"/>` +
      `<path d="M25 48Q32 44 39 48" fill="none" stroke="#1b1b1f" stroke-width="2.5" stroke-linecap="round"/>`,
    gambler: `<path d="M12 26L32 8L52 26Z" fill="#2f8f4e" stroke="#1b1b1f" stroke-width="2.5"/><rect x="10" y="25" width="44" height="5" rx="2" fill="#1f6b38" stroke="#1b1b1f" stroke-width="2"/>` +
      `<rect x="16" y="33" width="14" height="8" rx="3" fill="#1b1b1f"/><rect x="34" y="33" width="14" height="8" rx="3" fill="#1b1b1f"/><path d="M30 36H34" stroke="#1b1b1f" stroke-width="2.5"/>` +
      `<path d="M21 46Q32 58 43 46Z" fill="#fff" stroke="#1b1b1f" stroke-width="2.5" stroke-linejoin="round"/>`,
    odds: `<path d="M11 30Q12 10 32 10Q52 10 53 30Q44 20 32 20Q20 20 11 30Z" fill="#6a3d9a" stroke="#1b1b1f" stroke-width="2.5"/>` +
      `<circle cx="24" cy="35" r="2.6" fill="#1b1b1f"/><circle cx="41" cy="35" r="7" fill="#fff" stroke="#c28a00" stroke-width="2.5"/><circle cx="41" cy="35" r="2.6" fill="#1b1b1f"/><path d="M41 42Q44 52 40 58" fill="none" stroke="#c28a00" stroke-width="1.6"/>` +
      `<path d="M25 48H39" stroke="#1b1b1f" stroke-width="2.5" stroke-linecap="round"/>`,
    you: `<circle cx="24" cy="35" r="2.6" fill="#1b1b1f"/><circle cx="40" cy="35" r="2.6" fill="#1b1b1f"/><path d="M23 45Q32 54 41 45" fill="none" stroke="#1b1b1f" stroke-width="2.5" stroke-linecap="round"/><path d="M11 28Q32 4 53 28Q40 18 32 18Q24 18 11 28Z" fill="#c2410c" stroke="#1b1b1f" stroke-width="2.5"/>`,
  };
  return `<svg class="face" viewBox="0 0 64 64" role="img" aria-label="${style === 'you' ? 'Human' : style} player" xmlns="http://www.w3.org/2000/svg">${head}${parts[style]}</svg>`;
}

export function appIcon(size = 512) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512"><rect width="512" height="512" fill="#27306b"/><rect x="96" y="70" width="190" height="270" rx="26" transform="rotate(-12 191 205)" fill="#fbe7a6" stroke="#1b1b1f" stroke-width="10"/><g transform="rotate(10 320 300)"><rect x="200" y="140" width="210" height="300" rx="28" fill="#fffdf7" stroke="#1b1b1f" stroke-width="10"/><rect x="214" y="154" width="182" height="272" rx="20" fill="#bcd0f5"/><text x="305" y="340" text-anchor="middle" font-family="system-ui,Arial,sans-serif" font-weight="800" font-size="190" fill="#1b1b1f">7</text></g></svg>`;
}
