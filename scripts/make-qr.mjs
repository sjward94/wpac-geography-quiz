// Writes the site's QR code: app/icons/qr.svg (shown in the app) and qr.png for printing.
// Usage: node scripts/make-qr.mjs [url] [png-output-path]
import QRCode from 'qrcode';
import { writeFileSync } from 'node:fs';

export const SITE_URL = 'https://sjward94.github.io/wpac-geography-quiz/';

const url = process.argv[2] ?? SITE_URL;
const png = process.argv[3] ?? 'qr.png';
const svg = await QRCode.toString(url, { type: 'svg', margin: 2, errorCorrectionLevel: 'M', color: { dark: '#0b132b', light: '#ffffff' } });
writeFileSync(new URL('../app/icons/qr.svg', import.meta.url), svg);
await QRCode.toFile(png, url, { width: 1200, margin: 4, errorCorrectionLevel: 'M' });
console.log(`QR for ${url} written to app/icons/qr.svg and ${png}`);
