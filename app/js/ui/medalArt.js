import { svg } from './dom.js';

/**
 * Original medal artwork (not copies of real decorations): a striped ribbon in the
 * family's colours over a disc in the tier's metal, with the family's two-letter mark.
 */
const METALS = {
  bronze: { light: '#e3a46b', dark: '#8a5a2b', edge: '#5e3b17' },
  silver: { light: '#f1f3f6', dark: '#a5adb8', edge: '#69717c' },
  gold: { light: '#ffe08a', dark: '#c9971c', edge: '#7a5a0c' },
  locked: { light: '#c4c9d0', dark: '#8b929c', edge: '#6b7280' },
};

let gradientSeq = 0;

/**
 * @param {{name: string, mark: string, colors: string[]}} family
 * @param {'bronze'|'silver'|'gold'|null} tier null draws a locked (grey) medal
 */
export function medalSvg(family, tier, size = 44) {
  const m = METALS[tier ?? 'locked'];
  const gid = `medal-g${(gradientSeq += 1)}`;
  const [c1, c2] = tier ? family.colors : ['#8b929c', '#c4c9d0'];
  const label = tier ? `${family.name}, ${tier} medal` : `${family.name}, not earned yet`;
  return svg('svg', { class: `medal${tier ? ` ${tier}` : ' locked'}`, viewBox: '0 0 48 60', width: size, height: size * 1.25, role: 'img', 'aria-label': label },
    svg('defs', {}, svg('radialGradient', { id: gid, cx: '35%', cy: '30%', r: '75%' },
      svg('stop', { offset: '0%', 'stop-color': m.light }), svg('stop', { offset: '100%', 'stop-color': m.dark }))),
    // Ribbon: three stripes folding to a point behind the disc.
    svg('polygon', { points: '10,0 38,0 34,26 14,26', fill: c1 }),
    svg('polygon', { points: '19,0 29,0 27.6,26 20.4,26', fill: c2 }),
    svg('polygon', { points: '22.5,0 25.5,0 25.2,26 22.8,26', fill: c1 }),
    svg('circle', { cx: 24, cy: 40, r: 17, fill: `url(#${gid})`, stroke: m.edge, 'stroke-width': 1.5 }),
    svg('circle', { cx: 24, cy: 40, r: 13, fill: 'none', stroke: m.edge, 'stroke-width': 0.8, 'stroke-dasharray': '1.5 1.5' }),
    svg('text', { x: 24, y: 44, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, 'font-family': 'system-ui, sans-serif', fill: m.edge, opacity: tier ? 1 : 0.5, text: family.mark }));
}
