import { el } from './dom.js';

/**
 * A labelled whole number with − and + buttons that can also be typed over.
 * @param {{name: string, label: string, value: number, max: number, onChange: () => void}} opts
 */
export function stepper({ name, label, value, max, onChange }) {
  const input = el('input', { type: 'number', name, value: String(value), min: '0', max: String(max), step: '1', inputmode: 'numeric', 'aria-label': `${label} questions`,
    onInput: onChange, onFocus: () => input.select?.(), onChange: () => { input.value = String(readCount(input, max)); onChange(); } });
  const step = (by) => { input.value = String(Math.min(max, Math.max(0, readCount(input, max) + by))); onChange(); };
  return el('div', { class: 'stepper' },
    el('span', { class: 'stepper-label', text: label }),
    el('button', { type: 'button', text: '−', 'aria-label': `Fewer ${label} questions`, onClick: () => step(-1) }),
    input,
    el('button', { type: 'button', text: '+', 'aria-label': `More ${label} questions`, onClick: () => step(1) }));
}

/** The number typed, as a whole number from 0 to max. */
export function readCount(input, max) {
  const n = Math.floor(Number(input.value));
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
}
