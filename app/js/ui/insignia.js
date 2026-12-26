import { svg } from './dom.js';

/**
 * Simplified US Navy collar insignia for each rank, drawn as SVG so they work
 * offline and stay crisp at any size. Stylised drawings, checked against Navy
 * Uniform Regulations ch. 4 (4103, 4104, 4212, 4227):
 * - E-1 wears no insignia; E-2 and E-3 wear two and three diagonal silver stripes.
 * - E-4 to E-6: pewter/silver eagle perched over 1-3 chevrons (Navy chevrons point down).
 * - Chiefs: gold fouled anchor with silver "USN" on the shank; 1 or 2 silver stars above for SCPO, MCPO.
 * - ENS gold bar, LTJG silver bar, LT two silver bars, LCDR gold oak leaf, CDR silver oak leaf,
 *   CAPT silver eagle, flag officers 1-4 silver stars, Fleet Admiral 5 stars in a pentagon.
 */

const GOLD = { fill: '#e0b23a', stroke: '#7a5a0c' };
const SILVER = { fill: '#d7dce3', stroke: '#6b7480' };
const PEWTER = { fill: '#bcc3cc', stroke: '#5c6470' };
const BG = '#14213d';

const metal = (m, extra = {}) => ({ fill: m.fill, stroke: m.stroke, 'stroke-width': 0.8, 'stroke-linejoin': 'round', ...extra });

/** Five-pointed star centred on (cx, cy). */
function star(cx, cy, r, m = SILVER) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.42 : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return svg('polygon', { points: pts.join(' '), ...metal(m) });
}

/** Stars in a row (or Fleet Admiral's pentagon) for flag officers. */
function stars(n) {
  if (n === 5) {
    return Array.from({ length: 5 }, (_, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      return star(24 + 12 * Math.cos(a), 25 + 12 * Math.sin(a), 6.5);
    });
  }
  const r = [0, 10, 8, 7, 5.2][n];
  const gap = [0, 0, 15, 13, 10.2][n]; // collar stars are joined point to point
  const x0 = 24 - ((n - 1) * gap) / 2;
  return Array.from({ length: n }, (_, i) => star(x0 + i * gap, 24, r));
}

/** Diagonal silver stripes for Seaman Apprentice and Seaman. */
function stripes(n) {
  const x0 = 24 - (n - 1) * 5;
  return Array.from({ length: n }, (_, i) => {
    const x = x0 + i * 10;
    return svg('polygon', { points: `${x - 6},36 ${x - 1},36 ${x + 6},12 ${x + 1},12`, ...metal(SILVER) });
  });
}

