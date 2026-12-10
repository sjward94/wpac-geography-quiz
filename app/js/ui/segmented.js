import { el } from './dom.js';

/**
 * A row of joined radio buttons ("On map | Name it | Study"), one always picked.
 * Options may carry `ariaLabel` when the visible label is short (e.g. "3" for "Level 3, Proficient").
 * @param {{name: string, label: string, options: {id: string, label: string, ariaLabel?: string}[], current: string, onChange: (id: string) => void}} opts
 */
export function segmented({ name, label, options, current, onChange }) {
  return el('div', { class: 'mode-switch', role: 'radiogroup', 'aria-label': label },
    options.map((o) => el('label', {},
      el('input', { type: 'radio', name, value: o.id, checked: o.id === current, 'aria-label': o.ariaLabel, onChange: () => onChange(o.id) }),
      el('span', { text: o.label }))));
}
