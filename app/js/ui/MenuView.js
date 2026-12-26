import { NO_HOME_ATTR } from './HomeButton.js';
import { el, replace } from './dom.js';
import { segmented } from './segmented.js';
import { icon, appMark } from './icons.js';
import { CATEGORIES } from '../data/categories.js';
import { MODES } from '../quiz/QuestionGenerator.js';
import { feedbackLink, FEEDBACK_CONFIG } from '../feedback.js';
import { listCategory } from '../storage/ListsStore.js';
import { LEVELS as SCALE, levelInfo, pointsFor } from '../quiz/scoring.js';
import { weightLabel } from '../quiz/modeRules.js';
import { formatScore, marksText } from '../quiz/daily.js';
import { readyText, continueMode } from '../quiz/reviewQueue.js';
import { LEARNING_PATH, STUDY, modeNote, pathStep } from '../quiz/learningPath.js';

export { STUDY };

/** The mode switch above the quick-start buttons, in learning-path order (quiz/learningPath.js). */
export const QUICK_MODES = Object.freeze(LEARNING_PATH.map(({ id, label, color }) => ({ id, label, color })));
const COUNT_OPTIONS = [10, 20, 0]; // 0 = all
const TIMER_OPTIONS = [0, 2, 5]; // minutes, 0 = off
/** Level switch on the menu: 1 to 5, each including the easier ones. Numbers keep five options on one phone row. */
export const LEVELS = Object.freeze(SCALE.map((l) => ({ id: String(l.level), label: String(l.level), ariaLabel: `Level ${l.level}, ${l.label}` })));
const REGION_OPTIONS = [['both', 'Whole area'], ['nwpac', 'NW Pacific'], ['wpac', 'W Pacific'], ['view', 'An area I pick on the map']];

const ALL = CATEGORIES.map((c) => c.id);
const BASES = ALL.filter((id) => id.startsWith('base_'));

/** One-tap rounds at the top of the menu, so a new user can start without reading options. */
export const PRESETS = Object.freeze([
  { label: 'Smart review', smart: true, hint: 'Places due for review, then new ones',
    config: { categories: ALL, mode: MODES.MAP_CLICK, count: 10, timerMin: 0, maxDifficulty: 3, region: 'both', smart: true, dueOnly: true } },
  { label: 'Quick 10', hint: 'A mix of everything',
    config: { categories: ALL, mode: MODES.MAP_CLICK, count: 10, timerMin: 0, maxDifficulty: 2, region: 'both' } },
  { label: 'Naval bases', hint: 'US, Chinese, Russian, allied',
    config: { categories: BASES, mode: MODES.MAP_CLICK, count: 10, timerMin: 0, maxDifficulty: 3, region: 'both' } },
  { label: 'Straits & seas', hint: 'Chokepoints and waters',
    config: { categories: ['strait', 'sea'], mode: MODES.MAP_CLICK, count: 10, timerMin: 0, maxDifficulty: 3, region: 'both' } },
  { label: 'This map view', hint: 'Pick an area on the map, then drill it',
    config: { categories: ALL, mode: MODES.MAP_CLICK, count: 10, timerMin: 0, maxDifficulty: 3, region: 'view' } },
]);

/** Start screen: quick-start presets, then a "Custom round" with every option. */
export class MenuView {
  /**
   * @param {HTMLElement} root
   * @param {object} deps
   */
  constructor(root, { levelCount = null, available, bestFor, onStart, onWhatsNew, versionText = '', lists = null, onManageLists, onSettings = null, settings = null, reviewStatus = null, daily = null, onDaily, onProgress, onBlitz = null, blitzBest = () => 0, onTransit = null, onLeaderboard = null, standing = null, onJoinSession = null, onRunSession = null, openSession = null, onOpenSession = null, onStartHere = null, isNew = null, onContinue = null, onPathHelp = null, heroStats = null }) {
    Object.assign(this, { onContinue, onPathHelp, heroStats, root, levelCount, available, bestFor, onStart, onWhatsNew, versionText, lists, onManageLists, onSettings, settings, reviewStatus, daily, onDaily, onProgress, onBlitz, blitzBest, onTransit, onLeaderboard, standing, onJoinSession, onRunSession, openSession, onOpenSession, onStartHere, isNew });
  }

