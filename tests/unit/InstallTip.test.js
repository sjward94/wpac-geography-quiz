import { describe, it, expect, vi, beforeEach } from 'vitest';
import { InstallTip } from '../../app/js/ui/InstallTip.js';
import { InstallPrompt } from '../../app/js/pwa/InstallPrompt.js';

const settingsStub = () => ({ installTipSeen: false, markInstallTipSeen() { this.installTipSeen = true; } });
const installerStub = (over = {}) => ({ canPrompt: false, installed: () => false, isIos: () => false, prompt: vi.fn(async () => true), ...over });

describe('InstallTip', () => {
  let root;
  beforeEach(() => {
    document.body.innerHTML = '<section id="panel"><h2>Results</h2><div class="actions"><button>New round</button></div></section>';
    root = document.getElementById('panel');
  });

  it('shows once, above the screen buttons, then never again', () => {
    const settings = settingsStub();
    const tip = new InstallTip({ settings, installer: installerStub() });
    tip.offerIn(root);
    const box = root.querySelector('.install-tip');
    expect(box.nextElementSibling.className).toBe('actions');
    expect(settings.installTipSeen).toBe(true);
    root.querySelector('.install-tip').remove();
    tip.offerIn(root);
    expect(root.querySelector('.install-tip')).toBeNull();
  });

  it('offers the browser install button where there is one, and the Share steps on iPhone', async () => {
    const installer = installerStub({ canPrompt: true });
    new InstallTip({ settings: settingsStub(), installer }).offerIn(root);
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Install app').click();
    await Promise.resolve();
    expect(installer.prompt).toHaveBeenCalledOnce();

    document.body.innerHTML = '<section id="panel"></section>';
    root = document.getElementById('panel');
    new InstallTip({ settings: settingsStub(), installer: installerStub({ isIos: () => true }) }).offerIn(root);
    expect(root.textContent).toContain('Add to Home Screen');
  });

  it('stays quiet when the app is already installed', () => {
    new InstallTip({ settings: settingsStub(), installer: installerStub({ installed: () => true }) }).offerIn(root);
    expect(root.querySelector('.install-tip')).toBeNull();
  });
});

describe('InstallPrompt', () => {
  it('keeps the browser offer for later and uses it once', async () => {
    const win = new EventTarget();
    win.matchMedia = () => ({ matches: false });
    win.navigator = { userAgent: 'Android' };
    const installer = new InstallPrompt({ win });
    expect(installer.canPrompt).toBe(false);
    const offer = new Event('beforeinstallprompt', { cancelable: true });
    offer.prompt = vi.fn();
    offer.userChoice = Promise.resolve({ outcome: 'accepted' });
    win.dispatchEvent(offer);
    expect(offer.defaultPrevented).toBe(true);
    expect(await installer.prompt()).toBe(true);
    expect(offer.prompt).toHaveBeenCalledOnce();
    expect(installer.canPrompt).toBe(false);
  });
});
