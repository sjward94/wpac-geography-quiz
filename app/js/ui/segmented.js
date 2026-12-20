import { el, svg } from './dom.js';

/** A small padlock for modes not open yet: quieter than the word "locked". The option's aria-label says it in words. */
function lockIcon() {
  return svg('svg', { viewBox: '0 0 12 14', width: 10, height: 12, 'aria-hidden': 'true', focusable: 'false' },
    svg('path', { d: 'M3.5 6V4a2.5 2.5 0 0 1 5 0v2', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6 }),
    svg('rect', { x: 1.5, y: 6, width: 9, height: 7, rx: 1.5, fill: 'currentColor' }));
}

/**
 * A row of joined radio buttons ("Study | Cards | Name it"), one always picked.
 * Options may carry `ariaLabel` when the visible label is short (e.g. "3" for "Level 3, Proficient"),
 * a `badge` (e.g. "5" due, or "locked", drawn as a padlock) shown in the corner, and a `color` used when picked.
 * @param {{name: string, label: string, options: {id: string, label: string, ariaLabel?: string, badge?: string|null, color?: string}[], current: string, onChange: (id: string) => void}} opts
 */
export function segmented({ name, label, options, current, onChange }) {
  // When any option has a badge, give every option a badge slot so the labels line up.
  const badges = options.some((o) => o.badge);
  return el('div', { class: `mode-switch${badges ? ' has-badges' : ''}`, role: 'radiogroup', 'aria-label': label },
    options.map((o) => el('label', { style: o.color ? { '--mode': o.color } : null },
      el('input', { type: 'radio', name, value: o.id, checked: o.id === current, 'aria-label': o.ariaLabel, onChange: () => onChange(o.id) }),
      el('span', {}, o.label, badges ? (o.badge === 'locked'
        ? el('b', { class: 'badge lock', 'aria-hidden': 'true', 'data-badge': 'locked' }, lockIcon())
        : el('b', { class: `badge${o.badge ? '' : ' empty'}`, 'aria-hidden': 'true', text: o.badge || '0' })) : null))));
}
