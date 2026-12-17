const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
app.set('trust proxy', 1); // Render sits behind a proxy; needed for req.ip / req.secure
const PORT = process.env.PORT || 10000;

const SITE_NAME = 'Unfiltered Weekly';
const CATEGORIES = ['Local', 'National', 'World', 'Community'];

// ---------- file storage ----------
// Stories live in stories.json, contact messages in messages.json.
// NOTE: Render's free tier has an ephemeral filesystem, so these files can
// reset whenever the service redeploys or restarts. Download a backup from
// the publisher page after publishing (see README).
const DATA_FILE = path.join(__dirname, 'stories.json');
const MESSAGES_FILE = path.join(__dirname, 'messages.json');

function readJsonFile(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return []; // missing file is fine — start empty
  }
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    throw new Error('top level is not an array');
  } catch (err) {
    // Corrupt-file guard: back the bad file up and start empty instead of
    // crashing the whole site.
    const backup = file.replace(/\.json$/, '') + '.corrupt-' + Date.now() + '.json';
    try { fs.renameSync(file, backup); } catch { /* ignore */ }
    console.error(`Data file ${path.basename(file)} was corrupt; moved to ${path.basename(backup)} (${err.message})`);
    return [];
  }
}

function writeJsonFile(file, data) {
  // Atomic-ish write: write to a temp file, then rename over the target so a
  // crash mid-write cannot leave a half-written JSON file behind.
  const tmp = file + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

const loadStories = () => readJsonFile(DATA_FILE);
const saveStories = (stories) => writeJsonFile(DATA_FILE, stories);
const loadMessages = () => readJsonFile(MESSAGES_FILE);
const saveMessages = (messages) => writeJsonFile(MESSAGES_FILE, messages);

if (!fs.existsSync(DATA_FILE)) saveStories([]);

// ---------- input sanitizing / validation ----------
const LIMITS = {
  headline: 200, body: 20000, sourceName: 200, url: 1000,
  imageAlt: 300, correction: 1000, tag: 40, maxTags: 8,
  contactName: 120, contactEmail: 200, contactMessage: 5000,
};

// Strip control characters from stored text. Multiline text keeps \n and \t.
function cleanText(value, max, { multiline = false } = {}) {
  let s = value == null ? '' : String(value);
  s = s.replace(multiline ? /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g : /[\x00-\x1F\x7F]/g, '');
  if (!multiline) s = s.replace(/\s+/g, ' ');
  return s.trim().slice(0, max);
}

// Only http/https URLs are accepted; javascript:, data: etc. return null.
function cleanUrl(value) {
  const s = cleanText(value, LIMITS.url);
  if (!s) return '';
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  return s;
}

function cleanTags(value) {
  let arr = [];
  if (Array.isArray(value)) arr = value;
  else if (typeof value === 'string') arr = value.split(',');
  const out = [];
  for (const t of arr) {
    const tag = cleanText(t, LIMITS.tag);
    if (tag && !out.includes(tag) && out.length < LIMITS.maxTags) out.push(tag);
  }
  return out;
}

function slugify(headline) {
  const base = String(headline || '').toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
  return base || 'story';
}

function uniqueSlug(base, stories, excludeId) {
  let slug = base;
  let n = 2;
  while (stories.some((s) => s.slug === slug && s.id !== excludeId)) {
    slug = base + '-' + n;
    n += 1;
  }
  return slug;
}

function validIso(v) {
  if (typeof v !== 'string') return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

// Validate + normalize the editable story fields. Returns { error } or { fields }.
function sanitizeStoryInput(input) {
  const b = input || {};
  const headline = cleanText(b.headline, LIMITS.headline);
  const body = cleanText(b.body, LIMITS.body, { multiline: true });
  if (!headline) return { error: 'Headline is required.' };
  if (!body) return { error: 'Story body is required.' };
  const sourceUrl = cleanUrl(b.sourceUrl);
  if (sourceUrl === null) return { error: 'Source URL must be a valid http(s) link.' };
  const imageUrl = cleanUrl(b.imageUrl);
  if (imageUrl === null) return { error: 'Image URL must be a valid http(s) link.' };
  return {
    fields: {
      headline,
      body,
      category: CATEGORIES.includes(b.category) ? b.category : 'Local',
      sourceName: cleanText(b.sourceName, LIMITS.sourceName),
      sourceUrl,
      imageUrl,
      imageAlt: cleanText(b.imageAlt, LIMITS.imageAlt),
      tags: cleanTags(b.tags),
      featured: !!b.featured,
      breaking: !!b.breaking,
      status: b.status === 'draft' ? 'draft' : 'published',
      correction: cleanText(b.correction, LIMITS.correction, { multiline: true }),
    },
  };
}

// Fill in defaults for stories stored by older versions, and shape the
// object that goes out over the API.
function storyOut(s) {
  return {
    id: s.id,
    slug: s.slug || slugify(s.headline || 'story'),
    headline: s.headline || '',
    body: s.body || '',
    category: CATEGORIES.includes(s.category) ? s.category : 'Local',
    sourceName: s.sourceName || '',
    sourceUrl: s.sourceUrl || '',
    imageUrl: s.imageUrl || '',
    imageAlt: s.imageAlt || '',
    tags: Array.isArray(s.tags) ? s.tags : [],
    featured: !!s.featured,
    breaking: !!s.breaking,
    status: s.status === 'draft' ? 'draft' : 'published',
    correction: s.correction || '',
    correctionAt: s.correctionAt || null,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt || s.createdAt,
  };
}

const byNewest = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);
const publishedOnly = (stories) => stories.map(storyOut).filter((s) => s.status === 'published').sort(byNewest);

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

function isSecureRequest(req) {
  return !!req.secure || (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
}

function sessionCookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    secure: isSecureRequest(req), // Secure flag on https requests
  };
}

