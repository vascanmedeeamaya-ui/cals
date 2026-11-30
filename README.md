# Karori

A personal nutrition and fitness app that installs on an iPhone's Home Screen (a PWA). It does three things:

1. **Log food fast:** barcode scan, search, AI photo/text estimates, quick add (calories, protein, carbs, fat).
2. **Score each week:** Monday→Sunday, a 0–100 score with a letter grade against your goals.
3. **Track progress:** weight trend, steps (from Apple Health via an iOS Shortcut), and a full gym log.

- **Setting it up?** Read **[SETUP.md](SETUP.md)** (written for beginners).
- **What's being built, and in what order:** [APP_BRIEF.md](APP_BRIEF.md) and [PLAN.md](PLAN.md).

## Status

| Stage | What | State |
|---|---|---|
| 0 | Foundation: design system, tab bar, PWA + offline shell, email + password login, install helper | ✅ done |
| 1 | Food logging: search (USDA + Open Food Facts), barcode scan, portions, quick add, recents, favorites, saved meals | ✅ done |
| 2 | Goals & weekly score: first-time setup, targets on Today, "done logging today", weekly score + recap, score history, streaks | ✅ done |
| 3 | Weight trend, steps (iOS Shortcut), charts | next |
| 4–6 | Gym, AI, polish | planned |

## Tech

- **Next.js 16** (App Router, Turbopack, Cache Components) + **TypeScript** + **Tailwind CSS 4**
- **Supabase** for login (email + password, with a "forgot password" link) and the database (Row Level Security on every table)
- **Serwist** for the service worker. It's bundled by `scripts/build-sw.mjs` from `sw/sw.ts`, using Serwist's runtime caching rules for Next.js.
- **Motion** for animations, **lucide-react** for icons
- **Vitest** (logic) and **Playwright** (end-to-end, iPhone 15 emulation)
- Hosted on **Vercel**

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server on http://localhost:3000 |
| `npm run build` | Production build (also builds `public/sw.js`) |
| `npm run typecheck` / `npm run lint` | Type check / lint |
| `npm test` | Unit tests (Vitest) |
| `npm run e2e:build` then `npm run test:e2e` | End-to-end tests. Builds two copies of the app: one with no Supabase keys, one pointed at a fake Supabase that the tests answer themselves. |
| `npm run icons` | Regenerates the app icons from the SVG in `scripts/generate-icons.mjs` |

## Project structure

```
app/
  (app)/today|progress|gym|me   the four tabs (behind login)
  login/                        email + password (and forgot password)
  reset-password/               where the "forgot password" email link lands
  offline/                      shown by the service worker when offline and not cached
  manifest.ts                   web app manifest
components/
  auth/      AuthProvider (session state)
  food/      food logging: search, scanner, portions, quick add, saved meals
  goals/     first-time setup + "update goals" (Onboarding)
  score/     weekly score card, recap, score history, "done logging today"
  nav/       AppShell (login + first-time setup gates), TabBar, AddSheet (the ＋ sheet)
  pwa/       service worker registration, iPhone install instructions
  ui/        Ring, Sheet, Card, PageHeader, EmptyState
lib/         pure logic (+ *.test.ts next to it)
sw/sw.ts     service worker source
tests/e2e/   Playwright tests
```

## Notes

- The app name lives in `lib/config.ts`.
- **Design:** a calm, Japanese-inspired dark theme:
  - a still, cool gray with a faint pink tint (not pure black), with soft off-white text
  - muted traditional colors: dusty rose, dusty blue, sand, lavender gray, celadon, soft persimmon, plus vermilion for seals
  - serif headings, and small Japanese labels beside the English ones (朝食, たんぱく質…)
  - an **ensō** (Zen brush circle) for the logo, app icon and progress rings (`lib/enso.ts`, `components/ui/EnsoRing.tsx`)
  - **hanko** seals (`components/ui/Seal.tsx`) and a faint **seigaiha** wave pattern (`bg-seigaiha`)
  - Tokens live in `app/globals.css` under `@theme`. The katakana name (カロリ) is in `lib/config.ts`.
- Without Supabase keys the app still runs, and shows a "Setup not finished" notice.
- E2E tests run in Chromium with iPhone 15 emulation (WebKit isn't available in the build environment). Always test real installs on an actual iPhone too.
