/**
 * Feedback goes to a Google Form, so reporters need no account and the site stays static.
 * Fill in `formUrl` (the form's .../viewform address) and the entry ids from the form's
 * "Get pre-filled link". Buttons stay hidden while `formUrl` is empty.
 */
export const FEEDBACK_CONFIG = Object.freeze({
  formUrl: '',
  entries: { type: '', item: '', details: '', device: '' },
  types: { bug: 'Bug', wrongAnswer: 'Wrong answer or location', feature: 'Feature request', other: 'Other' },
});

/**
 * Builds a pre-filled form link.
 * @param {{type?: string, item?: string, details?: string, device?: string}} values
 * @returns {string|null} null when feedback is not configured
 */
export function feedbackUrl(values = {}, config = FEEDBACK_CONFIG) {
  if (!config.formUrl) return null;
  const url = new URL(config.formUrl);
  url.searchParams.set('usp', 'pp_url');
  for (const [field, value] of Object.entries(values)) {
    const entry = config.entries[field];
    if (entry && value) url.searchParams.set(entry, value);
  }
  return url.toString();
}

/** Short, non-identifying device description to help reproduce bugs. */
export function describeDevice(nav = globalThis.navigator, win = globalThis.window) {
  const mobile = /Mobi|Android|iPhone|iPad/i.test(nav?.userAgent ?? '') ? 'phone/tablet' : 'computer';
  const browser = (nav?.userAgent ?? '').match(/(Firefox|Edg|CriOS|Chrome|Safari)\/[\d.]+/)?.[0] ?? 'unknown browser';
  return `${mobile}, ${browser}, ${win?.innerWidth ?? '?'}x${win?.innerHeight ?? '?'}`;
}

/** Link element that opens the form in a new tab, or null when not configured. */
export function feedbackLink(text, values, config = FEEDBACK_CONFIG) {
  const href = feedbackUrl({ device: describeDevice(), ...values }, config);
  if (!href) return null;
  const a = document.createElement('a');
  Object.assign(a, { href, target: '_blank', rel: 'noopener noreferrer', textContent: text, className: 'feedback-link' });
  return a;
}
