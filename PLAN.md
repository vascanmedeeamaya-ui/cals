# Karori: build plan

Written from `APP_BRIEF.md`. This is the map for the build. Each phase ends with tests, a commit, and a "try it on your iPhone" note.

---

## 1. How the pieces fit together

```
           iPhone (Home Screen app, PWA)
 ┌───────────────────────────────────────────────┐
 │  Karori UI (Next.js + React, dark iOS style)    │
 │  • service worker: app opens offline          │
 │  • IndexedDB (Dexie): offline outbox + cache  │
 └───────┬───────────────────────────┬───────────┘
         │ my data (login + RLS)     │ food lookups, AI
         ▼                           ▼
 ┌────────────────┐        ┌──────────────────────────────┐
 │   Supabase     │        │  Vercel server routes        │
 │  • Auth (code) │◄───────┤  /api/food/*   → OFF, USDA   │
 │  • Postgres    │        │  /api/ai/*     → Claude API  │
 │  • RLS on all  │        │  /api/ingest/* ← iOS Shortcut│
 └────────────────┘        └──────────────────────────────┘
                                ▲
              iPhone Shortcut ──┘ (when I open an app: today's steps)
```

- **My own data** (logs, weights, workouts…) goes straight from the app to Supabase. It's protected by login + Row Level Security, so only my account can read or write it.
- **Anything that needs a secret key** (USDA, Anthropic), or a header browsers can't send (Open Food Facts User-Agent), goes through **server routes** on Vercel. Keys never reach the phone.
- **Offline:** each new log entry gets a client-generated ID and goes into a local outbox first, then syncs. Retries are safe because the ID makes them idempotent.

## 2. Tools (versions checked today, 2026-11-29)

