# Unfiltered Weekly (placeholder name)

A small solo-run news website: an Express server with a JSON-file story
store, and plain vanilla-JS pages (no build step, no frameworks).

## Pages

- `/` — the front page: Top Story, Latest, and sections by category
  (Local / National / World / Community). Starts empty — no sample stories.
- `/story.html?id=…` — a single story, with its source credited and a
  "Read the original" link to the source URL.
- `/admin.html` — the publisher page (password-protected): publish new
  stories and delete old ones.

Stories accept an optional `imageUrl` field (set from the publisher form's
"Image URL" field, or in the `POST /api/stories` body). When present, the
front page and story page show that image as the story's visual; when
absent, they show a designed placeholder panel instead.

## Running locally

```bash
npm install
ADMIN_PASSWORD=choose-a-password npm start
# open http://localhost:10000
```

## Data storage

Stories are kept in `stories.json` in the project root, written by the API
in `server.js` (`GET/POST/DELETE /api/stories`). Note that Render's free
tier has an ephemeral filesystem, so `stories.json` can reset on redeploy
or restart — acceptable for v1; swapping in a real database later only
means changing the storage functions in `server.js`.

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
