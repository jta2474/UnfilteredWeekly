# Unfiltered Weekly (placeholder name)

A solo-run news website: an Express server with JSON-file storage and plain
vanilla-JS pages (no build step, no frameworks). See **FEATURES.md** for the
full list of what the site does.

## Pages

- `/` — the front page: breaking banner, latest ticker, hero Top Story,
  Latest list + Most Recent rail, and per-category sections. Also serves
  dedicated category views (`/?cat=Local`) and search results (`/?q=…`).
- `/story.html?id=…` or `/story.html?slug=…` — a single story: byline,
  published/updated times, correction box (when corrected), tags, share
  buttons, source credit ("Originally reported by" + "Read the original"),
  related stories, and prev/next navigation.
- `/about.html` — about the outlet and its publisher.
- `/standards.html` — sourcing and accuracy standards.
- `/corrections.html` — how corrections work + a live public corrections log.
- `/contact.html` — contact / correction-request form (honeypot-protected,
  rate-limited; messages land in the publisher's inbox).
- `/admin.html` — the publisher desk (password-protected): write, edit,
  draft, publish, duplicate and delete stories; messages inbox; site status
  panel; backup export/import.
- `/feed.xml` — RSS feed of published stories.
- `/sitemap.xml`, `/robots.txt` — for search engines.
- `/healthz` — health check returning `{ "ok": true }`.

## Story fields

`headline` (≤200 chars), `body` (≤20000), `category` (Local / National /
World / Community), `sourceName`, `sourceUrl`, `imageUrl` (http/https only),
`imageAlt`, `tags` (up to 8), `featured`, `breaking`, `status`
(`published` / `draft` — drafts are hidden from the public site and API),
`correction` (+ automatic `correctionAt` date), `slug` (auto-derived from the
headline), `createdAt`, `updatedAt` (set on every edit). When a story has no
`imageUrl`, the site shows a designed placeholder panel instead.

## API summary

Public: `GET /api/stories` (published only), `GET /api/stories/:id`,
`GET /api/stories/by-slug/:slug`, `POST /api/contact`.

Admin (cookie session required): `POST /api/admin/login`,
`POST /api/admin/logout`, `GET /api/admin/me`, `GET /api/admin/stories`
(all stories incl. drafts), `POST /api/stories`, `PUT /api/stories/:id`,
`DELETE /api/stories/:id`, `GET /api/admin/messages`,
`POST /api/admin/messages/:id/read`, `DELETE /api/admin/messages/:id`,
`GET /api/admin/export`, `POST /api/admin/import`.

## Security notes

- Admin password comes from the `ADMIN_PASSWORD` environment variable; the
  session cookie holds only its sha256 hash (httpOnly, SameSite=Lax, Secure
  on https).
- Login is rate-limited: 5 failed attempts from one IP within 10 minutes
  locks that IP out for 10 minutes. Password comparison is constant-time.
- Security headers on every response: Content-Security-Policy,
  X-Content-Type-Options, X-Frame-Options, Referrer-Policy,
  Permissions-Policy. (The CSP allows inline styles/scripts —
  `'unsafe-inline'` — because the pages use inline CSS/JS; no third-party
  scripts are loaded.)
- All story input is validated and length-capped server-side; URLs must be
  http/https; control characters are stripped; request bodies are capped
  (64kb, 1mb for backup import); errors are generic (no stack traces).
- The contact form has a honeypot field and a 10-messages/hour/IP limit.

## Running locally

```bash
npm install
ADMIN_PASSWORD=choose-a-password npm start
# open http://localhost:10000
```

## Data storage & backups

Stories are kept in `stories.json` and contact messages in `messages.json`,
written atomically (temp file + rename). If a data file is ever corrupted,
the server moves it aside to `*.corrupt-<timestamp>.json` and starts empty
instead of crashing.

**Important:** Render's free tier has an ephemeral filesystem, so these
files can reset on redeploy or restart. **Download a backup from the
publisher desk (Backup → Download backup) after publishing**, and restore
it any time with Import. A real database can replace the JSON files later
without changing the API.

## Deploying on Render

1. Push this repo to GitHub.
2. In Render, create a new **Web Service** and connect the repo.
3. Settings:
   - **Build command:** `npm install`
   - **Start command:** `npm start`
   - **Instance type:** Free
4. **Set the admin password (required before anyone can post):**
   - In the Render dashboard, open the service → **Environment**.
   - Add an environment variable: key `ADMIN_PASSWORD`, value = a password
     **the owner picks and enters himself** in the dashboard.
   - Save — Render restarts the service with the new variable.
   - Until `ADMIN_PASSWORD` is set, the publisher login always fails and
     posting is disabled; the public site still works.
   - The password is never stored in the code or the repo. The login sets
     an httpOnly cookie holding only a hash of the password.
5. Render sets the `PORT` environment variable automatically; `server.js`
   reads `process.env.PORT` (defaulting to 10000 locally). Deploy, and the
   site is live at the service's `onrender.com` URL.
