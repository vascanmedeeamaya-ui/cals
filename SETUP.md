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

### 2.2 Make the login email contain a code
Karori logs you in with a **6-digit code** you type into the app, not a link. On iPhone, links open in Safari, which is separate from the installed app, so a link would log in the wrong place.

1. Go to **Authentication** → **Emails** (it may be called **Email Templates**).
2. Open the **Magic Link** template.
   - **Subject:** `Your Karori code`
   - **Body:** delete what's there and paste this:
     ```html
     <h2>Your Karori code</h2>
     <p>Type this code into the app:</p>
     <p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
     <p>It expires in 1 hour. If you didn't ask for it, you can ignore this email.</p>
     ```
   - Click **Save**.
3. Open the **Confirm signup** template and paste the same subject and body (your very first login may use this one). Click **Save**.

> ⚠️ **Use the same email as your Supabase account when you log in to Karori.** Supabase's free
> built-in email service only sends to the email addresses of members of your own Supabase organization.

### 2.3 Check that email login is on
**Authentication** → **Sign In / Providers** (or **Providers**) → **Email** should be **enabled**. It's on by default.

### 2.4 Copy your two public values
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
   | `NEXT_PUBLIC_SUPABASE_URL` | your **Project URL** from 2.4 |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | your **publishable key** from 2.4 |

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
4. Type your email → **Send me a code** → check your email → type the code → **Log in**.

✅ **Check:** you land on **Today**, and the **Me** tab shows your email and **Database: Connected**.

---

## Step 5: Lock it down (only you can use it)

Your app's address is public, so turn off new sign-ups now that your account exists:

1. **Supabase** → **Authentication** → **Sign In / Providers** (or **Settings**).
2. Turn **off** **Allow new users to sign up** → **Save**.
3. **Authentication** → **URL Configuration** → set **Site URL** to your app's address → **Save**.

✅ **Check:** you can still log out and log back in. Nobody else can create an account.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| The yellow **"Setup not finished"** box still shows | The environment variables are missing or misspelled. Check the names in Vercel exactly (step 3.4), then **Redeploy**. |
| **No email arrives** | Check spam. Make sure the Magic Link template contains `{{ .Token }}` (step 2.2). Use the **same email as your Supabase account** (the free built-in sender only emails your own organization's members). It also only sends a few emails per hour, so wait and try again. |
| **"That code didn't work"** | Codes expire after 1 hour, and only the newest code works. Tap **Resend code**. |
| **"Too many tries"** | Wait a minute (or up to an hour for emails), then try again. |
| **"This email doesn't have an account"** | Sign-ups were turned off before your account was created. Turn sign-ups on (step 5), log in once, then turn them off again. |
| Logged in in Safari, but the app asks me to log in | Expected: they're separate on iPhone. Log in inside the Home Screen app. |
| The app didn't update after a change | Close Karori completely (swipe it away in the app switcher) and open it again. |
| Supabase says the project is **paused** | Free projects pause after about a week of no use. Open the Supabase dashboard → **Restore project**. Using Karori regularly keeps it awake. |

---

## Every setting in one place

| Variable | Where it goes | What it's for | Stage |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel (and `.env.local` for local development) | Your Supabase project address | 0 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel (and `.env.local`) | Public key for login + data (safe to expose: the database's security rules protect your data) | 0 |
| `USDA_API_KEY` | Vercel only (secret) | Generic foods database | 1 |
| `OFF_USER_AGENT` | Vercel only | Identifies the app to Open Food Facts | 1 |
| `ANTHROPIC_API_KEY` | Vercel only (secret) | AI meal estimates | 5 |
| `ANTHROPIC_MODEL` | Vercel only | Which Claude model the AI features use | 5 |

`.env.example` lists them all with no real values.

---

## For developers (optional)

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

See `README.md` for tests and project structure.
