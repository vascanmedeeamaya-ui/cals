# Setting up Karori: beginner guide

By the end of this guide, Karori runs at its own web address and is installed on your iPhone.
**Time:** about 30–45 minutes. **Cost:** free.

> 🔒 **One rule:** never paste keys or passwords into a chat, email or message, and that includes Claude.
> Only paste them where this guide tells you to.

Do the steps in order and check each one worked before moving on.
Website menus change from time to time. If a button has a slightly different name, look for the closest match.

---

## Step 1: Create the accounts

You need two free accounts. For both, **sign in with GitHub**: it's the easiest option, and it links everything together.

1. **Supabase** (stores your data and handles logging in): go to **supabase.com** → **Start your project** → **Continue with GitHub**.
2. **Vercel** (puts the app online): go to **vercel.com** → **Sign Up** → choose **Hobby** (free) → **Continue with GitHub**.
   If Vercel asks which repositories it may access, allow the **`cals`** repository.

✅ **Check:** you can open the Supabase dashboard and the Vercel dashboard.

> Later stages add two more keys: a free **USDA** key (food database, stage 1) and an **Anthropic** key (AI, stage 5). You don't need them yet.

---

## Step 2: Set up Supabase (database + login)

### 2.1 Create the project
1. In Supabase, click **New project**.
2. **Name:** `karori` (if Supabase fills in its own name, that's fine too: the name doesn't matter)
3. **Database password:** click **Generate a password**, then save it in your iPhone's **Passwords** app. You'll almost never need it.
4. **Region:** pick the one closest to where you live.
5. Click **Create new project** and wait about 2 minutes until it's ready.

### 2.2 Turn on email + password login
Karori logs you in with your **email and a password**. On iPhone, the Passwords app can create a strong password and fill it in for you.

