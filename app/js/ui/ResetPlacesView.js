import { el, replace } from './dom.js';
import { RESET_LEVELS } from '../quiz/learningPath.js';
import { resetCandidates } from '../quiz/progressReport.js';
import { pathPips } from './pathPips.js';

/**
 * "Reset places": pick started places and send them back to an earlier point on the learning
 * path, e.g. places mastered under the old rules (Stephen, 12-20). Never moves a place up.
 */
export class ResetPlacesView {
  /**
   * @param {HTMLElement} root
   * @param {object} deps
   * @param {object} deps.repo LocationRepository
   * @param {import('../storage/ProgressStore.js').ProgressStore} deps.progress
   * @param {(moved: number) => void} [deps.onReset] after places moved (re-rank, sync standings)
   * @param {(msg: string) => boolean} [deps.confirm]
   */
  constructor(root, { repo, progress, onReset = () => {}, confirm = (m) => globalThis.confirm?.(m) }) {
    Object.assign(this, { root, repo, progress, onReset, confirm });
  }

  /** @param {() => void} onBack */
  render(onBack, note = null) {
    this.onBack = onBack;
    this.rows = resetCandidates(this.repo.locations, this.progress);
    this.picked = new Set();
    const old = this.rows.filter((r) => r.carriedOver);
    this.level = el('select', { name: 'reset-level', 'aria-label': 'Reset to' },
      RESET_LEVELS.map((l) => el('option', { value: l.id, text: l.label, selected: l.id === 'find-type-1' })));
    this.filter = el('input', { type: 'search', name: 'reset-filter', placeholder: 'Filter by name', 'aria-label': 'Filter places by name',
      autocomplete: 'off', onInput: () => this.applyFilter() });
    this.applyButton = el('button', { type: 'button', class: 'primary', onClick: () => this.apply() });
    this.list = el('ul', { class: 'reset-list' }, this.rows.map((r) => this.row(r)));
    replace(this.root,
      el('h2', { text: 'Reset places' }),
      note ? el('p', { class: 'ok', role: 'status', text: note }) : null,
      el('p', { class: 'fine', text: 'Send places back to an earlier point on the learning path, for example places mastered under the old rules. A reset place is due right away. Places only ever move back, never up. Your rank follows your progress, so it may go down.' }),
      this.rows.length ? [
        el('label', { class: 'row reset-level' }, el('span', { text: 'Reset to' }), this.level),
        el('div', { class: 'reset-tools' },
          old.length ? el('button', { type: 'button', class: 'ghost small', text: `Select old-rule places (${old.length})`, onClick: () => this.select(old) }) : null,
          el('button', { type: 'button', class: 'ghost small', text: 'Clear', onClick: () => this.select([]) })),
        old.length ? el('p', { class: 'fine', text: '"Old rules" marks a place mastered before the learning path: fewer than 5 right answers in Find it or Type it.' }) : null,
        this.filter,
        this.list,
      ] : el('p', { text: 'No places started yet, so there is nothing to reset.' }),
      el('div', { class: 'actions' },
        this.rows.length ? this.applyButton : null,
        el('button', { class: 'ghost', text: 'Back', onClick: () => this.onBack() })),
      this.anySeen() ? el('section', { class: 'start-over' },
        el('h3', { text: 'Start over' }),
        el('p', { class: 'fine', text: 'Send every place back to New. Best scores, medals and lists are kept.' }),
        el('button', { type: 'button', class: 'ghost small danger', text: 'Reset everything', onClick: () => this.resetAll() })) : null);
    this.update();
  }

  /** True once any place has history (seen, even if not yet a step along the path). */
  anySeen() {
    return this.repo.locations.some((l) => this.progress.get(l.id));
  }

  /** Every place back to New, after a confirm. Rank follows, so the standings are told (onReset). */
  resetAll() {
    if (!this.confirm('Reset all your progress? Every place goes back to New and Smart review starts over. Best scores, medals and lists are kept.')) return;
    const count = this.repo.locations.filter((l) => this.progress.get(l.id)).length;
    this.progress.reset();
    this.onReset?.(count);
    this.render(this.onBack, 'All progress reset. Every place is back to New.');
  }

  row(r) {
    const box = el('input', { type: 'checkbox', value: r.loc.id, onChange: () => this.toggle(r.loc.id, box.checked) });
    return el('li', { 'data-name': r.loc.name.toLowerCase() },
      el('label', { class: 'row' }, box,
        el('span', { class: 'reset-name', text: r.loc.name }),
        r.carriedOver ? el('span', { class: 'reset-tag', text: 'Old rules' }) : r.mastered ? el('span', { class: 'reset-tag ok', text: 'Mastered' }) : null),
      pathPips(r.p, { now: this.progress.now() }));
  }

  toggle(id, on) {
    if (on) this.picked.add(id); else this.picked.delete(id);
    this.update();
  }

  /** Ticks exactly these rows. */
  select(rows) {
    this.picked = new Set(rows.map((r) => r.loc.id));
    for (const box of this.list.querySelectorAll('input[type=checkbox]')) box.checked = this.picked.has(box.value);
    this.update();
  }

  applyFilter() {
    const q = this.filter.value.trim().toLowerCase();
    for (const li of this.list.children) li.hidden = !!q && !li.dataset.name.includes(q);
  }

  update() {
    const n = this.picked.size;
    this.applyButton.textContent = n ? `Reset ${n} place${n === 1 ? '' : 's'}` : 'Reset places';
    this.applyButton.disabled = !n;
  }

  apply() {
    const n = this.picked.size;
    if (!n) return;
    const level = RESET_LEVELS.find((l) => l.id === this.level.value);
    if (!this.confirm(`Send ${n} place${n === 1 ? '' : 's'} back to ${level.label}? This can't be undone, and your rank may go down.`)) return;
    const moved = this.progress.resetPlaces([...this.picked], level.id);
    this.onReset(moved);
    const already = n - moved;
    this.render(this.onBack, `${moved} place${moved === 1 ? '' : 's'} sent back to ${level.label}.${already ? ` ${already} already at or below that level, left as is.` : ''}`);
  }
}