function requireAdmin(req, res, next) {
  if (!process.env.ADMIN_PASSWORD) {
    return res.status(503).json({ error: 'Posting is not set up yet: ADMIN_PASSWORD is not configured on the server.' });
  }
  if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in.' });
  next();
}

// ---------- login rate limiting (in-memory) ----------
// After 5 failed logins from one IP within 10 minutes, that IP is locked
// out for 10 minutes. A successful login clears the record.
const loginAttempts = new Map(); // ip -> { fails: [ts], lockedUntil: ts }
const LOGIN_MAX_FAILS = 5;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_LOCK_MS = 10 * 60 * 1000;

function loginLockRemaining(ip) {
  const rec = loginAttempts.get(ip);
  if (!rec) return 0;
  return Math.max(0, rec.lockedUntil - Date.now());
}

function recordLoginFail(ip) {
  const now = Date.now();
  const rec = loginAttempts.get(ip) || { fails: [], lockedUntil: 0 };
  rec.fails = rec.fails.filter((t) => now - t < LOGIN_WINDOW_MS);
  rec.fails.push(now);
  if (rec.fails.length >= LOGIN_MAX_FAILS) {
    rec.lockedUntil = now + LOGIN_LOCK_MS;
    rec.fails = [];
  }
  loginAttempts.set(ip, rec);
}

// ---------- contact form rate limiting (in-memory, 10/hour/IP) ----------
const contactHits = new Map(); // ip -> [ts]
const CONTACT_MAX = 10;
const CONTACT_WINDOW_MS = 60 * 60 * 1000;

function contactRateLimited(ip) {
  const now = Date.now();
  const hits = (contactHits.get(ip) || []).filter((t) => now - t < CONTACT_WINDOW_MS);
  contactHits.set(ip, hits);
  return hits.length >= CONTACT_MAX;
}

// ---------- security headers on every response ----------
app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; " +
    "script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'self'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// ---------- body parsing ----------
// The import endpoint gets a larger limit and is registered BEFORE the
// global parser (which caps JSON bodies at 64kb).
app.post('/api/admin/import', express.json({ limit: '1mb' }), requireAdmin, handleImport);
app.use(express.json({ limit: '64kb' }));

// ---------- pages ----------
const PAGES = ['index.html', 'story.html', 'admin.html', 'about.html',
  'standards.html', 'corrections.html', 'contact.html', '404.html'];
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
for (const page of PAGES.slice(1)) {
  app.get('/' + page, (req, res) => res.sendFile(path.join(__dirname, page)));
}

// ---------- helpers for generated documents ----------
function baseUrl(req) {
  return req.protocol + '://' + req.get('host');
}