1. Go to **Authentication** → **Sign In / Providers** (or **Providers**) → **Email**.
2. Make sure **Email** is **enabled**.
3. Turn **off** **Confirm email**, so your account works right away. (Nobody else can join, because you'll turn off new sign-ups in step 5.)
4. Click **Save**.

You don't need to change any email templates, and you don't need "custom SMTP".

### 2.3 Copy your two public values
Click the **Connect** button at the top of the project (or go to **Project Settings** → **API Keys**). You need:

| What | Looks like |
|---|---|
| **Project URL** | `https://abcdefghijkl.supabase.co` |
| **Publishable key** | starts with `sb_publishable_…` (older projects call it the **anon public** key, which starts with `eyJ…`) |

⚠️ **Don't** use the key called **secret** or **service_role**. That one must never go into the app.

Keep this tab open for step 3.

✅ **Check:** you have the Project URL and the publishable key ready to copy.

---

## Step 3: Put Karori online with Vercel

1. In Vercel, click **Add New…** → **Project**.
2. Find **`cals`** in the list and click **Import**.
3. **Framework Preset** should say **Next.js**. Leave the build settings as they are.
4. Open **Environment Variables** and add these two, one at a time. Copy the names exactly:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | your **Project URL** from 2.3 |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | your **publishable key** from 2.3 |

5. Click **Deploy** and wait 1–2 minutes.
6. When it's done, click the preview to open your app. Your address looks like **`https://cals-something.vercel.app`**. Save it somewhere: this is your app's address.
   - *Optional:* **Settings** → **Domains** lets you change it to something nicer, e.g. `karori-yourname.vercel.app`.

Good to know:
- **Every time new code is pushed, Vercel updates the app by itself** (it takes about 1–2 minutes).
- If you **change an environment variable** later, you must redeploy: **Deployments** → **⋯** next to the latest one → **Redeploy**.

✅ **Check:** opening your address shows the Karori login screen **without** the yellow "Setup not finished" box.

---

## Step 4: Install Karori on your iPhone and log in

1. On your iPhone, open **Safari** (it must be Safari) and go to your app's address.
2. Tap the **Share** button (the square with an arrow pointing up) → scroll down → **Add to Home Screen** → **Add**.
3. Go to your Home Screen and **open Karori from its icon**.
   On iPhone, the installed app and Safari keep separate logins. Always log in **inside the installed app**.
4. Tap **Create an account** → type your email → tap the password field and choose the **suggested strong password** (your iPhone saves it in Passwords) → **Create account**.

✅ **Check:** you land on **Today**, and the **Me** tab shows your email and **Database: Connected**.

---

## Step 5: Lock it down (only you can use it)

Your app's address is public, so turn off new sign-ups now that your account exists:

1. **Supabase** → **Authentication** → **Sign In / Providers** (or **Settings**).
2. Turn **off** **Allow new users to sign up** → **Save**.
3. **Authentication** → **URL Configuration** → set **Site URL** to your app's address → **Save**.
4. On the same page, under **Redirect URLs**, click **Add URL** and add your address followed by `/**`
   (for example `https://cals-something.vercel.app/**`) → **Save**. This lets "Forgot password?" links open the app.

✅ **Check:** you can still log out and log back in. Nobody else can create an account.

---

## Step 6: Set up the database tables (do this again after each stage that changes the database)

This creates Karori's tables and their security rules. Stages 1 to 5 change the database. Running it again is safe: steps that are already done are skipped.

1. Open `supabase/manual/setup.sql` on GitHub and click **Copy raw file** (the two-squares icon next to **Raw**).
2. Open your project's SQL Editor: `https://supabase.com/dashboard/project/<your-project-id>/sql/new`.
3. Click into the editor, paste (**Ctrl/Cmd + V**), then click **Run**.
4. If Supabase warns that a table has no Row Level Security, choose **Run and enable RLS**. (That's Karori's private bookkeeping table, which visitors can't reach anyway.)
5. ✅ The results show a row for each setup step: `20261129000001_food_logging`, `20261130000001_goals_and_score`, `20261130000002_steps_and_shortcut`, `20261130000003_gym` and `20261130000004_ai_and_checkins`.

> If Karori shows **"Database update needed"** at the bottom of the screen, this step is the fix.

## Step 7: Add the USDA key to Vercel (generic foods)

The free USDA key (from **api.data.gov/signup**, sent by email) powers searches for generic foods like chicken, rice and bananas.

1. **Vercel** → your project → **Settings** → **Environment Variables**.
2. Add **Key** `USDA_API_KEY` with your key as the **Value** → **Save**.
3. **Deployments** → **⋯** next to the newest one → **Redeploy**.

✅ In Karori, tap **＋** → **Search**, type `banana`, and "Generic foods" shows results.

## Step 8: Send your steps from Apple Health (iPhone Shortcut)

Web apps can't read Apple Health, so a Shortcut on your iPhone sends your steps to Karori each time you open an app you use every day. Karori shows the same steps (with copy buttons) in **Me → Apple Health**.

**8.1 Make your key**

1. In Karori: **Me** → **Apple Health** → **Make my key**.
2. Keep that screen open: you'll copy the **key** and the **steps address** from it. The key is shown only once. If you lose it, make a new one (and revoke the old one there).

**8.2 Build the automation** (in the **Shortcuts** app)

1. **Automation** tab (bottom) → **+** → **App**.
2. Choose an app you open every day (like WhatsApp or Instagram), tick **Is Opened**, pick **Run Immediately**, and turn off **Notify When Run** → **Next** → **New Blank Automation**.
3. Add the action **Find Health Samples**. Set Type to **Steps**, Start Date **is today**, and Group By **Day**.
4. Add **Calculate Statistics** → **Sum**.
5. Add **Get Contents of URL**. Paste the steps address as the URL, then tap **Show More**:
   - Method: **POST**
   - Headers → **Add new header**: key `Authorization`, value `Bearer`, a space, then paste your key
   - Request Body: **JSON** → **Add new field** → **Number**: key `steps`, value: tap it and choose **Statistics**
6. Tap **Done**.

Why an app and not a time like 23:30? iPhone keeps Health data locked while the phone is locked, so a time-based Shortcut fails whenever the phone is asleep at that moment. Opening an app means the phone is unlocked, so it always works, and your steps update every time you open that app.

✅ **Check:** open the automation and tap ▶ to run it once. In Karori, today's **Steps** tile shows your steps, and **Me → Apple Health** shows the key as used.

> Optional: also make a **Time of Day** automation (say 23:30) with the same actions. It only works if the phone happens to be unlocked then, so keep the app one as well. You can always type or change steps by hand: tap the Steps tile on Today.
> Smart scale? The same recipe sends weight: Type **Weight** (no Group By), **Calculate Statistics → Average**, the weight address from the same screen, and a Number field named `kg`.

## Step 9 (optional): Turn on the AI features (Anthropic key)

Karori works fully without this. AI photo, "Describe a meal" and label scans use Claude through an Anthropic API account, which is pay-as-you-go and separate from a Claude Pro subscription (each estimate costs a few US cents). Until a key is added, those buttons are hidden.

> Free alternative: ask the Claude app for the calories and macros of your meal, then log them with **＋ → Quick add calories**.

1. Go to **console.anthropic.com** and sign up (or log in).
2. **Billing** → add a small amount of prepaid credit (for example $5).
3. **Limits** (or **Spend limits**) → set a **monthly spend limit** you're comfortable with (for example $5). This is your safety net: Anthropic stops at that amount.
4. **API keys** → **Create key**, name it `Karori`, and copy it. You'll only see it once.
5. **Vercel** → your project → **Settings** → **Environment Variables** → **Key** `ANTHROPIC_API_KEY`, paste the key as the **Value** → **Save**.
6. **Deployments** → **⋯** next to the newest one → **Redeploy**.

✅ In Karori, tap **＋** → **Describe a meal (AI)**, type `two eggs and toast`, tap **Estimate**, and a review appears.

> Karori also limits itself to **40 AI requests a day** (change it in **Me → Daily AI limit**). It uses Claude Opus 5.5 by default; to use another model, add `ANTHROPIC_MODEL` on Vercel (for example `claude-sonnet-5-5`, which costs less).

---

## Troubleshooting

| Problem | Fix |
|---|---|
| The yellow **"Setup not finished"** box still shows | The environment variables are missing or misspelled. Check the names in Vercel exactly (step 3.4), then **Redeploy**. |
| **"Too many tries"** | Wait a minute (or up to an hour for emails), then try again. |
| **"Wrong email or password"** | Let your iPhone fill in the saved password (tap the password field → the key icon). Or tap **Forgot password?**. |
| **Forgot password** | Tap **Forgot password?** in the app. Open the email, tap the link, choose a new password, then log in in the Home Screen app. The free email service only sends to your own Supabase account's email, so use that address. Check spam. |
| **"New accounts are turned off"** | Sign-ups were turned off before your account was created. Turn them on (step 5), create the account, then turn them off again. |
| Logged in in Safari, but the app asks me to log in | Expected: they're separate on iPhone. Log in inside the Home Screen app (your saved password fills in). |
| **"Waiting to sync"** at the bottom | Food you logged without signal is safe on the phone. It sends itself once you're online again (or tap the pill). |
| The app didn't update after a change | Close Karori completely (swipe it away in the app switcher) and open it again. |
| Steps don't change at night (a **Time of Day** automation) | The iPhone was locked, and Health data can't be read then. Use the **App → Is Opened** trigger from 8.2 (keep the night one too if you like). **Me → Apple Health** shows when each key was last used. |
| The Shortcut says **"Missing token"** or **"not valid"** | Check the header: key `Authorization`, value `Bearer` + a space + your key. If the key was revoked or lost, make a new one in **Me → Apple Health** and paste it into the Shortcut. |
| The Shortcut says **"needs the stage 3 update"** | Run step 6 again (copy, paste, Run). |
| AI says **"isn't set up yet"** | Add `ANTHROPIC_API_KEY` on Vercel and redeploy (step 9). |
| AI says **"out of credit"** or the key isn't working | Add credit or make a new key in the Anthropic Console, update it on Vercel, redeploy. |
| Supabase says the project is **paused** | Free projects pause after about a week of no use. Open the Supabase dashboard → **Restore project**. Using Karori regularly keeps it awake. |

---

## Every setting in one place

| Variable | Where it goes | What it's for | Stage |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel (and `.env.local` for local development) | Your Supabase project address | 0 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel (and `.env.local`) | Public key for login + data (safe to expose: the database's security rules protect your data) | 0 |
| `USDA_API_KEY` | Vercel only (secret) | Generic foods database | 1 |
| `OFF_USER_AGENT` | Vercel only | Identifies the app to Open Food Facts | 1 |
| `ANTHROPIC_API_KEY` | Vercel only (secret) | AI meal estimates and label scans | 5 |
| `ANTHROPIC_MODEL` | Vercel only (optional) | Which Claude model the AI features use (default `claude-opus-5-5`) | 5 |

`.env.example` lists them all with no real values.

---

## For developers (optional)

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

See `README.md` for tests and project structure.
