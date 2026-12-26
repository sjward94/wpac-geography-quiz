import { svg } from './dom.js';

/**
 * Small line icons, drawn for this app (no icon font, no emoji). They use currentColor, so they
 * follow the text color in light and dark themes, and are hidden from screen readers: the button
 * label says what they mean.
 */
const LINE = { fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };

const DRAW = {
  // Rising bars on a baseline.
  progress: () => [svg('path', { d: 'M3 20h18M6 20v-6M12 20V8M18 20V4', ...LINE })],
  // An outlined star, like "Save to a list".
  lists: () => [svg('path', { d: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z', ...LINE })],
  // Two sliders.
  settings: () => [
    svg('path', { d: 'M4 7h9M18 7h2M4 17h3M12 17h8', ...LINE }),
    svg('circle', { cx: 15.5, cy: 7, r: 2.5, ...LINE }),
    svg('circle', { cx: 9.5, cy: 17, r: 2.5, ...LINE }),
  ],
};

/** @param {'progress'|'lists'|'settings'} name */
export function icon(name, size = 22) {
  return svg('svg', { class: `icon icon-${name}`, viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', focusable: 'false' }, DRAW[name]());
}

/** The app's compass mark (same drawing as icons/icon.svg), for the menu title. */
export function appMark(size = 32) {
  return svg('svg', { class: 'app-mark', viewBox: '0 0 512 512', width: size, height: size, 'aria-hidden': 'true', focusable: 'false' },
    svg('rect', { width: 512, height: 512, rx: 96, fill: '#14213d' }),
    svg('circle', { cx: 256, cy: 256, r: 170, fill: 'none', stroke: '#4cc9f0', 'stroke-width': 18 }),
    svg('path', { d: 'M256 86v340M86 256h340', stroke: '#4cc9f0', 'stroke-width': 10, opacity: 0.5 }),
    svg('path', { d: 'M256 130l38 126-38 126-38-126z', fill: '#ffd166' }));
}