  /**
   * Four labelled groups, most used first: Today (daily + leaderboard), Practice,
   * Challenges, then tiles for Progress, My lists and Settings & help.
   */
  render(prev = {}) {
    this.form = this.customForm(prev);
    this.smartHint = null;
    const custom = el('details', { class: 'custom', open: prev.custom === true },
      el('summary', { text: 'Custom round' }), this.form);
    const challenges = this.challenges();
    const isNew = !!(this.onStartHere && this.isNew?.());
    const today = this.daily || this.openSession
      ? section('Today', this.sessionStrip(), this.daily ? this.dailyButton() : null, this.boardStrip()) : null;
    const rest = [
      // A new user who came for a group session still sees it straight away.
      isNew ? null : today,
      this.practiceSection(custom),
      challenges ? section('Challenges', challenges) : null,
      this.onJoinSession ? section('Group training', el('div', { class: 'challenges' },
        el('button', { type: 'button', class: 'preset challenge', onClick: () => this.onJoinSession() },
          el('strong', { text: 'Join a session' }), el('span', { text: 'Enter the code your leader gives you' })),
        el('button', { type: 'button', class: 'preset challenge', onClick: () => this.onRunSession() },
          el('strong', { text: 'Run a session' }), el('span', { text: 'Quiz a group, see weak areas live' })))) : null,
    ];
    replace(this.root,
      this.hero(isNew),
      this.startHereCard(),
      isNew ? this.sessionOnly() : null,
      // Until the first answer, one clear way in: everything else waits behind one fold.
      isNew ? el('details', { class: 'custom more-ways' },
        el('summary', { text: 'Or look around first' }),
        this.daily ? section('Today', this.dailyButton(), this.boardStrip()) : null, rest) : rest,
      this.tiles(),
      el('p', { class: 'fine' }, 'Unofficial study aid. Not endorsed by the U.S. Navy or DoD. Unclassified, from public sources only. ',
        feedbackLink('Send feedback', { type: FEEDBACK_CONFIG.types.other })),
      this.offlineBadge = el('p', { class: 'offline-badge', 'aria-live': 'polite' }),
      this.versionText
        ? el('p', { class: 'fine version' }, this.versionText, ' · ',
          el('a', { href: '#', class: 'feedback-link', text: "What's new", onClick: (e) => { e.preventDefault(); this.onWhatsNew?.(); } }))
        : null);
    this.updateBest();
    this.paintOffline();
  }

  /** True while the menu is the screen in the panel. */
  get showing() { return !!this.form?.isConnected; }

  /** True while the custom round form or a new user's fold is open. */
  get busy() { return !!this.root.querySelector('details.custom[open]:not(.pick-own)'); }

  /**
   * Practice: Continue learning, then the mode and level switches, presets and Custom round.
   * Once Continue shows (a returning user), everything after it folds under "Pick your own
   * practice": Continue does the everyday job. The fold stays as the user left it between renders.
   */
  practiceSection(custom) {
    const cont = this.continueButton();
    const choices = [
      this.quickModeSwitch(),
      this.levelSwitch(),
      el('div', { class: 'presets' }, PRESETS.filter((p) => !p.smart || this.reviewStatus).map((p) => el('button', {
        type: 'button', class: `preset${p.smart ? ' smart' : ''}`, onClick: () => this.onStart({ ...p.config, maxDifficulty: this.level, mode: this.quickMode, preset: p.label }),
      }, el('strong', { text: p.label }), p.smart ? (this.smartHint = el('span', { text: this.reviewHint() })) : el('span', { text: p.hint })))),
      custom,
    ];
    if (!cont) return section('Practice', ...choices);
    const fold = el('details', { class: 'custom pick-own', open: !!this.pickOpen, onToggle: () => { this.pickOpen = fold.open; } },
      el('summary', { text: 'Pick your own practice' }), choices);
    return section('Practice', cont, fold);
  }

  /** Shown until the first answer: one obvious way in for a new user. */
  startHereCard() {
    if (!this.onStartHere || !this.isNew?.()) return null;
    return el('button', { type: 'button', class: 'preset start-here', onClick: () => this.onStartHere() },
      el('strong', { text: 'New here? Start here' }), el('span', { text: 'Study 5 easy places, tapping Got it! on each' }));
  }

  /**
   * "▶ Continue learning · 8 to review in Name it": Smart review in the earliest mode with places
   * to review at the chosen level (else new places in Study), so nobody has to work out which mode is next.
   * Same rule as App.nextModeAt. Hidden for new users
   * (they get Start here).
   */
  continueButton() {
    if (!this.onContinue || !this.reviewStatus || this.isNew?.()) return null;
    this.continueHint = el('span', { text: '' });
    this.paintContinue();
    return el('button', { type: 'button', class: 'preset continue', onClick: () => this.onContinue() },
      el('strong', { text: '▶ Continue learning' }), this.continueHint);
  }

