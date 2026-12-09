import { el, replace } from './dom.js';
import { CATEGORIES } from '../data/categories.js';
import { MODES } from '../quiz/QuestionGenerator.js';
import { feedbackLink, FEEDBACK_CONFIG } from '../feedback.js';
import { listCategory } from '../storage/ListsStore.js';
import { CARDS } from '../modes/CardsMode.js';

export const STUDY = 'study';

const MODE_OPTIONS = [
  { id: MODES.MAP_CLICK, label: 'Find it on the map' },
  { id: MODES.MULTIPLE_CHOICE, label: 'Name the highlighted place' },
  { id: MODES.TYPE_NAME, label: 'Type the name (other names and ICAO codes count)' },
  { id: CARDS, label: 'Flashcards (map first, then flip for the name)' },
  { id: STUDY, label: 'Study (tap to learn)' },
];
/** Short labels for the mode switch above the quick-start buttons. */
export const QUICK_MODES = Object.freeze([
  { id: MODES.MAP_CLICK, label: 'On map' },
  { id: MODES.MULTIPLE_CHOICE, label: 'Name it' },
  { id: MODES.TYPE_NAME, label: 'Type it' },
  { id: CARDS, label: 'Cards' },
  { id: STUDY, label: 'Study' },
]);
const COUNT_OPTIONS = [10, 20, 0]; // 0 = all
const TIMER_OPTIONS = [0, 2, 5]; // minutes, 0 = off
const DIFFICULTY_OPTIONS = [[1, 'Basic'], [2, 'Basic + Intermediate'], [3, 'All levels']];
const REGION_OPTIONS = [['both', 'Whole area'], ['nwpac', 'NW Pacific'], ['wpac', 'W Pacific'], ['view', 'What the map shows now']];

const ALL = CATEGORIES.map((c) => c.id);
const BASES = ALL.filter((id) => id.startsWith('base_'));

/** One-tap rounds at the top of the menu, so a new user can start without reading options. */
export const PRESETS = Object.freeze([
  { label: 'Smart review', smart: true, hint: 'What you need most, new places first',
    config: { categories: ALL, mode: MODES.MAP_CLICK, count: 10, timerMin: 0, maxDifficulty: 3, region: 'both', smart: true } },
  { label: 'Quick 10', hint: 'Everything, Basic + Intermediate',
    config: { categories: ALL, mode: MODES.MAP_CLICK, count: 10, timerMin: 0, maxDifficulty: 2, region: 'both' } },
  { label: 'Naval bases', hint: 'US, Chinese, Russian, allied',
    config: { categories: BASES, mode: MODES.MAP_CLICK, count: 10, timerMin: 0, maxDifficulty: 3, region: 'both' } },
  { label: 'Straits & seas', hint: 'Chokepoints and waters',
    config: { categories: ['strait', 'sea'], mode: MODES.MAP_CLICK, count: 10, timerMin: 0, maxDifficulty: 3, region: 'both' } },
  { label: 'This map view', hint: 'Zoom the map to an area first, then tap',
    config: { categories: ALL, mode: MODES.MAP_CLICK, count: 10, timerMin: 0, maxDifficulty: 3, region: 'view' } },
]);

/** Start screen: quick-start presets, then a "Custom round" with every option. */
export class MenuView {
  /**
   * @param {HTMLElement} root
   * @param {object} deps
   */
  constructor(root, { available, bestFor, onStart, onShare, onWhatsNew, versionText = '', lists = null, onManageLists, onHowTo, settings = null, reviewStatus = null, daily = null, onDaily, onProgress, onBlitz = null, blitzBest = () => 0, onTransit = null, onLeaderboard = null }) {
    Object.assign(this, { root, available, bestFor, onStart, onShare, onWhatsNew, versionText, lists, onManageLists, onHowTo, settings, reviewStatus, daily, onDaily, onProgress, onBlitz, blitzBest, onTransit, onLeaderboard });
  }

