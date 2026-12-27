import { QuizEditView } from '../ui/QuizEditView.js';
import { QuizListView } from '../ui/QuizListView.js';
import { PlacePickView } from '../ui/PlacePickView.js';
import { dealQuestions, knownQuestions, reshuffleOne, sourceOf, sourcePlaces } from '../sessions/quizPlan.js';
import { hasQuizLink, quizLink, readQuizLink } from '../sessions/quizLink.js';

/**
 * Puts together quizzes for group sessions: deals, edits, saves and shares them.
 * `draft` is the quiz being edited and `session` the one the setup form will run (often the same one).
 * A quiz here is `{ id: string|null, name, questions, source, dirty }`; `id` is set once it's saved.
 */
export class QuizBuilder {
  /**
   * @param {{panel: HTMLElement, repo: object, lists?: object|null, store: import('../storage/QuizStore.js').QuizStore, shareUrl: string,
   *   onSetup: () => void (shows the session form), rng?: () => number, nav?: Navigator, confirm?: (msg: string) => boolean}} deps
   */
  constructor({ panel, repo, lists = null, store, shareUrl, onSetup, rng = Math.random, nav = globalThis.navigator, confirm = (m) => globalThis.confirm?.(m) }) {
    Object.assign(this, { repo, lists, store, shareUrl, onSetup, rng, nav, confirm });
    this.draft = null;
    this.session = null;
    this.editView = new QuizEditView(panel, {
      lookup: (id) => repo.get(id),
      onShuffle: (i) => this.shuffle(i),
      onPick: (i) => this.pick(i),
      onType: (i, mode) => { this.draft.questions[i].mode = mode; this.draft.dirty = true; },
      onRemove: (i) => { this.change(this.draft.questions.filter((_, k) => k !== i)); this.editView.render(this.draft, { focus: Math.min(i, this.draft.questions.length - 1) }); },
      onName: (name) => { this.draft.name = name; this.draft.dirty = true; },
      onSave: () => this.save(),
      onShare: () => this.share(this.draft),
      onUse: () => { this.session = this.draft; this.onSetup(); },
      onBack: () => (this.draft === this.session ? this.onSetup() : this.showList()),
    });
    this.pickView = new PlacePickView(panel, {
      repo, lists,
      onAdd: (ids, mode) => {
        const first = this.draft.questions.length;
        this.change([...this.draft.questions, ...ids.map((id) => ({ id, mode }))]);
        this.editView.render(this.draft, { focus: first });
      },
      onReplace: (id) => {
        const at = this.replaceAt;
        this.change(this.draft.questions.map((q, i) => (i === at ? { ...q, id } : q)));
        this.editView.render(this.draft, { focus: at });
      },
      onBack: () => this.editView.render(this.draft, { focus: this.replaceAt }),
    });
    this.listView = new QuizListView(panel, {
      quizzes: () => store.all(),
      unsaved: () => this.unsaved(),
      onContinue: () => this.editView.render(this.draft),
      onDiscard: () => { this.draft = null; },
      onUse: (quiz) => { this.session = this.fromSaved(quiz); this.onSetup(); },
      onEdit: (quiz) => this.open(this.fromSaved(quiz)),
      onShare: (quiz) => this.share(quiz),
      onDelete: (quiz) => this.remove(quiz.id),
      onNew: () => this.open({ id: null, name: '', questions: [], source: null, dirty: false }),
      onAddLink: (text) => (this.openLink(text) ? null : "That isn't a whole quiz link. Copy all of it and try again."),
      onBack: () => this.onSetup(),
      confirm: (m) => this.confirm(m),
    });
  }

  /** @param {string} [error] shown under the link box */
  showList(error = '') { this.store.refresh(); this.listView.render(error); }

  /** Work that would be lost: changes to a quiz that isn't saved or lined up for a session. */
  unsaved() {
    return this.draft?.dirty && this.draft !== this.session ? this.draft : null;
  }

  /** How many places a source has, for the form's "places fit" line. */
  fits(source) { return sourcePlaces(source, this.repo, this.lists).length; }

  /** Random questions for a source and number of each type. */
  deal(source, counts) {
    return dealQuestions(sourcePlaces(source, this.repo, this.lists), counts, this.rng);
  }

