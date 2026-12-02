# UniTrust Contracting Packet (web form)

A static website. No server, no database, no build step.

- `index.html` – page + strict Content-Security-Policy (`connect-src 'none'`: the page cannot make any network request)
- `js/app.js` – the step-by-step form, validation, signature pad, file attachments
- `js/pdf.js` – builds the final PDF in the browser with pdf-lib and merges attachments
- `js/questions.js` – background questions and legal wording (edit text here)
- `js/assets-data.js` – logo + the official W-9 page, embedded as base64 (regenerate if the W-9 changes)
- `vendor/pdf-lib.min.js` – bundled library (no CDN)

## Run locally
    python3 -m http.server 8765      # then open http://127.0.0.1:8765

## Deploy
Upload the folder (excluding `test/`, `node_modules/`, `package*.json`) to any static host
(Cloudflare Pages, Netlify, GitHub Pages, S3). Also set these headers if the host allows it:
`Content-Security-Policy` (same as the meta tag), `Referrer-Policy: no-referrer`, `Cache-Control: no-store`.
Do NOT add analytics, chat widgets or fonts from a CDN – the CSP will block them, by design.

## Output
`<First> <Last> contracting packet.pdf`, with, in order: summary, profile, background answers (+ explanations and
supporting documents), attestation, address history, AML/E&O (+ certificates, license, driver's license),
carrier history, filled W-9, EFT (+ voided check), signature authorization.

## Testing the PDF layout without a browser
    npm i && node test/gen.js && pdftoppm -r 80 -png test/out.pdf test/pg