  render(prev = {}) {
    this.form = this.customForm(prev);
    const custom = el('details', { class: 'custom', open: prev.custom === true },
      el('summary', { text: 'Custom round' }), this.form);
    replace(this.root,
      el('h1', { text: 'Western Pacific Geography' }),
      this.daily ? this.dailyButton() : null,
      this.challenges(),
      this.quickModeSwitch(),
      el('div', { class: 'presets' }, PRESETS.filter((p) => !p.smart || this.reviewStatus).map((p) => el('button', {
        type: 'button', class: `preset${p.smart ? ' smart' : ''}`, onClick: () => this.onStart({ ...p.config, mode: this.quickMode, preset: p.label }),
      }, el('strong', { text: p.label }), el('span', { text: p.smart ? this.reviewHint(p.hint) : p.hint })))),
      custom,
      el('div', { class: 'actions start' },
        this.onProgress ? el('button', { type: 'button', class: 'ghost small', text: '📈 Progress', onClick: () => this.onProgress() }) : null,
        this.onLeaderboard ? el('button', { type: 'button', class: 'ghost small', text: '🏅 Leaderboard', onClick: () => this.onLeaderboard() }) : null,
        this.lists ? el('button', { type: 'button', class: 'ghost small', text: '★ My lists…', onClick: () => this.onManageLists?.() }) : null,
        this.onShare ? el('button', { type: 'button', class: 'ghost small', text: 'Share & install', onClick: this.onShare }) : null,
        this.onHowTo ? el('button', { type: 'button', class: 'ghost small', text: 'How to use', onClick: this.onHowTo }) : null,
        this.settings ? this.largeTextToggle() : null,
        this.settings ? this.effectsToggle() : null,
        this.settings ? this.themeToggle() : null),
      el('p', { class: 'fine' }, 'Unclassified. Built from public sources only. ',
        feedbackLink('Send feedback', { type: FEEDBACK_CONFIG.types.other })),
      this.offlineBadge = el('p', { class: 'offline-badge', 'aria-live': 'polite' }),
      this.versionText
        ? el('p', { class: 'fine version' }, this.versionText, ' · ',
          el('a', { href: '#', class: 'feedback-link', text: "What's new", onClick: (e) => { e.preventDefault(); this.onWhatsNew?.(); } }))
        : null);
    this.updateBest();
    this.paintOffline();
  }

  /** Shows whether the app is saved for use with no signal. */
  setOffline(status) {
    this.offlineStatus = status;
    this.paintOffline();
  }

  paintOffline() {
    const badge = this.offlineBadge;
    if (!badge) return;
    const text = { ready: '✓ Ready offline: works with no signal', saving: 'Saving for offline use…' }[this.offlineStatus] ?? '';
    badge.textContent = text;
    badge.className = `offline-badge ${this.offlineStatus ?? ''}`;
    badge.hidden = !text;
  }

  /** Today's challenge: same 10 places for everyone; shows today's result once played. */
  dailyButton() {
    const { label, result } = this.daily();
    const hint = result ? `Done: ${result.score}/${result.total} ${result.marks} · tap to play again` : 'Same 10 places for everyone today · Find on map';
    return el('button', { type: 'button', class: `preset daily${result ? ' done' : ''}`, onClick: () => this.onDaily?.() },
      el('strong', { text: `Daily challenge · ${label}` }), el('span', { text: hint }));
  }

  /** Blitz and transit: their own rules, so they sit apart from the mode switch. */
  challenges() {
    const best = this.blitzBest();
    const buttons = [
      this.onBlitz ? el('button', { type: 'button', class: 'preset challenge', onClick: () => this.onBlitz() },
        el('strong', { text: '⚡ 60-second blitz' }), el('span', { text: best ? `Best: ${best} right` : 'Name as many as you can' })) : null,
      this.onTransit ? el('button', { type: 'button', class: 'preset challenge', onClick: () => this.onTransit() },
        el('strong', { text: '🧭 Transit challenge' }), el('span', { text: 'Chokepoints in order on real routes' })) : null,
    ].filter(Boolean);
    return buttons.length ? el('div', { class: 'challenges' }, buttons) : null;
  }

  /** Mode used by the quick-start buttons; remembered per device when settings exist. */
  get quickMode() {
    const saved = this.settings?.quickMode ?? this.quickModeLocal;
    return QUICK_MODES.some((m) => m.id === saved) ? saved : MODES.MAP_CLICK;
  }

  setQuickMode(mode) {
    this.quickModeLocal = mode;
    this.settings?.setQuickMode(mode);
  }

  /** "Find on map | Name it | Study" segmented switch above the presets. */
  quickModeSwitch() {
    const current = this.quickMode;
    return el('div', { class: 'mode-switch', role: 'radiogroup', 'aria-label': 'Mode for quick start' },
      QUICK_MODES.map((m) => el('label', {},
        el('input', { type: 'radio', name: 'quick-mode', value: m.id, checked: m.id === current,
          onChange: () => this.setQuickMode(m.id) }),
        el('span', { text: m.label }))));
  }