  paintContinue() {
    if (!this.continueHint) return;
    const rows = LEARNING_PATH.map((m) => ({ id: m.id, label: m.label, ...this.reviewStatus(this.level, m.id) }));
    const next = continueMode(rows);
    // The level lives in the "Pick your own practice" fold, so say which one Continue uses.
    this.continueHint.textContent = !next ? `All caught up at Level ${this.level}`
      : next.ready > next.fresh ? `${next.ready - next.fresh} to review in ${next.label} · Level ${this.level}` : `${next.fresh} new places to study · Level ${this.level}`;
  }

  /** Per mode at the chosen level: "5" places ready, "locked" when nothing is open there yet, else none. */
  modeBadge(id) {
    if (!this.reviewStatus) return null;
    const s = this.reviewStatus(this.level, id);
    if (s.ready) return s.ready > 99 ? '99+' : String(s.ready);
    return !s.waiting && !s.done && s.locked ? 'locked' : null;
  }

  /**
   * The header card: compass, the app's name and, once you've started, your rank, streak and
   * places seen, so the menu opens on where you stand.
   */
  hero(isNew) {
    const s = !isNew && this.heroStats ? this.heroStats() : null;
    const stat = (value, label) => el('div', { class: 'hero-stat' }, el('strong', { text: value }), el('span', { text: label }));
    return el('header', { class: 'hero', [NO_HOME_ATTR]: true },
      el('div', { class: 'hero-top' }, appMark(44),
        el('div', {}, el('h2', { class: 'app-title', text: 'Western Pacific Geography' }), el('p', { class: 'hero-sub', text: 'Unclassified practice' }))),
      s ? el('div', { class: 'hero-stats' },
        stat(s.abbr, s.rank),
        stat(`${s.streak} ${s.streak === 1 ? 'day' : 'days'}`, 'streak'),
        stat(`${s.seen}/${s.total}`, 'places seen')) : null);
  }

  /** Equal tiles for the screens about you and the app, instead of a pile of small buttons. */
  tiles() {
    const items = [
      this.onProgress ? ['Progress', 'progress', () => this.onProgress()] : null,
      this.lists ? ['My lists', 'lists', () => this.onManageLists?.()] : null,
      this.onSettings ? ['Settings & help', 'settings', () => this.onSettings()] : null,
    ].filter(Boolean);
    return items.length ? el('nav', { class: 'tiles', 'aria-label': 'More' }, items.map(([label, name, onClick]) =>
      el('button', { type: 'button', class: 'tile', onClick }, icon(name), el('span', { text: label })))) : null;
  }

  /** For a new user: an open group session goes above the fold, the rest of Today below it. */
  sessionOnly() {
    if (!this.openSession) return null;
    const box = section('Today', this.sessionStrip(() => { box.hidden = false; }));
    box.hidden = true; // only once a session turns out to be open
    return box;
  }

  /** "Session open: Straits drill" at the top when a leader in your group has one running. */
  sessionStrip(onOpen = null) {
    if (!this.openSession) return null;
    const strip = el('button', { type: 'button', class: 'board-strip session-open', hidden: true },
      el('strong', { text: 'Session open' }), el('span', { class: 'board-detail' }), el('i', { text: '›', 'aria-hidden': 'true' }));
    this.openSession().then((s) => {
      if (!s) return;
      strip.querySelector('.board-detail').textContent = `${s.title} · ${s.group} · tap to start`;
      strip.addEventListener('click', () => this.onOpenSession?.(s.code));
      strip.hidden = false;
      onOpen?.();
    }).catch(() => {});
    return strip;
  }

  /** "You're #2 of 7 this week ›" under the daily challenge; fills in once the board answers. */
  boardStrip() {
    if (!this.onLeaderboard) return null;
    const detail = el('span', { class: 'board-detail', text: "This week's standings" });
    const strip = el('button', { type: 'button', class: 'board-strip', onClick: () => this.onLeaderboard() },
      el('strong', { text: 'Unit leaderboard' }), detail, el('i', { text: '›', 'aria-hidden': 'true' }));
    this.standing?.().then((s) => { if (s) detail.textContent = standingText(s); }).catch(() => {});
    return strip;
  }

  /** Shows whether the app is saved for use with no signal. */
  setOffline(status) {
    this.offlineStatus = status;
    this.paintOffline();
  }

