# QR Studio

A zero-dependency, client-side ISO/IEC 18004 QR Code generator built from scratch.

## Architecture

- `qr-engine.js` — ISO/IEC 18004 encoder covering Versions 1–40, Error Correction Levels L/M/Q/H, Numeric / Alphanumeric / UTF-8 Byte modes, GF(256) Reed-Solomon encoding, BCH format & version information, and 8-mask penalty scoring (N1–N4).
- `qr-renderer.js` — Canvas & standalone SVG renderer with customizable module/eye shapes, linear gradients, transparent backgrounds, sanitized logo overlays, and structure inspection mode.
- `app.js` / `index.html` / `styles.css` — Static UI with payload builders (URL, Text, Wi-Fi, vCard, Email, SMS/Tel), WCAG contrast checks, and PNG/SVG export.
- `tests.html` / `tests.js` — Self-contained verification suite with an independent QR matrix decoder.

## Security & Privacy

- **Zero network requests**: Enforced via `Content-Security-Policy` (`connect-src 'none'`, `default-src 'none'`, `script-src 'self'`, `style-src 'self'`).
- **Sanitized logo uploads**: Uploaded logos (including SVGs) are bounded (`<= 4 MB`) and normalized onto a canvas (`<= 384×384` PNG) before embedding in exported SVGs, preventing SVG/script injection.
- **Memory-only session history**: Generated payloads are never persisted to `localStorage`; Wi-Fi passphrases are excluded from session history.
- **Payload sanitization**: Single-line vCard and Wi-Fi fields strip control characters and escape special delimiters (`\`, `;`, `,`).

## Deployment

This project is pure static HTML/CSS/JS with no build step:

- **Cloudflare Pages / Netlify**: Deploy the root directory directly; `_headers` configures strict CSP and HTTP security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).
- **GitHub Pages / Any Static Host**: Serve the repository root over HTTPS. Note that `<meta http-equiv="Content-Security-Policy">` in `index.html` already enforces script, style, and `connect-src 'none'` policies even on hosts without custom response headers.
- **Local Verification**: Open `index.html` in a browser to use the app, and open `tests.html` to run the verification suite.
