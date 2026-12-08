import { describe, it, expect } from 'vitest';
import { feedbackUrl, feedbackLink, describeDevice } from '../../app/js/feedback.js';

const config = {
  formUrl: 'https://docs.google.com/forms/d/e/FORM_ID/viewform',
  entries: { type: 'entry.1', item: 'entry.2', details: 'entry.3', device: 'entry.4' },
  types: {},
};

describe('feedback', () => {
  it('builds a pre-filled Google Form link with encoded values', () => {
    const url = new URL(feedbackUrl({ type: 'Wrong answer or location', item: 'Luzon Strait [luzon-strait]' }, config));
    expect(url.searchParams.get('usp')).toBe('pp_url');
    expect(url.searchParams.get('entry.1')).toBe('Wrong answer or location');
    expect(url.searchParams.get('entry.2')).toBe('Luzon Strait [luzon-strait]');
    expect(url.searchParams.has('entry.3')).toBe(false);
  });

  it('is off until a form is configured', () => {
    expect(feedbackUrl({ type: 'Bug' }, { ...config, formUrl: '' })).toBeNull();
    expect(feedbackLink('Send feedback', {}, { ...config, formUrl: '' })).toBeNull();
  });

  it('opens in a new tab without leaking the opener', () => {
    const a = feedbackLink('Send feedback', { type: 'Bug' }, config);
    expect(a.target).toBe('_blank');
    expect(a.rel).toBe('noopener noreferrer');
  });

  it('describes the device without identifying details', () => {
    const nav = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit Version/18.0 Mobile Safari/604.1' };
    expect(describeDevice(nav, { innerWidth: 390, innerHeight: 844 })).toBe('phone/tablet, Safari/604.1, 390x844');
  });
});
