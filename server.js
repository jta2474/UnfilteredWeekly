const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 10000;

// Stories are stored in a plain JSON file on disk (stories.json in the
// project root). NOTE: Render's free tier has an ephemeral filesystem, so
// stories stored here can reset whenever the service redeploys or restarts.
// That is fine for v1; a real database can replace this later without
// changing the API.
const DATA_FILE = path.join(__dirname, 'stories.json');

function loadStories() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStories(stories) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(stories, null, 2));
}

if (!fs.existsSync(DATA_FILE)) saveStories([]);

const CATEGORIES = ['Local', 'National', 'World', 'Community'];

// ---------- admin auth ----------
// The admin password comes from the ADMIN_PASSWORD environment variable
// (set in Render's dashboard). The session cookie holds the hex sha256 of
// the password, so the password itself is never stored in the browser.
function adminToken() {
  if (!process.env.ADMIN_PASSWORD) return null;
  return crypto.createHash('sha256').update(process.env.ADMIN_PASSWORD).digest('hex');
}

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function isAdmin(req) {
  const token = adminToken();
  return !!token && parseCookies(req).nw_admin === token;
}

function requireAdmin(req, res, next) {
  if (!process.env.ADMIN_PASSWORD) {
    return res.status(503).json({ error: 'Posting is not set up yet: ADMIN_PASSWORD is not configured on the server.' });
  }
  if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in.' });
  next();
}

app.use(express.json());

// ---------- pages ----------
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/story.html', (req, res) => res.sendFile(path.join(__dirname, 'story.html')));
app.get('/admin.html', (req, res) => res.sendFile(path.join(__dirname, 'admin.html')));

// ---------- public API ----------
app.get('/api/stories', (req, res) => {
  const stories = loadStories().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(stories);
});

app.get('/api/stories/:id', (req, res) => {
  const story = loadStories().find((s) => s.id === req.params.id);
  if (!story) return res.status(404).json({ error: 'Story not found.' });
  res.json(story);
});

// ---------- admin API ----------
app.post('/api/admin/login', (req, res) => {
  if (!process.env.ADMIN_PASSWORD) {
    return res.status(503).json({ error: 'Posting is not set up yet: ADMIN_PASSWORD is not configured on the server.' });
  }
  const { password } = req.body || {};
  if (!password || password !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Wrong password.' });
  }
  res.cookie('nw_admin', adminToken(), {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
  res.json({ ok: true });
});

app.get('/api/admin/me', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in.' });
  res.json({ ok: true });
});

app.post('/api/stories', requireAdmin, (req, res) => {
  const { headline, body, category, sourceName, sourceUrl, featured, imageUrl } = req.body || {};
  if (!headline || !body) {
    return res.status(400).json({ error: 'headline and body are required' });
  }
  const story = {
    id: crypto.randomUUID(),
    headline: String(headline),
    body: String(body),
    category: CATEGORIES.includes(category) ? category : 'Local',
    sourceName: String(sourceName || ''),
    sourceUrl: String(sourceUrl || ''),
    imageUrl: String(imageUrl || ''),
    featured: !!featured,
    createdAt: new Date().toISOString(),
  };
  const stories = loadStories();
  stories.push(story);
  saveStories(stories);
  res.status(201).json(story);
});

app.delete('/api/stories/:id', requireAdmin, (req, res) => {
  const stories = loadStories();
  const next = stories.filter((s) => s.id !== req.params.id);
  if (next.length === stories.length) {
    return res.status(404).json({ error: 'Story not found.' });
  }
  saveStories(next);
  res.status(204).end();
});

app.listen(PORT, () => {
  console.log(`News site listening on port ${PORT}`);
});
