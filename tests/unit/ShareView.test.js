import { describe, it, expect, vi } from 'vitest';
import { ShareView } from '../../app/js/ui/ShareView.js';

const url = 'https://example.github.io/quiz/';

describe('ShareView', () => {
  it('uses the phone share sheet when available', async () => {
    const nav = { share: vi.fn(async () => {}) };
    const root = document.createElement('div');
    const v = new ShareView(root, { url, onBack() {}, nav });
    v.render();
    expect(root.querySelector('button.primary').textContent).toBe('Share link');
    await v.share();
    expect(nav.share).toHaveBeenCalledWith(expect.objectContaining({ url }));
  });

  it('falls back to copying the link', async () => {
    const nav = { clipboard: { writeText: vi.fn(async () => {}) } };
    const root = document.createElement('div');
    const v = new ShareView(root, { url, onBack() {}, nav });
    v.render();
    await v.share();
    expect(nav.clipboard.writeText).toHaveBeenCalledWith(url);
    expect(root.textContent).toContain('Link copied.');
  });

  it('stays quiet when the user cancels the share sheet', async () => {
    const nav = { share: vi.fn(async () => { throw Object.assign(new Error(), { name: 'AbortError' }); }) };
    const root = document.createElement('div');
    const v = new ShareView(root, { url, onBack() {}, nav });
    v.render();
    await v.share();
    expect(root.textContent).not.toContain("Couldn't share");
  });
});
