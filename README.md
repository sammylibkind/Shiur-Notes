# Shiur Notebook · מחברת השיעור

A notebook for a Gemara shiur. Every shiur day is organized around the exact passage of Gemara learned, with notes now, and Rishonim, Acharonim and parallel Gemaras connected to it in the next stage.

## What works (Stage 1)

- **Dashboard** of all shiurim, browsable by masechta or by date, with collapsible groups.
- **Create a shiur day**: date, masechta, daf, amud, topic, optional sugya (groups several days).
- **Gemara reader** loading the amud from Sefaria, with or without nikud, and stepping to neighboring amudim.
- **Mark passages** by tapping the first and last word. Mark as many passages as you like and choose one as the main passage of the day. Highlights are saved and come back when you return.
- **Shiur notes** in Hebrew and English that save automatically. Each line aligns right-to-left or left-to-right on its own.
- **Move between days** with previous/next arrows.
- **Accounts** with email and password through Supabase, restricted to `ALLOWED_EMAILS`.

## Day layout

Each day page is: the **Gemara** (with Rashi & Tosafos) on top, then the day's **topics** as dropdowns, then **general notes**. Each topic holds its marked passages, its own notes, its sources (tap one to see its full photo with notes underneath), and how the sources connect. iPhone (HEIC) photos are converted in the browser so they display everywhere; the untouched original is still stored.

## What works (update)

- **Several sugyos per day.** Each day holds a list of sugyos, each with its own passages. Picking an earlier sugya continues it, and its page ("All days") shows everything learned in it across every day.
- **Several dafim per day.** A day can run "through" a later daf (shown as ב.–ג:); the reader steps across amudim.
- **Rashi and Tosafos in the reader**, from Sefaria's Vilna Edition (public domain), aligned to each Gemara line: in side columns on a computer, opening under each line on a phone, in Rashi script.
- **Highlight inside Rashi or Tosafos** (or mark a whole comment). Those highlights are passages like any other: put them in a sugya and connect Acharonim to them.

## What works (Stage 2)

- **Add sources from packet photos.** Choose one or many photos at once. Each becomes a source (or tick "pages of one source" for a Tosafos that runs onto the next page). Set the type (ראשון / אחרון / גמרא / אחר), sefer and dibbur hamaschil, and optionally its first connection.
- **Originals are kept untouched.** The browser uploads the full-resolution original straight to private storage, plus a lighter copy for quick reading on a phone. Tap a photo to open the original full screen and zoom.
- **A page for each source**: its photos, editable details (type, sefer, ד״ה, daf, free-text reference such as סימן/ס״ק), auto-saving notes, and its connections. Move to the previous or next source of the day.
- **Explicit, labeled connections**: "<source> explains / discusses / asks a question on / answers / disagrees with / agrees with / quotes / is related to <passage or source>", with an optional note. Nothing is inferred.
- **Sugya map** on each day: every passage with the sources that connect to it, and the sources that respond to those, as a tree.
- Sources are grouped Rishonim / Acharonim / Parallel Gemaras / Other and can be reordered.

## Stack and why

| Piece | Choice | Reason |
|---|---|---|
| App | Next.js 15 (App Router) + TypeScript + Tailwind | Runs on phone, tablet and desktop from one codebase; server actions keep the code small |
| Database | Postgres on Supabase, via Drizzle ORM | Real relational data (passages → sources → connections); migrations in `drizzle/` |
| Auth | Supabase Auth | Ready for classmates' accounts later |
| Files | Supabase Storage (private bucket `source-images`) | Packet photos; each user can only reach their own folder |
| Hosting | Vercel | Deploys automatically from GitHub |

Every user-owned row has a `user_id`, and every query filters on it, so adding classmates later doesn't change the schema. Row Level Security is switched on for all tables (migration `0001`), which blocks Supabase's public REST API from reading them. The app itself talks to the database only from the server.

### How highlights are stored

Each passage stores the amud, the Sefaria text version, start and end positions (line and word), a Sefaria-style ref such as `Berakhot 2a:1-3`, and a copy of the exact words. Text is cached in the database the first time it's loaded, so positions stay stable. If the text on Sefaria ever changes, the app shows a warning on the affected passage instead of quietly moving the highlight.

## Text sources and licensing

- Gemara text comes from the [Sefaria API](https://developers.sefaria.org/). Sefaria sets a license for each **version**, and the app records that license with the text and shows it under the reader.
- Versions used: *William Davidson Edition – Aramaic* and *– Vocalized Aramaic* (Koren / Steinsaltz), both **CC-BY-NC**. Rashi and Tosafos: *Vilna Edition*, **Public Domain**. That means free for non-commercial use with attribution. Charging for the app would require a different text source or permission.
- **Vilna page images are not included.** The 1880s printing is public domain, but a scan has no word positions, so highlights on it couldn't be linked to sources or searched. A view-only scan toggle could be added later once a reliable per-daf image source is chosen.

## Running locally

```bash
npm install
SEFARIA_DEV_SAMPLE=1 npm run dev
```

Without Supabase settings, the app runs in **local dev mode**: a built-in user, and an embedded Postgres stored in `.data/`. Nothing needs to be installed.

## Deploying (Supabase + Vercel)

1. **Supabase**: create a project. Under **Authentication → URL Configuration**, set **Site URL** to your Vercel address (after step 2). For the simplest setup, turn off **Confirm email** under **Authentication → Providers → Email**.
2. **Vercel**: import this GitHub repository and add these **Environment Variables** before deploying (see `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL`: Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: the anon / publishable key
   - `DATABASE_URL`: Supabase **Connect → Transaction pooler** string, with your database password filled in
   - `ALLOWED_EMAILS`: your email
3. Deploy. The build runs the database migrations first (`scripts/migrate.mjs`), then builds the app.
4. Open the site, choose **Create account**, and sign in.

The Supabase *secret / service_role* key is **not** needed and should not be added anywhere.

## Roadmap

- **Stage 3, Search**: across notes, sources and Hebrew/Aramaic phrases, with nikud-insensitive matching.
- **Stage 4**: OCR, AI tools (never presented as verified, with the original image always available), comparison view, review tools, shared shiur groups.