/** Navy chevrons point down. */
function chevrons(n, top) {
  return Array.from({ length: n }, (_, i) => {
    const y = top + i * 5;
    return svg('path', { d: `M11 ${y} L24 ${y + 6} L37 ${y}`, fill: 'none', stroke: PEWTER.fill, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  });
}

/** A stylised eagle with raised wings, centred at (cx, cy) and scaled by s. */
function eagle(cx, cy, s, m) {
  const wing = (dir) => {
    const p = [[1, 2], [5, -3], [12, -10], [15, -9], [14, -5], [16, -4], [13, -1], [15, 1], [10, 2], [11, 4], [4, 5]];
    return p.map(([x, y]) => `${(cx + dir * x * s).toFixed(2)},${(cy + y * s).toFixed(2)}`).join(' ');
  };
  return [
    svg('polygon', { points: wing(-1), ...metal(m) }),
    svg('polygon', { points: wing(1), ...metal(m) }),
    svg('ellipse', { cx, cy: cy + 3 * s, rx: 3.6 * s, ry: 6 * s, ...metal(m) }),
    svg('circle', { cx: cx - 1 * s, cy: cy - 4.5 * s, r: 2.6 * s, ...metal(m) }),
    svg('polygon', { points: `${cx - 3.4 * s},${cy - 5 * s} ${cx - 6 * s},${cy - 4 * s} ${cx - 3.2 * s},${cy - 3.4 * s}`, ...metal(m) }),
    svg('polygon', { points: `${cx - 3 * s},${cy + 8 * s} ${cx + 3 * s},${cy + 8 * s} ${cx},${cy + 12 * s}`, ...metal(m) }),
  ];
}

/** Fouled anchor with "USN" for chief petty officers, moved down to make room for stars. */
function anchor(dy = 0) {
  return svg('g', { transform: `translate(0 ${dy})` },
    svg('circle', { cx: 24, cy: 9, r: 2.6, fill: 'none', stroke: GOLD.fill, 'stroke-width': 1.6 }),
    svg('rect', { x: 14, y: 12, width: 20, height: 3, rx: 1.5, ...metal(GOLD) }),
    svg('rect', { x: 22.5, y: 12, width: 3, height: 26, ...metal(GOLD) }),
    svg('path', { d: 'M11 31 Q24 45 37 31', fill: 'none', stroke: GOLD.fill, 'stroke-width': 3, 'stroke-linecap': 'round' }),
    svg('polygon', { points: '8,28 14,31 10,34', ...metal(GOLD) }),
    svg('polygon', { points: '40,28 34,31 38,34', ...metal(GOLD) }),
    svg('path', { d: 'M25 10 C34 14 14 20 24 25 C32 29 18 33 26 38', fill: 'none', stroke: GOLD.stroke, 'stroke-width': 0.9 }),
    svg('text', { x: 24, y: 26, 'text-anchor': 'middle', 'font-size': 6.5, 'font-weight': 700, 'font-family': 'sans-serif', fill: SILVER.fill, stroke: '#3b4250', 'stroke-width': 0.4, text: 'USN' }));
}

function bars(n, m) {
  const w = 7;
  const gap = 4;
  const x0 = 24 - (n * w + (n - 1) * gap) / 2;
  const out = Array.from({ length: n }, (_, i) => svg('rect', { x: x0 + i * (w + gap), y: 10, width: w, height: 28, rx: 1.2, ...metal(m) }));
  // Lieutenant's two bars are joined by short links ("railroad tracks").
  if (n === 2) out.unshift(...[13, 33].map((y) => svg('rect', { x: x0 + w - 1, y, width: gap + 2, height: 2, ...metal(m) })));
  return out;
}

/** Oak leaf (lieutenant commander gold, commander silver). */
function oakLeaf(m) {
  const left = [];
  const right = [];
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const y = 7 + t * 30;
    const w = 13 * Math.sin(Math.PI * Math.min(1, t * 1.1)) ** 0.8 * (1 + 0.25 * Math.sin(t * Math.PI * 7));
    left.push(`${(24 - w).toFixed(2)},${y.toFixed(2)}`);
    right.unshift(`${(24 + w).toFixed(2)},${y.toFixed(2)}`);
  }
  return [
    svg('polygon', { points: [...left, ...right].join(' '), ...metal(m) }),
    svg('path', { d: 'M24 9 L24 42', stroke: m.stroke, 'stroke-width': 1.2, fill: 'none' }),
    svg('path', { d: 'M24 16 L17 13 M24 22 L15 19 M24 28 L16 26 M24 16 L31 13 M24 22 L33 19 M24 28 L32 26', stroke: m.stroke, 'stroke-width': 0.7, fill: 'none' }),
  ];
}

const DRAW = {
  // E-1 wears no insignia: a dashed ring with the pay grade, so the badge reads as "none yet", not as a missing image.
  SR: () => [
    svg('circle', { cx: 24, cy: 24, r: 17, fill: 'none', stroke: '#8a94a3', 'stroke-width': 1.2, 'stroke-dasharray': '2 3' }),
    svg('text', { x: 24, y: 28.5, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#c3cad4', 'font-family': 'system-ui, sans-serif', text: 'E-1' }),
  ],
  SA: () => stripes(2), SN: () => stripes(3),
  PO3: () => [...eagle(24, 19, 0.85, PEWTER), ...chevrons(1, 32)],
  PO2: () => [...eagle(24, 17, 0.75, PEWTER), ...chevrons(2, 29)],
  PO1: () => [...eagle(24, 15, 0.7, PEWTER), ...chevrons(3, 26)],
  CPO: () => [anchor()],
  SCPO: () => [svg('g', { transform: 'translate(24 27) scale(0.74) translate(-24 -22)' }, anchor()), star(24, 8, 4.2)],
  MCPO: () => [svg('g', { transform: 'translate(24 27) scale(0.74) translate(-24 -22)' }, anchor()), star(18, 8.5, 4.2), star(30, 8.5, 4.2)],
  ENS: () => bars(1, GOLD), LTJG: () => bars(1, SILVER), LT: () => bars(2, SILVER),
  LCDR: () => oakLeaf(GOLD), CDR: () => oakLeaf(SILVER),
  CAPT: () => eagle(24, 22, 1.05, SILVER),
  RDML: () => stars(1), RADM: () => stars(2), VADM: () => stars(3), ADM: () => stars(4), FADM: () => stars(5),
};

/** Insignia for a rank (from RANKS), as an SVG element labelled for screen readers. */
export function insigniaSvg(rank, size = 40) {
  const draw = DRAW[rank.abbr] ?? (() => []);
  return svg('svg', { class: 'insignia', viewBox: '0 0 48 48', width: size, height: size, role: 'img', 'aria-label': rank.abbr === 'SR' ? `${rank.name}: no insignia` : `${rank.name} insignia` },
    svg('title', { text: rank.abbr === 'SR' ? 'SR Seaman Recruit (E-1 wears no insignia)' : `${rank.abbr} ${rank.name}` }),
    svg('circle', { cx: 24, cy: 24, r: 23, fill: BG }),
    draw());
}

export const INSIGNIA_ABBRS = Object.freeze(Object.keys(DRAW));
