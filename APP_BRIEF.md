# Karori: build brief for Claude Code

> **How to use this:** open Claude Code in this repository and say:
> *"Read APP_BRIEF.md and follow it."*
> (Or paste the whole file into Claude Code.)

---

## 0. Who I am and how to work with me

- **I'm a beginner.** I don't know the terminal, git or hosting well. When I have to do something by hand (create an account, click a setting, paste a key), explain it in plain language, **one step at a time**, and check it worked before moving on.
- **Never ask me to paste secret keys into the chat.** Tell me exactly which file (`.env.local`) or settings screen (Vercel, Supabase) to put them in.
- This repository (`cals`) is empty. Build everything here.
- I'm the **only user**. **Metric units** (kg, cm, g, ml). **English.**
- Use the defaults in this brief. Stop to ask me only when you're truly blocked, or when a choice would be expensive to undo later.
- **Things change fast.** Before you use any third-party API or library (Anthropic SDK, Open Food Facts, USDA FoodData Central, Supabase, Next.js, Serwist, the barcode library), check its *current* docs instead of relying on memory. For the Claude API, use your `claude-api` skill if you have it.

### Process

1. Read this whole brief first.
2. Write `PLAN.md`: architecture, database schema, list of screens, and the phase plan below, adjusted if needed. Summarize it to me in simple words and **wait for my "go"**.
3. Build **phase by phase** (section 12). At the end of every phase:
   - run the tests (unit + Playwright with an iPhone viewport)
   - commit and push
   - tell me in plain words what's new and **how to try it on my iPhone**
   - wait for my OK before starting the next phase.