  paintOffline() {
    const badge = this.offlineBadge;
    if (!badge) return;
    const text = { ready: '✓ Ready offline: works with no signal', saving: 'Saving for offline use…',
      failed: 'Not saved for offline use yet. Reopen the app with a good signal.' }[this.offlineStatus] ?? '';
    badge.textContent = text;
    badge.className = `offline-badge ${this.offlineStatus ?? ''}`;
    badge.hidden = !text;
  }

  /** Today's challenge: same 10 places for everyone; shows today's result once played. */
  dailyButton() {
    const { label, result, answered = 0, count } = this.daily();
    const hint = result ? `Done: ${formatScore(result.score, result.total)} ${marksText(result.marks)} · tap to play again` : answered ? `${answered} of ${count} done · tap to carry on` : 'Same 10 for everyone today · Name it, Find it, Type it';
    return el('button', { type: 'button', class: `preset daily${result ? ' done' : ''}`, onClick: () => this.onDaily?.() },
      el('strong', { text: `Daily challenge · ${label}` }), el('span', { text: hint }));
  }

  /** Blitz and transit: their own rules, so they sit apart from the mode switch. */
  challenges() {
    const best = this.blitzBest();
    const buttons = [
      this.onBlitz ? el('button', { type: 'button', class: 'preset challenge', onClick: () => this.onBlitz() },
        el('strong', { text: '60-second blitz' }), el('span', { text: best ? `Best: ${best} right` : 'Name as many as you can' })) : null,
      this.onTransit ? el('button', { type: 'button', class: 'preset challenge', onClick: () => this.onTransit() },
        el('strong', { text: 'Transit challenge' }), el('span', { text: 'Chokepoints in order on real routes' })) : null,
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

  /** Level for the quick-start rounds; remembered per device when settings exist. */
  get level() {
    return this.settings?.level ?? this.levelLocal ?? 3;
  }

  /** "Level 1-5" with the chosen level's name, how many places that covers and its points in the chosen mode. */
  levelSwitch() {
    const note = el('span', { class: 'level-note' });
    const paint = () => {
      const info = levelInfo(this.level);
      const n = this.levelCount?.(this.level);
      const weight = weightLabel(this.quickMode);
      const points = weight ? ` · up to ${pointsFor(this.level, this.quickMode)} pts each (${weight})` : ' · practice, no points';
      note.textContent = `${info.label}${n ? ` · ${n} places` : ''}${points}`;
    };
    this.paintLevelNote = paint;
    const control = segmented({ name: 'level', label: 'Level', options: LEVELS, current: String(this.level), onChange: (v) => {
      this.levelLocal = Number(v);
      this.settings?.setLevel(Number(v));
      paint();
      this.updateBest();
      this.paintSmartHint();
      this.paintModes?.();
      this.paintContinue();
    } });
    paint();
    return el('div', { class: 'level' }, el('div', { class: 'level-head' }, el('span', { class: 'setting-label', text: 'Level' }), note), control);
  }

  /**
   * "Study | Cards | Name it | Find it | Type it": the learning path, left to right, each with
   * how many places are ready there (or "locked"), and a note on where the chosen mode sits.
   */
  quickModeSwitch() {
    const note = el('span', { class: 'mode-note', text: modeNote(this.quickMode) });
    const slot = el('div', {});
    const build = () => segmented({ name: 'quick-mode', label: 'Mode, in learning order',
      options: QUICK_MODES.map((m) => {
        const badge = this.modeBadge(m.id);
        const ready = badge && badge !== 'locked' ? `, ${badge} ready` : badge ? ', practice only for now' : '';
        return { ...m, badge, ariaLabel: `${m.label}${ready}` };
      }),
      current: this.quickMode, onChange: (m) => {
        this.setQuickMode(m);
        note.textContent = modeNote(m);
        this.paintLevelNote?.();
        this.paintSmartHint();
        this.updateBest();
      } });
    this.paintModes = () => slot.replaceChildren(build());
    this.paintModes();
    return el('div', { class: 'level' },
      el('div', { class: 'level-head' }, el('span', { class: 'setting-label', text: 'Mode' }), note),
      slot,
      this.onPathHelp ? el('button', { type: 'button', class: 'link-button', text: 'How the learning path works ›', onClick: () => this.onPathHelp() }) : null);
  }

  /** Refreshes the Smart review button's line for the chosen mode and level. */
  paintSmartHint() {
    if (this.smartHint) this.smartHint.textContent = this.reviewHint();
  }

  customForm(prev) {
    const cats = CATEGORIES.filter((c) => this.available.has(c.id));
    const chosen = new Set(prev.categories ?? cats.map((c) => c.id));
    const myLists = this.lists?.all() ?? [];
    this.bestLine = el('p', { class: 'best' });
    return el('form', { onSubmit: (e) => this.submit(e), onChange: () => this.updateBest() },
      el('fieldset', {}, el('legend', { text: 'Topics' }),
        cats.map((c) => el('label', { class: 'chip' },
          el('input', { type: 'checkbox', name: 'category', value: c.id, checked: chosen.has(c.id) }),
          c.color ? el('i', { class: `dot op-${c.id.slice(5)}`, style: { background: c.color } }) : null, c.label)),
        myLists.map((l) => el('label', { class: 'chip mine' },
          el('input', { type: 'checkbox', name: 'category', value: listCategory(l.id), checked: chosen.has(listCategory(l.id)) && l.ids.length > 0, disabled: !l.ids.length }),
          `★ ${l.name} (${l.ids.length})`)),
        el('div', { class: 'quick' },
          el('button', { type: 'button', class: 'ghost small', text: 'All', onClick: () => this.setCategories(() => true) }),
          el('button', { type: 'button', class: 'ghost small', text: 'None', onClick: () => this.setCategories(() => false) })),
        this.lists && !myLists.length ? el('p', { class: 'fine', text: 'Tip: tap ☆ in Study mode or after an answer to save places to your own lists.' }) : null),
      el('p', { class: 'fine', text: 'Uses the Mode and Level chosen above.' }),
      el('div', { class: 'inline' },
        el('label', {}, 'Area ', select('region', REGION_OPTIONS, prev.region ?? 'both')),
        el('label', {}, 'Questions ', select('count', COUNT_OPTIONS.map((n) => [n, n ? String(n) : 'All']), prev.count ?? 10)),
        el('label', {}, 'Timer ', select('timer', TIMER_OPTIONS.map((n) => [n, n ? `${n} min` : 'Off']), prev.timerMin ?? 0))),
      this.reviewStatus ? el('label', { class: 'row' },
        el('input', { type: 'checkbox', name: 'smart', checked: !!prev.smart }), 'Smart order: places you need most first') : null,
      el('p', { class: 'fine', text: 'Level and area apply to categories; places in your lists are always included.' }),
      this.bestLine,
      el('p', { class: 'error', role: 'alert' }),
      el('button', { type: 'submit', class: 'primary', text: 'Start' }));
  }

  /**
   * For the chosen mode and level: what this mode's Smart review picks until there's history,
   * then "12 ready · 30 mastered", "All caught up · 10 places ready in 3 h", or "Practice only for now".
   */
  reviewHint() {
    const mode = this.quickMode;
    const fallback = pathStep(mode)?.hint ?? PRESETS.find((p) => p.smart).hint;
    if (!this.reviewStatus) return fallback;
    const { seen, due, mastered, fresh, batches, locked, waiting, done } = this.reviewStatus(this.level, mode);
    if (!seen) return fallback;
    if (!due && !fresh) {
      if (locked && !waiting && !done) return `Practice only for now: places open here after ${pathStep(pathStep(mode).prev)?.label ?? 'Study'}`;
      return batches ? `All caught up · ${readyText(batches.round)}` : 'All caught up';
    }
    const parts = [`${due + fresh} ready`, `${mastered} mastered`];
    return parts.join(' · ');
  }

  showError(text) {
    if (!this.form?.isConnected) this.render();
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
      mode: this.quickMode,
      count: Number(data.get('count')),
      timerMin: Number(data.get('timer')),
      maxDifficulty: this.level,
      region: data.get('region') || 'both',
      smart: data.get('smart') === 'on',
      custom: true,
    };
  }

  updateBest() {
    const cfg = this.readConfig();
    const best = cfg.mode !== STUDY && cfg.categories.length ? this.bestFor(cfg) : null;
    this.bestLine.textContent = best ? `Best on this device: ${formatScore(best.score, best.total)}` : '';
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

/** A labelled group of menu items; the heading is small so the buttons stay the focus. */
function section(title, ...children) {
  return el('section', { class: 'menu-section' }, el('h3', { class: 'section', text: title }), children);
}

/** @param {{rank: number|null, players: number}} s */
export function standingText({ rank, players, unposted = false }) {
  if (unposted) return "Yesterday's score isn't posted yet";
  if (!players) return 'No scores yet. Be first';
  if (rank) return `You're #${rank} of ${players} this week`;
  return `${players} ${players === 1 ? 'player' : 'players'} this week · see who's on top`;
}

/** @param {[value, label][]} options */
function select(name, options, current) {
  return el('select', { name }, options.map(([v, label]) => el('option', { value: v, selected: v === current, text: label })));
}