| Purpose | Package | Version |
|---|---|---|
| Framework | `next` / `react` | 16.4.x / 19.3.x |
| Styling | `tailwindcss` | 4.3.x |
| Animation / celebrations | `motion`; the sakura petal shower (hanafubuki) is a small custom canvas animation in `lib/celebrate.ts` | 14.x |
| Database / auth | `@supabase/supabase-js`, `@supabase/ssr` | 2.119.x, 0.12.x |
| Data fetching / validation | `@tanstack/react-query`, `zod` | 5.x, 4.x |
| Offline storage | the outbox in `localStorage` (small, written instantly); the read cache in IndexedDB via `@tanstack/react-query-persist-client` + `idb-keyval` (no Dexie needed) | 5.x / 6.x |
| PWA / service worker | `serwist` runtime + Serwist's Next.js caching rules (`@serwist/turbopack/worker`), bundled by a small esbuild script into `public/sw.js`. (Serwist's Turbopack route handler doesn't support Cache Components yet.) | 9.6.x |
| Barcode (works in iOS Safari) | `barcode-detector` (ZXing-wasm polyfill) | 3.2.x |
| Charts | small custom SVG components (`components/charts`), no chart library: lighter, and drawn to match the app | — |
| Dates (local timezone) | `date-fns` + `@date-fns/tz` | 4.x / 1.5.x |
| AI | `@anthropic-ai/sdk` | 1.14.x |
| Tests | `vitest`, `@playwright/test` (Chromium with iPhone 15 emulation; WebKit isn't available in this build environment) | 5.x, 1.63.x |

## 3. Folder structure

```
app/
  login/                  email + password, forgot password
  reset-password/         where the reset email link lands
  (app)/today             home screen
  (app)/progress          weight · nutrition · steps · gym · scores
  (app)/gym               routines, active workout, history
  (app)/me                profile, goals, settings
  onboarding/
  api/food/search         merged OFF + USDA search (cached)
  api/food/barcode/[code]
  api/ai/{meal,label}     meal = photo or description
  api/ingest/{steps,weight}   Bearer token, for the iOS Shortcut
components/               ui kit (rings, sheets, tab bar, steppers…)
lib/
  nutrition/              per-100g math, portions, OFF/USDA normalizers
  scoring/weekly-score.ts pure function + config  (unit-tested)
  targets/                Mifflin-St Jeor, macros, adaptive TDEE (unit-tested)
  gym/                    e1RM (Epley), PR detection (unit-tested)
  offline/                outbox (lib/offline) + SyncProvider (components/offline)
  supabase/               clients (browser + server)
supabase/migrations/      SQL schema + RLS + seed exercises
tests/                    vitest unit + playwright e2e
```

## 4. Database (Supabase / Postgres)

Every table has `user_id` and RLS (`user_id = auth.uid()`), except the shared seed exercises, which are read-only.

| Table | What it holds | Key columns |
|---|---|---|
| `profiles` | me | sex, birthdate, height_cm, activity_level, country_code, timezone, step_goal (10000), rest_timer_s (90, added in stage 4; unused since the rest timer was removed), ai_daily_cap (40, stage 5) |
| `goal_history` | targets over time | effective_from (date), goal_type (cut/maintain/bulk), rate_kg_per_week, kcal, protein_g, carbs_g, fat_g, source (formula/manual/adaptive) |
| `meal_slots` | Breakfast/Lunch/Dinner/Snacks (editable) | name, sort_order, starts_at (time, for auto-pick) |
| `foods` | my custom foods + cached OFF/USDA products | source (off/usda/custom), external_id, barcode, name, brand, image_url, basis (g/ml), kcal/protein/carbs/fat/fiber/sugar/satfat/sodium **per 100**, serving_g, serving_label, portions (json), is_favorite, use_count, last_used_at, copied_from_id |
| `log_entries` | what I ate | client_id (uuid, for offline idempotency), log_date, meal_slot_id, food_id, name/brand, amount + unit, **nutrient snapshot** (kcal, P, C, F, fiber, sugar, satfat, sodium), source (search/barcode/quick/ai_photo/ai_text/copy/saved_meal), is_ai_estimate |
| `saved_meals` + `saved_meal_items` | "My usual breakfast" | name; food_id + grams |
| `day_status` | "Day complete" toggle | log_date, is_complete |
| `weigh_ins` | weight | measured_on (one per day, latest wins), weight_kg, source (manual/shortcut) |
| `steps_daily` | steps | day, steps, source (manual/shortcut), updated_at |
| `api_tokens` | Shortcut keys | token_hash (SHA-256, write-only from the app), hint (last 4 characters), label, last_used_at, revoked_at. The ingest functions `ingest_steps` / `ingest_weight` (security definer) check the hash, so no service key is needed |
| `exercises` | library (about 100 seeded + my custom ones) | name, muscle_group, equipment, kind (weight_reps/bodyweight_reps/timed) |
| `routines` + `routine_exercises` | "Push Day" | sort_order, target_sets, target_reps, rest_s |
| `workouts` | sessions | workout_date, started_at, ended_at, routine_id, name, notes, kind (full/checkin), status (in_progress/finished). The workout in progress is kept on the phone and saved when I tap Finish (status in_progress is reserved for syncing it later) |
| `workout_exercises` + `workout_sets` | what I lifted | weight_kg, reps, duration_s, distance_m, rpe, completed_at |
| `set_history` (view) | every completed set of finished workouts, flat | for "last time", PRs and exercise charts (security_invoker, so RLS applies) |
| ~~`weekly_score_snapshots`~~ | not needed | Built in stage 2: scores are worked out live from `daily_totals` + `day_status` + `goal_history`, so editing a past week updates its score automatically |
| `day_status` | "done logging" marks | log_date, status (complete/incomplete) |
| `daily_totals` (view) | per-day sums | log_date, entries, kcal, protein_g, carbs_g, fat_g (security_invoker, so RLS applies) |
| `tdee_estimates` | weekly check-ins | week_start (a Monday), est_tdee, formula_tdee, suggested_kcal, data_days, decision (pending/applied/kept). The estimate itself is computed in the app (`lib/tdee.ts`); only what I decided is stored |
| `ai_usage` | daily AI cap | day (in my timezone), count; `use_ai_request()` counts one and refuses over `profiles.ai_daily_cap` |

## 5. Screens

- **Login** (email + password, forgot-password link), **Install helper** (shown in regular Safari), **Onboarding** (6 short steps → shows the calculated targets, which I can adjust).
- **Today:** date switcher (swipe between days), big calorie ring (remaining), P/C/F bars, meal sections with ＋, weekly score card, steps ring, gym chip, "Day complete" toggle, Monday cards (week recap + TDEE check-in).
- **＋ sheet:** Scan · Search · AI photo · Describe meal · Quick add · Log weight · Start workout.
- **Food:** search, scanner, portion sheet, quick add, custom food form (+ AI label scan), saved meals, AI review sheet.
- **Progress:** Weight · Nutrition · Steps · Gym · Weekly scores (+ week detail), with 1W–All ranges.
- **Gym:** home (routines, recent workouts, calendar), routine editor, active workout, exercise picker, summary + PRs, exercise detail charts.
- **Me:** profile, goals + history, "how we got your numbers", adaptive TDEE, meals, Apple Health connect (tokens + guide), AI cap, data export, sign out.

## 6. Phases

| # | Build | What you'll be able to do on your iPhone |
|---|---|---|
| **0** | Project setup, dark design system, tab bar, PWA (manifest, icon, service worker), login with email + password, install helper, first Vercel deploy, SETUP.md steps 1–5 | Install Karori on your Home Screen, log in, tap through the empty tabs |
| **1** | Food schema + RLS, OFF + USDA routes with caching, search, barcode scanner, "not found → add product", portion sheet, quick add, recents/favorites, copy meal, saved meals, custom foods, Today screen | Scan and search real foods and log your whole day |
| **2** | Onboarding, targets (formula + overrides), goal history, day-complete toggle, weekly score + tests, weekly card, Monday recap, score history | See your rings fill against your targets and get a live weekly score |
| **3** | Weight + trend, profile, steps (manual + Shortcut endpoint + tokens + guide), nutrition/steps charts | Weigh in, see your trend, and get steps automatically every night |
| **4** | Exercise library, routines, active workout + auto-save (its rest timer was later removed), summary + PRs, history, charts, quick check-in | Log a real gym session with last time's numbers shown |
| **5** | AI photo / text / label (review sheet, daily cap), adaptive TDEE + Monday check-in | Snap a meal and get an editable estimate |
| **6** | Offline outbox + sync indicator, streaks/badges/confetti, polish, accessibility, data export | Log with no signal, plus the fun extras |

**Tests:** Vitest for all the math (nutrition, portions, weekly score edge cases, targets, adaptive TDEE, e1RM/PRs). Playwright e2e for the main flows on an emulated iPhone 15 (Chromium), including a build pointed at a fake Supabase so the login flow is tested end to end.

## 7. Known blockers and decisions

1. ~~GitHub push is blocked~~ Fixed: pushing works.
2. **This workspace can't reach Open Food Facts, USDA, or some docs sites** (network policy). Your real app on Vercel isn't affected. For Phase 1 testing I'll ask you (with an approval pop-up) to allow `world.openfoodfacts.org`, `search.openfoodfacts.org`, `api.nal.usda.gov` and `openfoodfacts.github.io` here. Until then I'll build against saved sample responses.
3. **Open Food Facts details:** I'll confirm the current search endpoint and rate limits from their docs once that site is reachable, before writing the search route.
4. **Accounts you'll create** (I'll walk you through each when we get there): Supabase and Vercel in Phase 0; a USDA key (api.data.gov) in Phase 1; an Anthropic API key in Phase 5. All free except Anthropic usage.
5. **The Open Food Facts User-Agent** needs a contact (an email or website you choose). I'll ask in Phase 1.
