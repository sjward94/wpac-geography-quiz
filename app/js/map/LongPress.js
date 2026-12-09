/** Hold this long without moving to start the magnifier. */
export const HOLD_MS = 350;
/** Moving further than this before the hold time is a pan, not a hold. */
export const MOVE_SLOP_PX = 10;

/**
 * Detects a one-finger long press on touch screens and follows the finger
 * until it lifts. Mouse and pen are ignored (a mouse is precise enough), and a
 * second finger (pinch) cancels.
 */
export class LongPress {
  /**
   * @param {HTMLElement} target
   * @param {{onStart: (p: {x: number, y: number}) => void, onMove: (p: object) => void, onEnd: (p: object) => void, onCancel?: () => void}} handlers
   * @param {{timers?: object, holdMs?: number}} [opts]
   */
  constructor(target, handlers, { timers = globalThis, holdMs = HOLD_MS } = {}) {
    Object.assign(this, { target, handlers, timers, holdMs });
    this.state = 'idle';
    this.pointers = new Set();
    this.listen();
  }

  listen() {
    const on = (type, fn) => this.target.addEventListener(type, fn, { capture: true, passive: false });
    on('pointerdown', (e) => this.down(e));
    on('pointermove', (e) => this.move(e));
    on('pointerup', (e) => this.up(e));
    on('pointercancel', () => this.cancel());
    // Stop the browser's own long-press menu while the magnifier is open.
    on('contextmenu', (e) => { if (this.state !== 'idle') e.preventDefault(); });
  }

  point(e) {
    const r = this.target.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  down(e) {
    if (e.pointerType !== 'touch') return;
    this.pointers.add(e.pointerId);
    if (this.pointers.size > 1) return this.cancel();
    this.start = this.point(e);
    this.last = this.start;
    this.state = 'pending';
    this.timer = this.timers.setTimeout(() => this.activate(), this.holdMs);
  }

  activate() {
    if (this.state !== 'pending') return;
    this.state = 'active';
    this.handlers.onStart(this.last);
  }

  move(e) {
    if (e.pointerType !== 'touch' || this.state === 'idle') return;
    const p = this.point(e);
    if (this.state === 'pending') {
      if (Math.hypot(p.x - this.start.x, p.y - this.start.y) > MOVE_SLOP_PX) this.cancel();
      return;
    }
    this.last = p;
    e.preventDefault();
    e.stopPropagation(); // keep the map still while aiming
    this.handlers.onMove(p);
  }

  up(e) {
    if (e.pointerType !== 'touch') return;
    this.pointers.delete(e.pointerId);
    if (this.state === 'active') {
      e.preventDefault();
      e.stopPropagation();
      this.state = 'idle';
      this.handlers.onEnd(this.point(e));
    } else {
      this.reset();
    }
  }

  cancel() {
    const wasActive = this.state === 'active';
    this.reset();
    if (wasActive) this.handlers.onCancel?.();
  }

  reset() {
    this.timers.clearTimeout(this.timer);
    this.state = 'idle';
    if (this.pointers.size > 1) this.pointers.clear();
  }
}
