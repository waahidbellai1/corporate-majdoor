# Corporate Majdoor

A lightweight, zero-build community social app built with vanilla HTML, CSS, ES modules, and Firebase — tailored for everyday Indian corporate humor, quick updates, polls, team chat, and DMs.

**Live:** [Vercel](https://corporate-majdoor.vercel.app) · [GitHub Pages](https://waahidbellai1.github.io/corporate-majdoor/)

## Features

### Community & Feed
- **Rich Posts:** Text updates with `@mentions`, `#hashtags`, auto-linked URLs, link preview cards, mood tags (`Win`, `Vent`, `Meeting`, `Chai Break`, `Meme`, `Help`), anonymous posting, multi-image galleries (up to 6 photos with client-side compression + lightbox), videos, 30s voice notes (`MediaRecorder`), and polls.
- **Engagement:** Likes, workplace emoji reactions (`😂`, `☕`, `👏`, `💀`), bookmarks, threaded one-level comment replies, comment likes, **Load Earlier Comments**, and **Shareable Deep Links** (`?post=<id>`).
- **Discovery & Control:** Feed filters (`All`, `Following`, `Media`, `Saved`, `Mine`), **Sort Toggle** (`Latest`, `Most Liked`, `Most Discussed`), **Trending Hashtags** strip, **Post Pinning** (own profile + global pinned flag), and **Soft-Delete with 5s Undo Toast**.

### Fun & Indian Corporate Tools
- **Friday / Weekend Meter & Indian Holiday Countdown** (2027–2030 Holi/Diwali + fixed national holidays) and **Majdoor of the Week** leaderboard.
- **Daily Office Vibe Check-in Bar** with live percentage bars.
- **Meeting Cost Calculator** — see what a *"quick sync"* cost in `₹`, cups of chai, and plates of samosa, with one-click share to feed.
- **Corporate Translator & Excuse Generator** — polite rewrites for *"Per my last email"*, sick/leave excuses, and ETA pushbacks.
- **Office Card & Meme Maker** — `<canvas>` generator (HR Notice, Appraisal Letter, Warning Memo, Friday Quote) with PNG download and one-click attach to post.
- **Streaks & Office Badges** — automatically earned from activity (*Chai Addict*, *Friday Philosopher*, *Top Ranter*, *Poll Master*, *Night Owl Coder*, *Crowd Favorite*, *Streak*).

### Chat, Profiles & UX
- **Team Chat & 1-on-1 DMs:** Global Lounge + private DM rooms, message replies/quotes, emoji reactions, voice notes, typing indicators, per-DM unread badges, and *"Show earlier messages"* pagination.
- **Profiles & Connections:** Cover/avatar uploads, profile completion bar, bio/status presets, clickable **Following / Followers** directory modal, and Saved tab.
- **Composer & Accessibility:** Draft auto-save, `Ctrl+V` screenshot paste, drag-and-drop image upload, focus-trapped modals, light/dark themes, and keyboard shortcuts (`j`/`k`, `l`, `n`, `/`, `c`, `?`, `Esc`).
- **PWA & Account:** Installable web app with square + maskable icons, offline-aware service worker (`sw.js`), JSON data export, and account deletion flow.

## Project Structure

```text
corporate-majdoor/
├── index.html          # App shell, OG meta tags, modals
├── style.css           # Light/dark design system & responsive layouts
├── app.js              # Main UI orchestration & Firebase listeners
├── js/
│   ├── config.js       # Firebase config, constants, moods, SVG icons
│   ├── firebase.js     # Firebase SDK initialization & exports
│   ├── office-data.js  # Jargon generator data & canvas meme renderer
│   └── utils.js        # Pure security, formatting, badge & trend helpers
├── tests/
│   └── app.test.mjs    # Node built-in test runner unit tests
├── firestore.rules     # Firestore Security Rules
├── storage.rules       # Firebase Storage Security Rules
├── manifest.json       # PWA manifest
├── sw.js               # Service worker (v3)
└── .github/workflows/ci.yml
```

## Local Development & Verification

No build step required — serve with any static server:

```bash
python3 -m http.server 4173
```

Run checks and unit tests (Node 22+):

```bash
node --input-type=module --check < app.js
node --check sw.js
node --test tests/app.test.mjs
```

## Firebase Security Rules

Deploy the included rules to enforce ownership, scoped updates, DM room isolation, and upload limits server-side:

```bash
firebase deploy --only firestore:rules,storage
```

## Author

Developed by **Waahid Ishak**.