import qrcode from '../../vendor/qrcode-generator/qrcode.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Blank modules around the code; scanners need at least 4. */
const QUIET = 4;

/**
 * A QR code for `text` as an inline SVG element: one path of dark squares on a white square,
 * built with DOM calls (no markup strings, so the CSP needs nothing extra). It stays black on
 * white in dark mode too, since scanners need the contrast.
 * @param {string} text usually a URL
 * @param {string} label read out by screen readers
 */
export function qrSvg(text, label) {
  const qr = qrcode(0, 'M'); // type 0 = smallest that fits; M = 15% error correction
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const size = n + QUIET * 2;
  let d = '';
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) if (qr.isDark(r, c)) d += `M${c + QUIET} ${r + QUIET}h1v1h-1z`;
  }
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.setAttribute('shape-rendering', 'crispEdges');
  const bg = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('width', String(size));
  bg.setAttribute('height', String(size));
  bg.setAttribute('fill', '#fff');
  const dots = document.createElementNS(SVG_NS, 'path');
  dots.setAttribute('d', d);
  dots.setAttribute('fill', '#000');
  svg.append(bg, dots);
  return svg;
}
