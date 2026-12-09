import { el, replace } from './dom.js';

export const TIPS = Object.freeze([
  { title: 'Welcome', text: 'Practice Western Pacific geography: straits, seas, islands, bases and the sea floor. Pick a mode (On map, Name it, Type it or Study), then tap Quick 10. To drill one area, zoom the map there and tap This map view.' },
  { title: 'Answering', text: 'Tap anywhere near a shape and it snaps to the closest one. For tiny targets, hold your finger down for a magnifier and lift to pick. Pinch to zoom. Need more room for text? Drag the bar under the map, or tap it to change size. Stuck? Use Hint, or I give up to see the answer.' },
  { title: 'Make it yours', text: 'Tap ☆ to save places to your own lists, then quiz just those. Use Study mode with ◀ ▶ to walk through places one by one.' },
]);

/** A few cards shown on first launch, and again from "How to use". */
export class OnboardingView {
  constructor(root, { onDone }) {
    this.root = root;
    this.onDone = onDone;
  }

  render(index = 0) {
    const tip = TIPS[index];
    const last = index === TIPS.length - 1;
    replace(this.root,
      el('div', { class: 'tip' },
        el('p', { class: 'fine', text: `${index + 1} of ${TIPS.length}` }),
        el('h2', { text: tip.title }),
        el('p', { text: tip.text })),
      el('div', { class: 'actions' },
        last ? null : el('button', { class: 'ghost', text: 'Skip', onClick: this.onDone }),
        el('button', { class: 'primary', text: last ? 'Get started' : 'Next', onClick: () => (last ? this.onDone() : this.render(index + 1)) })));
  }
}