4. Keep `README.md` (what the app is, how it's built) and `SETUP.md` (beginner setup guide, see section 11) up to date as you go.

---

## 1. What I'm building

A personal **nutrition and fitness progress app**. I install it on my iPhone as a PWA (Safari → Share → Add to Home Screen), and it should feel like a native iOS app.

It has three jobs:

1. **Log food fast.** Barcode scan, search, AI photo/text estimate, or quick add. It tracks **calories, protein, carbs and fat**.
2. **Score my week.** Weeks run Monday→Sunday. Each week gets a 0–100 score and a letter grade based on my calorie and protein goals, and I can see the history of past weeks.
3. **Track progress.** Weight (with a trend line), height, age, **daily steps** (sent automatically from Apple Health by an iOS Shortcut), and **gym workouts** with a full strength log.

**App name: "Karori".** Keep the name in one config constant so I can rename it easily.

---

## 2. Tech stack

Use these unless you find a strong reason not to, and tell me if you change something.

| Concern | Choice |
|---|---|
| Framework | **Next.js** (App Router) + **TypeScript** (strict) |
| Styling / motion | **Tailwind CSS**; **Motion** (Framer Motion) for animations; a small custom sakura-petal shower (hanafubuki) for celebrations |
| Backend / DB / auth | **Supabase** (Postgres + Auth + Storage), with **Row Level Security on every table** |
| Hosting | **Vercel** (free Hobby plan), connected to this GitHub repo so every push auto-deploys |
| Data fetching | TanStack Query (optimistic updates), Zod for validation |
| Charts | Recharts (or visx if Recharts gets in the way) |
| PWA / offline | **Serwist** (the maintained successor of next-pwa) |
| Barcode scanning | A ZXing-based library that works in **iOS Safari** (e.g. the `barcode-detector` polyfill built on `zxing-wasm`, or `@zxing/browser`). The native `BarcodeDetector` API is **not** available in iOS Safari, so don't rely on it. |
| Dates | `date-fns` + timezone support. All "days" and "weeks" use **my local timezone** |
| AI | Official **Anthropic TypeScript SDK** (`@anthropic-ai/sdk`), called **only from server routes** |
| Tests | **Vitest** for logic, **Playwright** for end-to-end (WebKit + iPhone device emulation) |

Secrets live only in server-side environment variables. **The Anthropic, USDA and Supabase service-role keys must never reach the browser.**

---

## 3. iPhone PWA requirements (important, test these)

- Web app manifest: name, short name, `display: standalone`, dark theme/background colors, 192/512 icons plus maskable icons, and a 180×180 `apple-touch-icon`. Design a simple, clean app icon.
- `viewport-fit=cover`, a translucent status bar, and safe-area insets (`env(safe-area-inset-*)`) handled everywhere, including the notch and the home indicator under the tab bar.
- Every input uses font size **≥16px** so iOS doesn't zoom in. Use `inputmode="decimal"` for number fields. Use `touch-action: manipulation` to stop double-tap zoom on buttons. Tune `overscroll-behavior` so it doesn't feel like a webpage.
- **Login: use an email one-time code (6 digits typed into the app) or email + password, NOT magic links.** On iOS, links open in Safari, not in the installed PWA, and the two have **separate storage**, so a magic link would log in the wrong place.
- The camera (`getUserMedia`) only works on HTTPS. Request it only when I tap "Scan". Add a fallback: type the barcode by hand, or take a photo with `<input type="file" accept="image/*" capture>`.
- **Install helper:** if the app is opened in regular Safari (not standalone), show a friendly card with an illustration: "Tap Share → Add to Home Screen".
- Offline: the app shell, today's log, recent foods and favorites should load with no signal. Entries I log offline go into a local outbox (IndexedDB) and sync when I'm back online, with a small "syncing…" indicator. Network-first for API data, cached fallbacks.
- `navigator.vibrate` doesn't work on iOS, so use visual and animation feedback instead of haptics.

---

## 4. Design and UX

**Style:** clean, Apple-like, **dark mode by default**, **with some fun**.

- Layered near-black backgrounds like iOS (pure black base, slightly lighter cards for elevation), the system font stack (`-apple-system`, SF Pro), generous rounded corners, iOS-style bottom sheets, smooth spring animations.
- Big **Activity-style rings**: calories remaining as the main ring, steps as a ring.
- Each macro gets **one fixed color, used everywhere**: calories, protein, carbs, fat.
- **Fun, but tasteful:** a logging-streak flame counter, a gentle sakura-petal shower when I hit an A week or set a gym PR (and a few petals when I finish logging a day), small badges ("Protein streak: 5 days"), playful empty states. Respect `prefers-reduced-motion`.
- Light mode is optional (nice-to-have in a later phase); dark is the priority.
- Accessibility: tap targets ≥44px, good contrast, VoiceOver labels.

**Navigation:** a bottom tab bar

`Today` · `Progress` · **(＋)** · `Gym` · `Me`

The big center **＋** opens a quick-action sheet: **Scan barcode · Search food · AI photo · Describe meal (AI) · Quick add · Log weight · Start workout**.

**Speed targets (treat these as requirements):**
- Re-log a recent/favorite food: **2 taps**.
- From opening the app to a logged barcode product: **≤3 taps**.
- The app opens on Today in under a second (from the cached shell).
- Optimistic updates everywhere. Delete entries by swiping, with an **Undo** toast.

---

## 5. Food logging

### 5.1 Data sources (all free)

1. **My foods first:** custom foods, saved meals, recents and favorites, from my own database. These results show instantly.
2. **Open Food Facts (OFF):** worldwide packaged and store-bought products, plus barcode lookups.
   - Call OFF **from server routes** (it asks for a custom `User-Agent` with the app name and a contact; browsers can't set that header). Put the User-Agent in an env var and ask me what contact to use.
   - Check OFF's current docs and **rate limits**. Search is much more tightly limited than barcode lookups, so debounce (~400ms), require 3 or more characters, cache queries server-side, and show my foods + USDA results instantly while OFF results load.
   - Settings has a **"My country"** option (chosen during onboarding). Boost products sold in that country, but still search worldwide.
   - Gotchas: `energy-kcal_100g` is sometimes missing (derive it from kJ ÷ 4.184); drinks are often per **100 ml** (check `nutrition_data_per`); `serving_quantity` may be missing; product names can be in several languages (prefer English, fall back to the default name); some data is wrong, so let me edit values.
3. **USDA FoodData Central:** generic and whole foods (chicken breast, rice, banana, olive oil). It needs a free api.data.gov key, which goes on the server only. Prefer the Foundation, SR Legacy and Survey (FNDDS) data types for generic foods. Energy can show up under different nutrient IDs (e.g. 1008, or 2047/2048 for Foundation foods), so handle all of them. Use the food's portion data for units like "1 cup" or "1 medium".

**Cache every external food I use** in my own `foods` table (source, external ID/barcode, nutrients per 100 g/ml, serving sizes, image URL). That way re-logging is instant and works offline.

### 5.2 Ways to log

- **Barcode scan:** live camera view with a scan frame and torch toggle if supported. On a hit: OFF lookup → portion sheet. **Not found** → "Add this product" form with the barcode already filled in, plus a **"Scan nutrition label (AI)"** button that reads the label photo and fills in the form (section 6). Then save it to my foods.
- **Search by name:** one search box, merged results with clear source labels (My foods / Products / Generic). Each row shows name, brand, image thumbnail and kcal per serving.
- **AI photo / AI text:** section 6.
- **Quick add:** a name (optional) + kcal, with optional P/C/F.
- **Recents & favorites:** star any food. "Recents" is sorted by how often and how recently I logged it.
- **Copy meals:** "Copy yesterday's breakfast", or copy any meal from any day.
- **Saved meals:** save a meal's items as a reusable combo ("My usual breakfast") and log the whole thing in one tap.
- **Custom foods:** create or edit my own foods at any time (per 100 g/ml or per serving). I can also make a personal edited copy of any OFF/USDA product.

### 5.3 Portion sheet

- Units: **grams/ml** (default), **servings** (from the label), and household units when the database has them.
- Quick buttons for **½, 1, 1½, 2** servings, plus a number field. Macros update live as I change the amount.
- It shows kcal, P/C/F, and a "more" section with fiber, sugar, saturated fat and salt/sodium when available. Store these too, but the main UI only shows kcal + P/C/F.
- Pick the meal (defaults to the time of day).

### 5.4 Meals and the day

- Default meals: **Breakfast, Lunch, Dinner, Snacks**. The meal is auto-picked from the time of day, and I can rename, reorder or add meals in settings.
- Every log entry stores a **snapshot of the nutrients** at the moment I logged it, so editing a food later never changes my history.
- Note: kcal may not equal 4P+4C+9F (alcohol, fiber, label rounding). Trust the label's kcal.
- **"Day complete" toggle** on each day (it can be auto-suggested in the evening). The weekly score and the adaptive TDEE use this to know which days were fully logged.

---

## 6. AI features (Claude API)

All AI calls go through **server routes** that use the official Anthropic TypeScript SDK. The key is in `ANTHROPIC_API_KEY`, server-side only.

- **Model:** read the model ID from an env var (`ANTHROPIC_MODEL`). Default it to the current recommended Claude model from your `claude-api` skill or the Anthropic docs, so I can change it later without touching code.
- Use **structured outputs** with a Zod/JSON schema. Don't parse free text. Follow the current SDK docs for request settings (thinking/effort, how refusals are handled) for the model you pick.
- **Resize images in the browser** before upload (long edge ~1568px, JPEG ~0.8) to save tokens and time. **Don't store meal photos** unless I choose to.
- **Cost guardrails:** an app-level daily cap on AI requests (default 40/day, configurable), and remind me in SETUP.md to set a **monthly spend limit** in the Anthropic Console.
- Errors and refusals are handled gracefully: "Couldn't estimate this, try search instead", with a button.

### 6.1 Flows

1. **Meal photo → estimate:** Claude returns a list of items: `name`, `estimated_grams`, `kcal`, `protein_g`, `carbs_g`, `fat_g`, `confidence` (low/med/high), and optional notes (e.g. "assumed 1 tbsp oil").
2. **Text description → estimate:** e.g. "two eggs, toast with butter and a flat white". The output shape is the same as the photo flow.
3. **Nutrition label photo → custom food:** reads per-100 g/ml and per-serving values, the serving size and the product name, then fills in the custom-food form.

**Preferred (if it's not too complex):** for each AI item, search USDA/my foods on the server for a confident match. If there is one, use the **database nutrients × the estimated grams**; otherwise use Claude's numbers. Label which was used.

**The AI never logs anything automatically.** It always opens a **review sheet**: every item can be edited (grams stepper, macros rescale live), removed or added to, then I tap **Log**. Entries keep a small "AI estimate" badge.

Prompt guidance for Claude: use metric, assume realistic typical portions, account for hidden calories (cooking oil, sauces, dressings, sugar in drinks), and be honest about uncertainty through `confidence`.

---

## 7. Goals, targets and adaptive TDEE

### 7.1 Onboarding (first launch)

Ask for: sex (for the formula), birthdate (age is calculated from it), height (cm), current weight (kg), activity level, country, **goal type** (lose fat / maintain / build muscle), and target rate (e.g. −0.25 / −0.5 / −0.75 kg per week, or +0.25 kg per week for a bulk).

### 7.2 Initial targets: auto-calculated, then I adjust

- BMR from **Mifflin-St Jeor** × an activity multiplier = estimated TDEE.
- Calorie target = TDEE adjusted for the target rate (1 kg ≈ 7,700 kcal).
- Default macros: **protein 2.0 g/kg** of bodyweight; **fat ~25–30% of kcal** (at least ~0.6 g/kg); **carbs = the rest**.
- Show the math in simple words ("Here's how we got 2,150 kcal"), and **let me override any number**.

### 7.3 Goal history

Goals and targets change over time, so store them as a **history** (`effective_from` date, goal type, kcal, protein, carbs, fat). Each day uses the targets in effect on that day. I can switch goal type whenever I want, and scoring adapts.

**Exercise does NOT change my daily calorie target.** No "eat back" calories; the target stays fixed.

### 7.4 Adaptive TDEE recommendation (because I'm not sure of my numbers)

- Every **Monday**, show a check-in card on Today: *"Based on the last 3 weeks, your real maintenance looks like ~2,480 kcal (the formula said 2,350). Suggested new target: 1,980 kcal. [Apply] [Keep current]"*. **Never auto-apply.**
- Estimate: `TDEE ≈ average daily intake (complete days only) − (Δ trend weight in kg × 7,700 ÷ number of days)`, over the last 21–28 days.
- Minimum data before recommending: at least 14 days of history, at least 10 **complete** logged days, and at least 6 weigh-ins. Otherwise show *"Need X more days of data"*.
- Smooth the estimate so it doesn't jump around (e.g. 70% previous estimate + 30% new, or limit changes to about ±150 kcal per week). Blend with the formula while data is thin.
- Safety: never recommend an unreasonably low target (sensible floor + warning), and warn if weight loss is faster than ~1% of bodyweight per week.
- Put this logic in a **pure, well-tested function** (Vitest).

---

## 8. Weekly score (Monday→Sunday, my timezone)

**Combined system:** one main score from the weekly calorie budget, with daily accuracy and streaks as extra badges.

Put the whole formula in **one pure, unit-tested function** with all thresholds in a config object so I can tune them later. Starting point:

**Weekly budget** = the sum of each day's calorie target (from goal history). For fairness, compare intake against the budget of **logged days only**, because unlogged days are handled by the consistency part.

**Score out of 100:**

| Part | Points | How |
|---|---|---|
| Calories | 60 | `d = (actual − budget) / budget` over logged days. The ideal band depends on goal type: **Cut:** full points for −10% ≤ d ≤ +2%; over that loses points fast (0 at about +15%); far under loses points gently (0 at about −35%), because under-eating isn't the goal. **Maintain:** full points within ±5%, falling linearly to 0 at ±20%. **Bulk:** full points for −2% ≤ d ≤ +8%; under loses points fast. If the goal type changed mid-week, use the type that was active for the most days (on a tie, the later one). |
| Protein | 25 | For each logged day: `min(protein / target, 1)` (≥95% counts as 1). Average × 25. |
| Consistency | 15 | `(complete logged days / 7) × 15` |

**Letter grade:** A+ ≥97, A ≥93, A− ≥90, B+ ≥87, B ≥83, B− ≥80, C+ ≥77, C ≥73, C− ≥70, D ≥60, F <60.

**Badges / extras:** days within ±10% of the daily target ("on-target days"), "perfect days" (calories in band + protein hit), logging streak, protein streak.

**UI:**
- Today shows a small weekly card: *"This week: 84 so far · B · on track"*, with a live projection during the week.
- On Monday, a **week recap screen** for the finished week: big score ring, grade, a breakdown of each part (so I understand *why*), best day, badges, and a sakura-petal shower for A− or better.
- **History:** a list and chart of all past weekly scores, each with its breakdown.

---

## 9. Progress and stats

### 9.1 Body

- Profile: height, birthdate → age, sex.
- **Weight:** weigh in any day (one tap from ＋). Show raw daily points **plus a smoothed trend line** (7-day moving average or EMA) so water-weight noise doesn't hide the real direction. Show "this week: −0.4 kg (trend)".
- Charts with range picker: **1W / 1M / 3M / 6M / 1Y / All**.

### 9.2 Steps (automatic from Apple Health via an iOS Shortcut)

A PWA can't read Apple Health, so:
- Build a secure endpoint, e.g. `POST /api/ingest/steps`, authenticated with a **personal API token** I generate in Settings (shown once, stored hashed, can be revoked and regenerated), sent as an `Authorization: Bearer` header. Body: `{ "date": "YYYY-MM-DD", "steps": 8421 }` (also accept an array, for backfilling several days). It upserts by date.
- Optionally accept **weight** the same way (`/api/ingest/weight`), in case I use a smart scale that writes to Apple Health.
- In-app **"Connect Apple Health" guide** (and the same in SETUP.md): exact beginner steps to build the Shortcut. Shortcuts app → Automation → Time of Day (e.g. 23:30, daily, **Run Immediately**) → *Find Health Samples* (Steps, today) → *Calculate Statistics: Sum* → *Get Contents of URL* (POST, JSON, Bearer header). Include copy buttons for the URL and token. Also describe a second shortcut I can run by hand to **backfill the last 7 days**.
- I can always type or edit steps manually.
- Daily step goal (default 10,000) shown as a ring, plus a bar chart of daily steps with the goal line.

### 9.3 Nutrition charts

Daily kcal vs. target (bars + target line), macro averages vs. targets, weekly average intake.

### 9.4 Progress tab layout

A segmented control: **Weight · Nutrition · Steps · Gym · Weekly scores**.

---

## 10. Gym: full strength log

- **Exercise library:** seed about 100 common exercises (name, primary muscle group, equipment, type). Types: **weight × reps**, **bodyweight reps**, **timed/cardio** (duration, optional distance). I can add custom exercises.
- **Routines/templates:** e.g. "Push Day" with exercises and target sets/reps. I can start a workout from a routine or from scratch.
- **Active workout screen:**
  - Each exercise shows **last time's sets** as placeholders ("last: 60 kg × 8"), so logging a set is one tap if I repeat it, or a quick edit.
  - Add, remove or reorder exercises and sets. Notes per exercise and per workout. Optional RPE.
  - **Rest timer** that auto-starts after a set is logged (default 90s, adjustable). It uses wall-clock timestamps so it's still correct if the app goes to the background.
  - **Auto-save every set** (the in-progress workout survives the app closing or the phone locking), with a "Resume workout" banner.
- **Finish → summary:** duration, total volume, sets per muscle group, and **PRs** (heaviest weight, best estimated 1RM via Epley, most reps at a given weight) with a celebration.
- **History:** workout list + calendar (days I trained are highlighted). Per-exercise page with a chart of best e1RM / top set over time and a PR list.
- A **quick "Gym ✓" check-in** for days I trained but don't want to log details.
- Progress shows **gym sessions per week**.

---

## 11. `SETUP.md`: beginner guide (write it, keep it updated)

Plain-language, numbered steps, saying exactly where to click:

1. Create the accounts: GitHub (if needed), **Supabase**, **Vercel**, **api.data.gov** (USDA key), **Anthropic Console** (API key + **set a monthly spend limit**).
2. Create the Supabase project, run the migrations (explain the easiest way), turn on email OTP/password auth, and **turn off public sign-ups after I create my account** (I'm the only user and the URL is public).
3. Where each environment variable goes (`.env.local` for local development, and Vercel → Project → Settings → Environment Variables), with a table of every variable and what it's for. Include an `.env.example` with no real values.
4. Deploy on Vercel by connecting this GitHub repo.
5. Install on my iPhone: open the URL in Safari → Share → Add to Home Screen → open it from the Home Screen → log in.
6. Set up the Apple Health steps Shortcut (section 9.2).
7. Troubleshooting: camera permission, "I'm logged out", "data isn't syncing", the Supabase free project pausing after long inactivity.

---

## 12. Build phases

Each phase ends with tests passing, a commit + push, and a plain-language "how to try it on your iPhone".

| Phase | Scope |
|---|---|
| **0. Foundation** | Next.js + TS + Tailwind, design tokens (dark theme, macro colors), tab bar shell, PWA manifest/icons/service worker, Supabase auth (email OTP or password), the install helper. **Deploy to Vercel early** so I can install it on my phone from day 1. Write SETUP.md steps 1–5. |
| **1. Food logging core** | DB schema + RLS, OFF + USDA server routes with caching, search, barcode scan + "not found → add product", portion sheet, quick add, recents/favorites, copy meal, saved meals, custom foods, the Today screen (calorie ring, macro bars, meal sections, date switcher, swipe to delete + undo). |
| **2. Goals and weekly score** | Onboarding, Mifflin-St Jeor targets + overrides, goal history, "day complete" toggle, the weekly score function + tests, Today's weekly card, Monday recap, score history. |
| **3. Progress** | Weight log + trend, profile, steps (manual + Shortcut ingest endpoint + token management + the in-app guide), nutrition and steps charts, range picker. |
| **4. Gym** | Exercise library seed, routines, active workout with rest timer + auto-save, summary + PRs, history, per-exercise charts, the quick check-in. |
| **5. Smart features** | AI meal photo, AI text, AI nutrition label (review sheet, daily cap), adaptive TDEE + Monday check-in card. |
| **6. Polish and fun** | Offline outbox + sync indicator, streaks/badges/confetti, empty states, loading skeletons, performance pass, accessibility pass, **data export (CSV + JSON of everything)** in settings. |
| **Later (ask me first)** | Water tracking, body measurements (waist, chest, arms, body fat %), private progress photos with a comparison slider, full recipes (ingredients → N portions), push reminders (iOS 16.4+ for Home Screen apps), light mode. |

---

## 13. Definition of done

- Installed from the Home Screen, it opens full-screen with no Safari UI, respects the notch and home indicator, and looks right in dark mode.
- I can scan a real product's barcode and log it in ≤3 taps. I can find generic foods ("chicken breast", "rice cooked") and store brands. A missing product can be added (optionally with the AI label scan) and is found instantly next time.
- Daily totals for kcal/P/C/F are correct (unit-tested), and editing a food never changes past logs.
- The weekly score, the grade and its breakdown match the formula (unit-tested with edge cases: unlogged days, goal change mid-week, cut/bulk/maintain).
- Steps arrive automatically each night through the Shortcut, and manual edits work.
- A full gym workout can be logged with previous numbers shown, survives closing the app, and detects PRs.
- No secret key appears in client bundles (verify this). RLS is on for every table.
- `README.md`, `SETUP.md` and `.env.example` are complete and written for a beginner.