  /** Deals questions from the setup form and shows them. They're the session's from now on. */
  dealAndEdit(source, counts) {
    if (!this.mayReplaceDraft()) return;
    this.session = { id: null, name: '', questions: this.deal(source, counts), source, dirty: true };
    this.draft = this.session;
    this.editView.render(this.draft);
  }

  /** Shows the session's quiz for changes. */
  editSession() {
    if (this.draft !== this.session && !this.mayReplaceDraft()) return;
    this.draft = this.session;
    this.editView.render(this.draft);
  }

  dropSession() { this.session = null; }

  mayReplaceDraft() {
    const lost = this.unsaved();
    return !lost || !!this.confirm(`Discard your unsaved changes to "${lost.name || 'the quiz you were building'}"?`);
  }

  /** Opens a quiz for editing. False if the leader chose to keep unsaved work instead. */
  open(quiz, note = null) {
    if (!this.mayReplaceDraft()) return false;
    this.draft = quiz;
    this.editView.render(quiz, { note: note ?? missingNote(quiz.missing) });
    return true;
  }

  /** A working copy of a saved quiz, so changes only stick when saved. */
  fromSaved({ id, name, questions, source }) {
    const known = knownQuestions(questions, this.repo);
    return { id, name, questions: known.questions.map((q) => ({ ...q })), source, dirty: false, missing: known.missing };
  }

  /**
   * Opens a quiz from a shared link, or a message with one in it.
   * @returns {boolean} false when it isn't a whole quiz link
   */
  openLink(text) {
    const shared = hasQuizLink(text) ? readQuizLink(text) : null;
    if (!shared) return false;
    const { questions, missing } = knownQuestions(shared.questions, this.repo);
    if (!this.open({ id: null, name: shared.name, questions, source: null, dirty: true }, `Shared quiz. Save it to keep your own copy.${missing ? ` ${missingNote(missing)}` : ''}`)) this.showList();
    return true;
  }

  /** The questions of a session already run, as a new quiz to save. */
  openPast({ title, ids, modes, mode }) {
    const { questions, missing } = knownQuestions(ids.map((id, i) => ({ id, mode: modes?.[i] ?? mode })), this.repo);
    return this.open({ id: null, name: title, questions, source: null, dirty: true, missing });
  }

  change(questions) { this.draft.questions = questions; this.draft.dirty = true; }

  /** Where Shuffle looks: the quiz's own topics, lists and levels, or ones like its questions. */
  pool({ source, questions }) {
    const own = source ? sourcePlaces(source, this.repo, this.lists) : [];
    return own.length ? own : sourcePlaces(sourceOf(questions, this.repo), this.repo);
  }

  /** @returns {string|null} why the question couldn't be shuffled */
  shuffle(index) {
    const questions = reshuffleOne(this.draft.questions, index, this.pool(this.draft), this.rng);
    if (!questions) return 'Every place in these topics and levels is already in the quiz. Use Replace to pick from the rest.';
    this.change(questions);
    return null;
  }

  pick(index) {
    this.replaceAt = index;
    const { questions } = this.draft;
    this.pickView.render({ used: new Set(questions.map((q) => q.id)), replacing: index == null ? null : this.repo.get(questions[index].id) });
  }

  save() {
    const { quiz, stored } = this.store.save(this.draft);
    Object.assign(this.draft, { id: quiz.id, name: quiz.name, dirty: !stored });
    return stored ? `Saved "${quiz.name}" to My quizzes.` : "This phone couldn't save it. Share the quiz to yourself to keep it.";
  }

  remove(id) {
    this.store.remove(id);
    for (const quiz of [this.draft, this.session]) if (quiz?.id === id) quiz.id = null; // saving it again makes a new one
  }

  /** Opens the phone's share sheet, or copies the link. @returns {Promise<string>} what happened, in words */
  async share({ name, questions }) {
    const title = name || 'Geography quiz';
    const url = quizLink({ name: title, questions }, this.shareUrl);
    if (this.nav?.share) {
      try { await this.nav.share({ title, text: `Quiz for a group session: ${title}`, url }); } catch { /* share sheet dismissed */ }
      return '';
    }
    try {
      await this.nav.clipboard.writeText(url);
      return 'Link copied. Anyone who opens it can save and run their own copy.';
    } catch {
      return `Copy this link: ${url}`;
    }
  }
}

function missingNote(n) {
  return n ? `${n} question${n === 1 ? '' : 's'} left out: the place isn't in this version of the app.` : null;
}
