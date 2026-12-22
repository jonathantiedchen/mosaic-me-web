# Privacy & Data Protection

The published privacy policy is the `/privacy` page of the site
(source: [`frontend/src/pages/PrivacyPage.tsx`](frontend/src/pages/PrivacyPage.tsx)).
The controller is Jonathan Tiedchen (Denmark); the supervisory authority is the
Danish Data Protection Agency (Datatilsynet). There is deliberately no legal
notice/Impressum: this is a private, non-commercial project.

This file is the developer reference for what the code actually processes. When
you change any of it, update the privacy page in the same change.

## Data flows

| Data | Where | Stored? | Retention | Legal basis |
|---|---|---|---|---|
| Uploaded photo | `POST /api/v1/upload`, processed in memory | No (never written to disk, DB or logs) | none | Art. 6(1)(b) |
| Export grid (color codes only) | `POST /api/v1/export/*` | No | none | Art. 6(1)(b) |
| Usage events: type, time, baseplate size, piece type, export type, mosaic ID, visitor ID | `analytics_events` | Yes | 90 days (`cleanup_old_analytics`, migration 005) | Art. 6(1)(f) |
| Daily totals (counts only) | `analytics_summary` materialized view | Yes | indefinitely (no personal data) | — |
| Share links: brick color codes, size, piece type, created and last-opened time (no photo, nothing about who saved it) | `shared_mosaics` | Yes | 365 days after the link was last opened (`cleanup_unused_shared_mosaics`, migration 008) | Art. 6(1)(b) |
| Feedback: rating, comment (≤1000 chars), optional mosaic ID, visitor ID, time | `user_feedback` | Yes | 365 days (`cleanup_old_feedback`, migration 007) | Art. 6(1)(f) |
| Admin email, GitHub user ID, login times, hashed refresh tokens | `admins`, `refresh_tokens` | Yes | until the admin is deleted; expired tokens cleaned up daily | Art. 6(1)(f) |
| Turnstile bot check on upload, share links and feedback: IP and browser/device signals | Cloudflare (in the visitor's browser); our backend only redeems the token | By Cloudflare | per Cloudflare's Turnstile privacy addendum | Art. 6(1)(f) |
| Request logs incl. IP address and user agent | Vercel (host) | By Vercel | per Vercel's plan | Art. 6(1)(f) |

## Visitor ID

`backend/src/middleware/analytics.py` computes
`sha256(first X-Forwarded-For IP or client IP : user agent : UTC date : ANALYTICS_SALT)`.
The raw IP and user agent are not stored. The ID rotates daily.

This is **pseudonymous, not anonymous** data:

- The mosaic `session_id` can link events and feedback about one mosaic across days.
- Anyone who holds `ANALYTICS_SALT` can test whether an IP address produced a given ID, because the IPv4 space is small enough to brute-force.

So GDPR applies. The legal basis is legitimate interest, and visitors can object
under Art. 21. Nothing is stored on or read from the visitor's device, so the
ePrivacy cookie-consent rules (Danish Executive Order on cookies) are not triggered.

Keep `ANALYTICS_SALT` secret and random. The app's logs include only the first 8
hex characters of a visitor ID, never IP addresses.

## Third parties

- **Vercel Inc. (USA)** hosts the site and runs the API in `fra1` (Frankfurt). It needs a data processing agreement, and transfers rely on the EU-US Data Privacy Framework and the SCCs.
- **Supabase Inc.** runs the PostgreSQL database. It also needs a data processing agreement. Use an EU region.
- **Fonts** are bundled with Fontsource (`@fontsource-variable/dm-sans`, `@fontsource/dm-serif-display`) and served from our own domain. No Google Fonts requests are made.
- **Cloudflare, Inc. (USA)** provides Turnstile, the only third-party script. `frontend/src/services/turnstile.ts` loads it only when the visitor submits an upload, a share link request or feedback, and only when `VITE_TURNSTILE_SITE_KEY` is set. Turnstile reads browser and device signals inside Cloudflare's iframe; we treat this as strictly necessary for securing a request the visitor made, so no consent banner. Cloudflare's customer DPA covers it; transfers rely on the EU-US Data Privacy Framework and the SCCs.
- **GitHub, Inc. (USA)** confirms who is logging in to the admin area (`backend/src/services/github_oauth.py`). No scopes are requested, and the token is dropped after reading the user ID. Visitors never reach it.
- **No analytics services or embeds.** External sites (LEGO, BrickLink, GitHub, Unsplash) are plain links.

## Browser storage

Everything stored on the visitor's device is there because they asked for it,
so it is strictly necessary for the requested service and needs no consent under
ePrivacy Art. 5(3):

- **Saved mosaics** (`frontend/src/services/savedMosaics.ts`): IndexedDB database
  `mosaic-me`, written only after the visitor clicks "Save in this browser". It
  holds the mosaic, a thumbnail and the original photo. None of it is sent to the
  server. The visitor deletes entries in the app or by clearing site data.
- **Order checklist** (`OrderChecklist.tsx`): ticked steps per mosaic in `localStorage`.
- **Admin login**: `access_token` and `refresh_token` in `localStorage`, and the
  `github_login_state` cookie (HttpOnly, 10 minutes) while a login is in progress.
