# Karori

A personal nutrition and fitness app that installs on an iPhone's Home Screen (a PWA). It does three things:

1. **Log food fast:** barcode scan, search, AI photo/text estimates, quick add (calories, protein, carbs, fat).
2. **Look back on each week:** Monday→Sunday, a kind word (Great, Good or Steady; no grades) and plain facts against your goals.
3. **Track progress:** weight trend, steps (from Apple Health via an iOS Shortcut), and a full gym log.

- **Setting it up?** Read **[SETUP.md](SETUP.md)** (written for beginners).
- **What's being built, and in what order:** [APP_BRIEF.md](APP_BRIEF.md) and [PLAN.md](PLAN.md).

## Status

| Stage | What | State |
|---|---|---|
| 0 | Foundation: design system, tab bar, PWA + offline shell, email + password login, install helper | ✅ done |
| 1 | Food logging: search (USDA + Open Food Facts), barcode scan, portions, quick add, recents, favorites, saved meals | ✅ done |
| 2 | Goals & weekly score: first-time setup, targets on Today, "done logging today", weekly score + recap, score history, streaks | ✅ done |
| 3 | Weight log + smoothed trend, steps (typed in, or sent by an iPhone Shortcut with a personal key), Progress charts for weight, nutrition and steps | ✅ done |
| 4 | Gym: ~100-exercise library + my own, routines, workout screen with last time's numbers (saved on the phone after every change), summary with PRs, calendar, history (edit/delete), exercise pages with an e1RM chart, quick check-in, sessions per week | ✅ done |
| 5 | AI: meal photo or description → estimate → review → log (USDA nutrients when they clearly match), label scan for custom foods, daily AI limit; weekly check-in with adaptive maintenance and a suggested target (never applied by itself) | ✅ done |
| 6 | Logging with no signal (outbox + sync pill), the app opening offline with saved data, data export (JSON of everything + CSVs), readable text contrast, Reduce Motion support | ✅ done |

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
  api/food/*                    Open Food Facts + USDA lookups (cached)
  api/ingest/{steps,weight}     where the iPhone Shortcut sends steps and weight
  api/ai/{meal,label}           Claude estimates (structured outputs; nothing is logged here)
components/
  auth/      AuthProvider (session state)
  ai/        AI photo / describe flow, review sheet, label scan, daily limit
  body/      weight and steps sheets, Today tiles, Apple Health (Shortcut keys + guide)
  charts/    small SVG charts (bars with a target line, weight + trend)
  food/      food logging: search, scanner, portions, quick add, saved meals
  goals/     first-time setup + "update goals" (Onboarding), weekly check-in
  me/        Me sections (data export)
  offline/   SyncProvider: sends food-log changes made without signal
  gym/       workout screen, exercise picker, routines, summary + PRs, detail pages
  progress/  Progress sections: weight, nutrition, steps (+ range picker)
  score/     weekly card (kind words), recap, weeks history, "done logging today"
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
- **iPhone Shortcut endpoints** (`/api/ingest/steps`, `/api/ingest/weight`): the Shortcut sends `Authorization: Bearer kar_…`. Only a SHA-256 hash of each key is stored (`api_tokens`); the database functions `ingest_steps` / `ingest_weight` match the hash and write to that account only, so the server needs no secret key.
- **Offline**: food-log changes that can't reach the database go into an outbox on the phone (`lib/offline/outbox.ts`, localStorage) and are shown right away; `SyncProvider` sends them in order when the connection is back (each entry has its own id, so a retry never duplicates). The data cache is saved in IndexedDB (React Query persister, selected queries only), so Today, recent foods and favorites open with no signal; it's wiped on sign out.
- **Workout in progress** lives on the phone (`localStorage`, `components/gym/draftStore.ts`), written after every change, so it survives closing the app or a dead zone at the gym. Finish saves it in one go; every row has its own id, so a failed save can simply be retried. The maths (e1RM = weight × (1 + reps ÷ 30), PRs, volume) is in `lib/gym.ts`, the workout model in `lib/gym-draft.ts`.
- **AI** (`lib/server/claude.ts`, `lib/server/ai.ts`): the Anthropic SDK with structured outputs (Zod schemas in `lib/ai/schemas.ts`), Claude Opus 5.5 by default (`ANTHROPIC_MODEL` to change), adaptive thinking with an explicit effort per task, and server-side refusal fallbacks. The stop reason is checked before the answer is read. Photos are shrunk in the browser (1,568 px, JPEG 80%) and never stored. Each request counts against a daily cap enforced in the database (`use_ai_request()`). USDA nutrients replace Claude's only when the names match and the calories per 100 g are within ±35% (`lib/ai/match.ts`).
- **Adaptive maintenance** (`lib/tdee.ts`): average intake on complete days − trend change × 7,700 ÷ days, over 28 days; needs 14 days of history, 10 complete days and 6 weigh-ins; leans on the formula while data is thin; moves at most 150 kcal a week.
- **Charts** are small hand-made SVGs (`components/charts`): one color per measure, a solid target line with a direct label, tap (or arrow keys) to read a day, and a hidden table for VoiceOver. Ranges over a month show weekly, then monthly, averages.
- E2E tests run in Chromium with iPhone 15 emulation (WebKit isn't available in the build environment). Always test real installs on an actual iPhone too.
