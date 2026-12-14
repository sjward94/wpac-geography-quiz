/**
 * Creates an element. Text goes through textContent, never innerHTML,
 * so location names and facts cannot inject markup.
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'text') node.textContent = value;
    // Styles go through the CSSOM: the Content-Security-Policy blocks inline style attributes.
    // Custom properties (--name) need setProperty.
    else if (key === 'style') for (const [k, v] of Object.entries(value)) { if (k.startsWith('--')) node.style.setProperty(k, v); else node.style[k] = v; }
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c != null));
  return node;
}

export function formatDuration(ms) {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Like root.replaceChildren, but skips null/false so conditional parts never render as "null". */
export function replace(root, ...children) {
  root.replaceChildren(...children.flat().filter((c) => c != null && c !== false));
  root.scrollTop = 0; // each new screen starts at the top
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Like `el`, for SVG elements. Attributes only (no listeners or text shortcuts besides `text`). */
export function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'text') node.textContent = value;
    else node.setAttribute(key, String(value));
  }
  node.append(...children.flat().filter((c) => c != null));
  return node;
}
