# Unfiltered Weekly — v3 "Professional" feature list

Everything below is implemented and running in this codebase (Express
server + vanilla-JS pages). Items are grouped by area and numbered
continuously. Honest limitations are noted where they exist.

## Public site

1. Broadcast-style front page (light theme, sans-serif, #cc0000 red accent, dark sticky nav) — the v2 look, kept.
2. Slim top bar with the current date, filled in live.
3. Hero Top Story slot: the newest featured story, or the newest story.
4. Two secondary stories beside the hero.
5. Red "The Latest" ticker strip with the newest 3 headlines.
6. Latest list plus a numbered "Most Recent" rail with relative times ("2 hr ago").
7. Per-category sections (Local / National / World / Community) on the front page.
8. Search box in the nav on the front page, story pages, and static pages.
9. Search results view (`/?q=…`) matching headline, body, and tags, with a result count.
10. Dedicated category pages (`/?cat=Local` etc.) with story counts and a hero + card-grid layout.
11. Breaking-news banner: a flashing black-and-red "BREAKING" bar above the ticker when a story is flagged breaking.
12. The breaking animation respects `prefers-reduced-motion`.
13. Reading-time estimate ("4 min read") on story cards and rows.
14. "Updated" timestamp on cards when a story has been edited after publishing.
15. Source name shown in every card's meta line.
16. Story images rendered with the publisher-supplied alt text.
17. Designed navy placeholder panel (category watermark + UW monogram) for stories without an image — never a broken-image icon.
18. Placeholder panels are `aria-hidden` so screen readers skip them.
19. Lazy-loading story images (`loading="lazy"`).
20. "About this outlet" strip above the footer linking About, Standards, Corrections, and Contact.
21. Full footer sitemap: sections, category pages, trust pages, RSS feed, publisher login.
22. Footer line: "Powered independently from Louisiana."
23. Copyright year updates automatically.
24. About page: solo-run and independent, the placeholder-name note, and the publisher named (Jhanayvian Amos, Louisiana).
25. Standards page publishing the outlet's sourcing rules.
26. Corrections page explaining how corrections work.
27. Contact page with a working contact / correction-request form.
28. Custom styled 404 page for unknown paths.
29. Unknown story ids and slugs redirect to the 404 page.
30. Responsive layouts for phone, tablet, and desktop widths.
31. Honest empty states everywhere (no fake or sample stories, ever).

## Story pages

32. Byline on every story: "By Jhanayvian Amos, Publisher."
33. Published date and time.
34. Updated date and time, shown when the story was edited.
35. Reading-time estimate in the byline block.
36. Correction box at the top of the story when the story has been corrected.
37. The correction date is shown inside the correction box.
38. Breaking flag shown in the story's kicker.
39. Tag chips under the story, each linking to search results for that tag.
40. Copy-link share button using the clipboard, with on-button feedback.
41. Share on X via a plain anchor share URL — no trackers, no third-party scripts.
42. Share on Facebook via a plain anchor share URL.
43. Source box crediting the original reporting ("Originally reported by …").
44. "Read the original" link to the source, opened with `rel="noopener noreferrer"`.
45. "More from {category}" related stories, up to 3.
46. Older/newer story navigation at the bottom of each story.
47. Human-readable slug URLs (`/story.html?slug=…`) alongside the original id URLs.
48. Print stylesheet: clean story printout with nav, footer, share, and related sections removed.
49. Page title set from the story headline.

## Publisher (the desk at /admin.html)

50. Password login (password from the `ADMIN_PASSWORD` environment variable, as before).
51. Log out button that clears the session cookie.
52. Create stories.
53. Edit existing stories: click Edit, the form fills, Save changes.
54. Editing a story sets its `updatedAt` timestamp automatically.
55. Draft status: save a story as a draft instead of publishing.
56. Drafts are hidden from the public site and the public API.
57. One-click Publish / Unpublish actions in the story list.
58. Breaking-news toggle in the story form.
59. Featured (Top Story) toggle in the story form.
60. Correction note field in the story form.
61. Image URL field.
62. Image alt-text field.
63. Tags field (comma-separated).
64. Slug auto-derived from the headline.
65. Slug shown in the story list.
66. Slug is regenerated (and kept unique) when a headline changes.
67. Live headline character count in the form.
68. Headline length warning when a headline passes 110 characters.
69. Live story character count.
70. Live story word count.
71. Live reading-time estimate while writing.
72. Duplicate-story button (the copy starts as a draft, so nothing double-posts by accident).
73. Delete story, with a confirmation prompt.
74. Status badges in the story list: Draft, Published, Breaking, Featured, Corrected.
75. Story list filter box (headline, category, or tag).
76. Story list sorting: newest first or oldest first.
77. Messages inbox listing contact-form submissions.
78. Unread messages highlighted in the inbox.
79. Unread count badge on the Messages heading.
80. Mark-message-as-read action.
81. Delete-message action.
82. "Download backup" button: exports all stories as a JSON file download.
83. Import backup from a JSON file, merging into existing stories.
84. Import can instead replace all stories (with a confirmation prompt).
85. Site status panel: total story count.
86. Site status panel: published count.
87. Site status panel: drafts count.
88. Site status panel: unread messages count.
89. Site status panel: last published time.
90. Site status panel: admin-password-configured indicator.
91. Cancel-editing button that resets the form.
92. In-place success/error messages from the server on every desk action.

## Security

93. Content-Security-Policy header on every response (`default-src 'self'`).
94. CSP restricts images to self, https, and data URIs.
95. CSP `frame-ancestors 'none'` — the site cannot be framed.
96. CSP `base-uri 'self'`.
97. X-Content-Type-Options: nosniff on every response.
98. X-Frame-Options: DENY on every response.
99. Referrer-Policy: same-origin on every response.
100. Permissions-Policy disabling camera, microphone, and geolocation.
101. Login rate limiting: 5 failed attempts from one IP within 10 minutes locks that IP out for 10 minutes (HTTP 429).
102. A successful login clears that IP's failed-attempt record.
103. Password comparison is constant-time (`crypto.timingSafeEqual`).
104. Session cookie is httpOnly.
105. Session cookie is SameSite=Lax.
106. Session cookie gets the Secure flag on https requests.
107. The cookie stores only the sha256 hash of the password — never the password itself.
108. Posting stays disabled (clear 503 message) until `ADMIN_PASSWORD` is configured.
109. Every admin endpoint sits behind the `requireAdmin` check.
110. JSON request bodies capped at 64kb.
111. Backup import gets its own 1mb body limit.
112. Malformed JSON gets a clean 400 response.
113. Oversized bodies get a 413 response.
114. Headline length capped server-side at 200 characters.
115. Story body capped server-side at 20,000 characters.
116. Source name capped at 200 characters.
117. Source and image URLs capped at 1,000 characters.
118. Image alt text capped at 300 characters.
119. Correction notes capped at 1,000 characters.
120. Tags capped at 8 tags of 40 characters each.
121. URL scheme validation: only http/https accepted — `javascript:`, `data:`, and other schemes are rejected.
122. Control characters are stripped from all stored text fields.
123. All user-supplied content is HTML-escaped at render time on every page (XSS defense).
124. Contact form honeypot field: bot submissions are silently discarded.
125. Contact form rate limit: 10 messages per hour per IP.
126. Contact fields are length-capped and the optional email is shape-validated.
127. Error responses are generic — no stack traces or internals reach the client.
128. Server-side errors are logged to the console only.
129. Backup import is capped at 1,000 stories per file.
130. Trust-proxy is configured so IP-based limits and the Secure-cookie check work correctly behind Render's proxy.

> Honest note on #93: the CSP allows `'unsafe-inline'` for styles and
> scripts, because the pages use inline CSS/JS (no build step). No
> third-party scripts are loaded anywhere on the site.

## Trust & credibility

131. Every story credits its source by name on the story page and in card meta lines.
132. Every story links out to the original reporting.
133. Published standards: a two-source rule for big claims.
134. Published standards: stories are written in the publisher's own words — copied articles are against the rules, in writing.
135. Published standards: headlines state what is known; unconfirmed is labeled unconfirmed.
136. Public corrections log on the Corrections page, fed live from corrected stories.
137. Corrected stories carry a visible correction note — fixes are never silent.
138. Published and updated timestamps on every story make edits visible.
139. The About page names the publisher and where the outlet is based.
140. The About page is upfront that "Unfiltered Weekly" is a working (placeholder) name.
141. Correction requests route through the contact form straight to the publisher's inbox.
142. No fake/sample stories and no stock-photo stand-ins anywhere on the site.

## Discovery & sharing

143. RSS feed at `/feed.xml` with title, link, date, category, description, and GUID per story (newest 50).
144. RSS autodiscovery link tag on the front page.
145. `sitemap.xml` generated from the main pages, category views, and every published story.
146. Sitemap entries carry `lastmod` dates from each story's updated time.
147. `robots.txt` allows all crawlers and points to the sitemap.
148. Open Graph meta tags on the front page (site-level).
149. Twitter card meta tags on the front page.
150. Per-story Open Graph title, description, and URL, filled in from the story.
151. Per-story Twitter card title and description.
152. Inline SVG "UW" favicon (red/black) on every page.
153. Meta description tags on the front page, story pages, and static pages.

## Reliability

154. Story writes are atomic-ish: write to a temp file, then rename over `stories.json`.
155. Message writes use the same temp-file-and-rename pattern for `messages.json`.
156. Corrupt-file guard: an unparseable data file is moved aside to `*.corrupt-<timestamp>.json` instead of crashing the server.
157. After a corrupt-file event the server starts empty and keeps serving.
158. `/healthz` health endpoint returning `{ "ok": true }`.
159. Clean JSON 404 for unknown `/api/*` paths.
160. Unexpected errors return a generic JSON 500; details go to the server log only.
161. Stories saved by older versions are normalized on read (new fields get safe defaults), so v1/v2 data keeps working.
162. Backup export/import provides a recovery path for the free tier's ephemeral storage.