function xmlEscape(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function excerptText(body, n) {
  const text = String(body || '').replace(/\s+/g, ' ').trim();
  return text.length > n ? text.slice(0, n).trimEnd() + '…' : text;
}

function storyLink(req, story) {
  return baseUrl(req) + '/story.html?slug=' + encodeURIComponent(story.slug);
}

// ---------- health check ----------
app.get('/healthz', (req, res) => res.json({ ok: true }));

// ---------- RSS feed ----------
app.get('/feed.xml', (req, res) => {
  const base = baseUrl(req);
  const items = publishedOnly(loadStories()).slice(0, 50).map((s) => `
    <item>
      <title>${xmlEscape(s.headline)}</title>
      <link>${xmlEscape(storyLink(req, s))}</link>
      <guid isPermaLink="false">${xmlEscape(s.id)}</guid>
      <pubDate>${new Date(s.createdAt).toUTCString()}</pubDate>
      <category>${xmlEscape(s.category)}</category>
      <description>${xmlEscape(excerptText(s.body, 300))}</description>
    </item>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${xmlEscape(SITE_NAME)}</title>
    <link>${xmlEscape(base)}/</link>
    <description>News, straight — no filter. Solo-run and independent.</description>
    <language>en-us</language>${items}
  </channel>
</rss>`;
  res.type('application/rss+xml').send(xml);
});

// ---------- sitemap ----------
app.get('/sitemap.xml', (req, res) => {
  const base = baseUrl(req);
  const staticPages = ['', '/about.html', '/standards.html', '/corrections.html', '/contact.html'];
  const urls = staticPages.map((p) => `
  <url><loc>${xmlEscape(base + (p || '/'))}</loc></url>`);
  for (const cat of CATEGORIES) {
    urls.push(`
  <url><loc>${xmlEscape(base + '/?cat=' + encodeURIComponent(cat))}</loc></url>`);
  }
  for (const s of publishedOnly(loadStories())) {
    urls.push(`
  <url><loc>${xmlEscape(storyLink(req, s))}</loc><lastmod>${xmlEscape(new Date(s.updatedAt).toISOString().slice(0, 10))}</lastmod></url>`);
  }
  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}
</urlset>`);
});

// ---------- robots ----------
app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(`User-agent: *
Allow: /
Sitemap: ${baseUrl(req)}/sitemap.xml
`);
});

// ---------- public API (published stories only) ----------
app.get('/api/stories', (req, res) => {
  res.json(publishedOnly(loadStories()));
});

app.get('/api/stories/by-slug/:slug', (req, res) => {
  const story = publishedOnly(loadStories()).find((s) => s.slug === req.params.slug);
  if (!story) return res.status(404).json({ error: 'Story not found.' });
  res.json(story);
});

app.get('/api/stories/:id', (req, res) => {
  const story = publishedOnly(loadStories()).find((s) => s.id === req.params.id);
  if (!story) return res.status(404).json({ error: 'Story not found.' });
  res.json(story);
});

// ---------- contact form ----------
// Honeypot: the form has a "website" field humans never see or fill. If it
// arrives filled, the submission is silently discarded (fake success).
app.post('/api/contact', (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true });
  const ip = req.ip || 'unknown';
  if (contactRateLimited(ip)) {
    return res.status(429).json({ error: 'Too many messages from this address. Please try again later.' });
  }
  const name = cleanText(b.name, LIMITS.contactName);
  const email = cleanText(b.email, LIMITS.contactEmail);
  const message = cleanText(b.message, LIMITS.contactMessage, { multiline: true });
  if (!name || !message) return res.status(400).json({ error: 'Name and message are required.' });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'That email address does not look valid.' });
  }
  const hits = contactHits.get(ip) || [];
  hits.push(Date.now());
  contactHits.set(ip, hits);
  const messages = loadMessages();
  messages.push({
    id: crypto.randomUUID(), name, email, message,
    createdAt: new Date().toISOString(), read: false,
  });
  saveMessages(messages);
  res.status(201).json({ ok: true });
});

// ---------- admin API ----------
app.post('/api/admin/login', (req, res) => {
  if (!process.env.ADMIN_PASSWORD) {
    return res.status(503).json({ error: 'Posting is not set up yet: ADMIN_PASSWORD is not configured on the server.' });
  }
  const ip = req.ip || 'unknown';
  if (loginLockRemaining(ip) > 0) {
    return res.status(429).json({ error: 'Too many failed login attempts. Try again in a few minutes.' });
  }
  const { password } = req.body || {};
  const expected = process.env.ADMIN_PASSWORD;
  // Constant-time comparison so the password cannot be probed by timing.
  const ok = typeof password === 'string' && password.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(password), Buffer.from(expected));
  if (!ok) {
    recordLoginFail(ip);
    return res.status(401).json({ error: 'Wrong password.' });
  }
  loginAttempts.delete(ip);
  res.cookie('nw_admin', adminToken(), sessionCookieOptions(req));
  res.json({ ok: true });
});

app.post('/api/admin/logout', (req, res) => {
  res.clearCookie('nw_admin', {
    httpOnly: true, sameSite: 'lax', secure: isSecureRequest(req),
  });
  res.json({ ok: true });
});

app.get('/api/admin/me', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: 'Not logged in.' });
  res.json({ ok: true, passwordSet: !!process.env.ADMIN_PASSWORD });
});

// All stories including drafts (admin only).
app.get('/api/admin/stories', requireAdmin, (req, res) => {
  res.json(loadStories().map(storyOut).sort(byNewest));
});

// ---------- messages inbox (admin only) ----------
app.get('/api/admin/messages', requireAdmin, (req, res) => {
  res.json(loadMessages().sort(byNewest));
});

app.post('/api/admin/messages/:id/read', requireAdmin, (req, res) => {
  const messages = loadMessages();
  const msg = messages.find((m) => m.id === req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });
  msg.read = true;
  saveMessages(messages);
  res.json({ ok: true });
});

app.delete('/api/admin/messages/:id', requireAdmin, (req, res) => {
  const messages = loadMessages();
  const next = messages.filter((m) => m.id !== req.params.id);
  if (next.length === messages.length) return res.status(404).json({ error: 'Message not found.' });
  saveMessages(next);
  res.status(204).end();
});

// ---------- backup: export ----------
app.get('/api/admin/export', requireAdmin, (req, res) => {
  res.setHeader('Content-Disposition', 'attachment; filename="unfiltered-weekly-backup.json"');
  res.type('application/json').send(JSON.stringify(loadStories(), null, 2));
});

// ---------- backup: import ----------
// Accepts a JSON array of stories, or { stories: [...], replace?: bool }.
// Every item is validated through the same sanitizer as normal publishing;
// one bad item rejects the whole import. Imported stories get fresh ids.
function handleImport(req, res) {
  const payload = req.body;
  const list = Array.isArray(payload) ? payload
    : (payload && Array.isArray(payload.stories) ? payload.stories : null);
  if (!list) {
    return res.status(400).json({ error: 'Backup must be a JSON array of stories, or an object with a stories array.' });
  }
  if (list.length > 1000) {
    return res.status(400).json({ error: 'Backup is too large (max 1000 stories).' });
  }
  const replace = !!(payload && !Array.isArray(payload) && payload.replace === true);
  const now = new Date().toISOString();
  const pool = replace ? [] : loadStories().slice();
  const imported = [];
  for (const item of list) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return res.status(400).json({ error: 'Every item in the backup must be a story object.' });
    }
    const { fields, error } = sanitizeStoryInput(item);
    if (error) return res.status(400).json({ error: 'Invalid story in backup: ' + error });
    const story = {
      id: crypto.randomUUID(),
      ...fields,
      slug: uniqueSlug(slugify(fields.headline), pool),
      createdAt: validIso(item.createdAt) || now,
      updatedAt: validIso(item.updatedAt) || validIso(item.createdAt) || now,
      correctionAt: fields.correction ? (validIso(item.correctionAt) || now) : null,
    };
    pool.push(story);
    imported.push(story);
  }
  saveStories(pool);
  res.json({ ok: true, imported: imported.length, total: pool.length, replaced: replace });
}

// ---------- story create / edit / delete (admin only) ----------
app.post('/api/stories', requireAdmin, (req, res) => {
  const { fields, error } = sanitizeStoryInput(req.body);
  if (error) return res.status(400).json({ error });
  const stories = loadStories();
  const now = new Date().toISOString();
  const story = {
    id: crypto.randomUUID(),
    ...fields,
    slug: uniqueSlug(slugify(fields.headline), stories),
    createdAt: now,
    updatedAt: now,
    correctionAt: fields.correction ? now : null,
  };
  stories.push(story);
  saveStories(stories);
  res.status(201).json(storyOut(story));
});

app.put('/api/stories/:id', requireAdmin, (req, res) => {
  const { fields, error } = sanitizeStoryInput(req.body);
  if (error) return res.status(400).json({ error });
  const stories = loadStories();
  const idx = stories.findIndex((s) => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Story not found.' });
  const existing = stories[idx];
  const now = new Date().toISOString();
  const story = {
    ...existing,
    ...fields,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: now,
    slug: fields.headline !== existing.headline
      ? uniqueSlug(slugify(fields.headline), stories, existing.id)
      : (existing.slug || slugify(existing.headline)),
    correctionAt: fields.correction
      ? (existing.correction !== fields.correction || !existing.correctionAt ? now : existing.correctionAt)
      : null,
  };
  stories[idx] = story;
  saveStories(stories);
  res.json(storyOut(story));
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

// ---------- 404s ----------
// Unknown API paths get a clean JSON 404; unknown pages get the styled
// 404 page. No stack traces ever reach the client.
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, '404.html')));

// ---------- error handler (generic responses, details to console only) ----------
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong.' });
});

app.listen(PORT, () => {
  console.log(`News site listening on port ${PORT}`);
});
