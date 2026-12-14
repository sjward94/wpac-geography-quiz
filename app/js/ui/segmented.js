import { el } from './dom.js';

/**
 * A row of joined radio buttons ("Study | Cards | Name it"), one always picked.
 * Options may carry `ariaLabel` when the visible label is short (e.g. "3" for "Level 3, Proficient"),
 * a `badge` (e.g. "5" due, or "🔒") shown in the corner, and a `color` used when picked.
 * @param {{name: string, label: string, options: {id: string, label: string, ariaLabel?: string, badge?: string|null, color?: string}[], current: string, onChange: (id: string) => void}} opts
 */
export function segmented({ name, label, options, current, onChange }) {
  return el('div', { class: 'mode-switch', role: 'radiogroup', 'aria-label': label },
    options.map((o) => el('label', { style: o.color ? { '--mode': o.color } : null },
      el('input', { type: 'radio', name, value: o.id, checked: o.id === current, 'aria-label': o.ariaLabel, onChange: () => onChange(o.id) }),
      el('span', {}, o.label, o.badge ? el('b', { class: 'badge', 'aria-hidden': 'true', text: o.badge }) : null))));
}
