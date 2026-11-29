import { expect, test, type Page } from "@playwright/test";

// The app built WITH (fake) Supabase keys. The tests play the part of Supabase's auth server.

const SUPABASE = "https://karori-e2e.supabase.co";
const EMAIL = "me@example.com";
const PASSWORD = "correct-horse-battery";

function fakeJwt(payload: Record<string, unknown>): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.signature`;
}

interface FakeOptions {
  /** Simulate Supabase's "Confirm email" setting being on (sign-up returns no session). */
  confirmEmail?: boolean;
}

interface Calls {
  login: Array<Record<string, unknown>>;
  signup: Array<Record<string, unknown>>;
  recover: Array<{ body: Record<string, unknown>; redirectTo: string | null }>;
  updateUser: Array<Record<string, unknown>>;
  logout: number;
}

const now = () => Math.floor(Date.now() / 1000);
const user = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: EMAIL,
  app_metadata: { provider: "email" },
  user_metadata: {},
  created_at: new Date().toISOString(),
};
const accessToken = () => fakeJwt({ sub: user.id, email: EMAIL, exp: now() + 3600, aud: "authenticated", role: "authenticated" });
const session = () => ({
  access_token: accessToken(),
  token_type: "bearer",
  expires_in: 3600,
  expires_at: now() + 3600,
  refresh_token: "fake-refresh-token",
  user,
});

async function fakeSupabase(page: Page, options: FakeOptions = {}): Promise<Calls> {
  const calls: Calls = { login: [], signup: [], recover: [], updateUser: [], logout: 0 };

  await page.context().route(`${SUPABASE}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*" } });

    if (req.method() === "OPTIONS") {
      return route.fulfill({
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
        },
      });
    }
    if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "password") {
      const body = req.postDataJSON();
      calls.login.push(body);
      if (body.email !== EMAIL || body.password !== PASSWORD) {
        return json(400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
      }
      return json(200, session());
    }
    if (url.pathname === "/auth/v1/signup") {
      const body = req.postDataJSON();
      calls.signup.push(body);
      return json(200, options.confirmEmail ? { ...user, confirmation_sent_at: new Date().toISOString() } : session());
    }
    if (url.pathname === "/auth/v1/recover") {
      calls.recover.push({ body: req.postDataJSON(), redirectTo: url.searchParams.get("redirect_to") });
      return json(200, {});
    }
    if (url.pathname === "/auth/v1/user" && req.method() === "PUT") {
      calls.updateUser.push(req.postDataJSON());
      return json(200, user);
    }
    if (url.pathname === "/auth/v1/user") return json(200, user);
    if (url.pathname === "/auth/v1/logout") {
      calls.logout += 1;
      return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });
    }
    return json(404, { msg: `not faked: ${url.pathname}` });
  });
  return calls;
}

const passwordBox = (page: Page) => page.getByLabel("Password", { exact: true });

test("signed-out visitors are sent to the login screen", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/today");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
  await expect(page.getByTestId("setup-help")).toBeHidden();
});

test("log in with email and password, see my account, then sign out", async ({ page }) => {
  const calls = await fakeSupabase(page);
  await page.goto("/login");

  await page.getByLabel("Email").fill(`  ${EMAIL} `);
  await passwordBox(page).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();

  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();
  expect(calls.login[0]).toMatchObject({ email: EMAIL, password: PASSWORD });
  await expect(page.getByTestId("setup-pill")).toBeHidden();

  // Session survives a reload (stored on the phone).
  await page.reload();
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Me" }).click();
  await expect(page.getByText(EMAIL)).toBeVisible();
  await expect(page.getByText("Connected")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(calls.logout).toBe(1);

  // Logged out for real: the app sends me back to login.
  await page.goto("/today");
  await expect(page).toHaveURL(/\/login$/);
});

test("a wrong password shows a friendly error and lets me retry", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL);
  await passwordBox(page).fill("not-my-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByTestId("form-error")).toHaveText("Wrong email or password.");
  await expect(page).toHaveURL(/\/login$/);

  await passwordBox(page).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/today$/);
});

test("the password can be shown and hidden", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/login");
  await passwordBox(page).fill("secret-words");
  await expect(passwordBox(page)).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(passwordBox(page)).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(passwordBox(page)).toHaveAttribute("type", "password");
});

test("create an account (no email confirmation) goes straight to Today", async ({ page }) => {
  const calls = await fakeSupabase(page);
  await page.goto("/login");
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expect(passwordBox(page)).toHaveAttribute("autocomplete", "new-password");

  await page.getByLabel("Email").fill(EMAIL);
  await passwordBox(page).fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByTestId("form-error")).toContainText("at least 8");
  expect(calls.signup).toHaveLength(0);

  await passwordBox(page).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/today$/);
  expect(calls.signup[0]).toMatchObject({ email: EMAIL, password: PASSWORD });
});

test("create an account when Supabase asks to confirm the email first", async ({ page }) => {
  await fakeSupabase(page, { confirmEmail: true });
  await page.goto("/login");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email").fill(EMAIL);
  await passwordBox(page).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByTestId("form-notice")).toContainText("confirm");
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("forgot password sends a reset link that comes back to /reset-password", async ({ page }) => {
  const calls = await fakeSupabase(page);
  await page.goto("/login");
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  await expect(passwordBox(page)).toBeHidden();
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByTestId("form-notice")).toContainText("Check your email");
  expect(calls.recover[0].body).toMatchObject({ email: EMAIL });
  expect(calls.recover[0].redirectTo).toBe("http://127.0.0.1:3101/reset-password");
  // The implicit flow is used, so the link works even though it opens in Safari.
  expect(calls.recover[0].body.code_challenge ?? null).toBeNull();
});

test("the reset link lets me choose a new password", async ({ page }) => {
  const calls = await fakeSupabase(page);
  const hash = new URLSearchParams({
    access_token: accessToken(),
    expires_in: "3600",
    expires_at: String(now() + 3600),
    refresh_token: "fake-refresh-token",
    token_type: "bearer",
    type: "recovery",
  }).toString();
  await page.goto(`/reset-password#${hash}`);

  const newPassword = page.getByLabel("New password");
  await expect(newPassword).toBeVisible();
  await newPassword.fill("short");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByTestId("form-error")).toContainText("at least 8");

  await newPassword.fill("a-brand-new-password");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByTestId("reset-done")).toContainText("Your password is changed");
  expect(calls.updateUser[0]).toMatchObject({ password: "a-brand-new-password" });
});

test("an expired reset link explains what to do", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired");
  await expect(page.getByTestId("reset-invalid")).toContainText("expired");
  await expect(page.getByTestId("reset-invalid")).toContainText("Forgot password?");
});

test("an invalid email is caught before sending", async ({ page }) => {
  const calls = await fakeSupabase(page);
  await page.goto("/login");
  await page.getByLabel("Email").fill("me@example");
  await passwordBox(page).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByTestId("form-error")).toContainText("doesn't look right");
  expect(calls.login).toHaveLength(0);
});
