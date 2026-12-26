import { el, replace } from './dom.js';
import { segmented } from './segmented.js';
import { feedbackLink, FEEDBACK_CONFIG } from '../feedback.js';

const THEME_OPTIONS = [{ id: 'auto', label: 'Auto' }, { id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }];
const TEXT_OPTIONS = [{ id: 'normal', label: 'Normal' }, { id: 'large', label: 'Larger' }];
const SOUND_OPTIONS = [{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }];

/** Display settings plus help, sharing and feedback, kept off the main menu. */
export class SettingsView {
  /**
   * @param {HTMLElement} root
   * @param {{settings: object|null, onBack: () => void, onHowTo: () => void, onWhatsNew: () => void, onShare: () => void, onRanks?: () => void, versionText?: string}} deps
   */
  constructor(root, { settings, onBack, onHowTo, onWhatsNew, onShare, onRanks = null, onPathHelp = null, onAdmin = null, adminVisible = () => true, onBackup = null, versionText = '' }) {
    Object.assign(this, { root, settings, onBack, onHowTo, onWhatsNew, onShare, onRanks, onPathHelp, onAdmin, adminVisible, onBackup, versionText });
  }

  render() {
    const s = this.settings;
    replace(this.root,
      el('h2', { text: 'Settings & help' }),
      s ? el('h3', { class: 'section', text: 'Display' }) : null,
      s && setting('Theme', segmented({ name: 'theme', label: 'Theme', options: THEME_OPTIONS, current: s.theme, onChange: (t) => s.setTheme(t) })),
      s && setting('Text size', segmented({ name: 'text-size', label: 'Text size', options: TEXT_OPTIONS,
        current: s.largeText ? 'large' : 'normal', onChange: (v) => s.setLargeText(v === 'large') })),
      s && setting('Sound and vibration', segmented({ name: 'sound', label: 'Sound and vibration', options: SOUND_OPTIONS,
        current: s.effects ? 'on' : 'off', onChange: (v) => s.setEffects(v === 'on') })),
      el('h3', { class: 'section', text: 'Help' }),
      el('div', { class: 'link-list' },
        linkRow('How to use', 'A 3-step tour of the app', this.onHowTo),
        this.onPathHelp ? linkRow('Learning path', 'Study → Cards → Name it → Find it + Type it', this.onPathHelp) : null,
        this.onRanks ? linkRow('Ranks & mastery', 'What mastered means, every rank', this.onRanks) : null,
        this.onBackup ? linkRow('Back up or move progress', 'Keep a copy, or switch phones', this.onBackup) : null,
        linkRow('Share & install', 'QR code, link, add to home screen', this.onShare),
        linkRow("What's new", this.versionText || 'Release notes', this.onWhatsNew),
        this.onAdmin && this.adminVisible() ? linkRow('Admin', 'App owner: all group sessions', this.onAdmin) : null),
      el('p', { class: 'fine' }, 'Found a mistake or have an idea? ',
        feedbackLink('Send feedback', { type: FEEDBACK_CONFIG.types.other })));
  }
}

function setting(label, control) {
  return el('div', { class: 'setting' }, el('span', { class: 'setting-label', text: label }), control);
}

function linkRow(title, hint, onClick) {
  return el('button', { type: 'button', class: 'link-row', onClick }, el('strong', { text: title }), el('span', { text: hint }), el('i', { text: '›', 'aria-hidden': 'true' }));
}