  customForm(prev) {
    const cats = CATEGORIES.filter((c) => this.available.has(c.id));
    const chosen = new Set(prev.categories ?? cats.map((c) => c.id));
    const myLists = this.lists?.all() ?? [];
    this.bestLine = el('p', { class: 'best' });
    return el('form', { onSubmit: (e) => this.submit(e), onChange: () => this.updateBest() },
      el('fieldset', {}, el('legend', { text: 'Categories' }),
        cats.map((c) => el('label', { class: 'chip' },
          el('input', { type: 'checkbox', name: 'category', value: c.id, checked: chosen.has(c.id) }),
          c.color ? el('i', { class: `dot op-${c.id.slice(5)}`, style: { background: c.color } }) : null, c.label)),
        myLists.map((l) => el('label', { class: 'chip mine' },
          el('input', { type: 'checkbox', name: 'category', value: listCategory(l.id), checked: chosen.has(listCategory(l.id)) && l.ids.length > 0, disabled: !l.ids.length }),
          `★ ${l.name} (${l.ids.length})`)),
        el('div', { class: 'quick' },
          el('button', { type: 'button', class: 'ghost small', text: 'All', onClick: () => this.setCategories(() => true) }),
          el('button', { type: 'button', class: 'ghost small', text: 'Bases only', onClick: () => this.setCategories((id) => id.startsWith('base_')) }),
          el('button', { type: 'button', class: 'ghost small', text: 'None', onClick: () => this.setCategories(() => false) })),
        this.lists && !myLists.length ? el('p', { class: 'fine', text: 'Tip: tap ☆ in Study mode or after an answer to save places to your own lists.' }) : null),
      el('fieldset', {}, el('legend', { text: 'Mode' }),
        MODE_OPTIONS.map((m) => el('label', { class: 'row' },
          el('input', { type: 'radio', name: 'mode', value: m.id, checked: (prev.mode ?? MODES.MAP_CLICK) === m.id }), m.label))),
      el('div', { class: 'inline' },
        el('label', {}, 'Level ', select('difficulty', DIFFICULTY_OPTIONS, prev.maxDifficulty ?? 3)),
        el('label', {}, 'Area ', select('region', REGION_OPTIONS, prev.region ?? 'both'))),
      el('div', { class: 'inline' },
        el('label', {}, 'Questions ', select('count', COUNT_OPTIONS.map((n) => [n, n ? String(n) : 'All']), prev.count ?? 10)),
        el('label', {}, 'Timer ', select('timer', TIMER_OPTIONS.map((n) => [n, n ? `${n} min` : 'Off']), prev.timerMin ?? 0))),
      this.reviewStatus ? el('label', { class: 'row' },
        el('input', { type: 'checkbox', name: 'smart', checked: !!prev.smart }), 'Smart order: places you need most first') : null,
      el('p', { class: 'fine', text: 'Level and area apply to categories; places in your lists are always included.' }),
      this.bestLine,
      el('p', { class: 'error', role: 'alert' }),
      el('button', { type: 'submit', class: 'primary', text: 'Start' }));
  }

  /** e.g. "12 due · 30 of 376 mastered" once the player has history. */
  reviewHint(fallback) {
    const { seen, due, mastered, fresh } = this.reviewStatus();
    if (!seen) return fallback;
    const parts = [`${due} due now`, `${mastered} mastered`];
    if (fresh) parts.push(`${fresh} new`);
    return parts.join(' · ');
  }

  largeTextToggle() {
    const btn = el('button', { type: 'button', class: 'ghost small', 'aria-pressed': String(this.settings.largeText) });
    const paint = () => {
      btn.textContent = this.settings.largeText ? 'A− Normal text' : 'A+ Larger text';
      btn.setAttribute('aria-pressed', String(this.settings.largeText));
    };
    btn.addEventListener('click', () => { this.settings.setLargeText(!this.settings.largeText); paint(); });
    paint();
    return btn;
  }

  effectsToggle() {
    const btn = el('button', { type: 'button', class: 'ghost small' });
    const paint = () => {
      btn.textContent = this.settings.effects ? '🔊 Sound on' : '🔇 Sound off';
      btn.setAttribute('aria-pressed', String(this.settings.effects));
    };
    btn.addEventListener('click', () => { this.settings.setEffects(!this.settings.effects); paint(); });
    paint();
    return btn;
  }

  /** "◐ Theme: Auto" -> Light -> Dark. */
  themeToggle() {
    const names = { auto: 'Auto', light: 'Light', dark: 'Dark' };
    const btn = el('button', { type: 'button', class: 'ghost small', 'aria-label': 'Change theme' });
    const paint = () => { btn.textContent = `◐ Theme: ${names[this.settings.theme]}`; };
    btn.addEventListener('click', () => { this.settings.cycleTheme(); paint(); });
    paint();
    return btn;
  }

  showError(text) {
    const box = this.form.querySelector('.error');
    box.textContent = text;
    this.form.closest('details')?.setAttribute('open', '');
    box.scrollIntoView?.({ block: 'center' });
  }

  setCategories(predicate) {
    this.form.querySelectorAll('input[name=category]').forEach((i) => { i.checked = !i.disabled && predicate(i.value); });
    this.updateBest();
  }

  readConfig() {
    const data = new FormData(this.form);
    return {
      categories: data.getAll('category'),
      mode: data.get('mode'),
      count: Number(data.get('count')),
      timerMin: Number(data.get('timer')),
      maxDifficulty: Number(data.get('difficulty')) || 3,
      region: data.get('region') || 'both',
      smart: data.get('smart') === 'on',
      custom: true,
    };
  }

  updateBest() {
    const cfg = this.readConfig();
    const best = cfg.mode !== STUDY && cfg.categories.length ? this.bestFor(cfg) : null;
    this.bestLine.textContent = best ? `Best on this device: ${best.score}/${best.total}` : '';
  }

  submit(event) {
    event.preventDefault();
    const cfg = this.readConfig();
    if (!cfg.categories.length) {
      this.showError('Pick at least one category.');
      return;
    }
    this.onStart(cfg);
  }
}

/** @param {[value, label][]} options */
function select(name, options, current) {
  return el('select', { name }, options.map(([v, label]) => el('option', { value: v, selected: v === current, text: label })));
}
