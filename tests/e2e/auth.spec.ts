import { expect, test, type Page } from "@playwright/test";

// The app built WITH (fake) Supabase keys. The tests play the part of Supabase's auth server.

const SUPABASE = "https://karoki-e2e.supabase.co";
const EMAIL = "me@example.com";
const GOOD_CODE = "123456";

function fakeJwt(payload: Record<string, unknown>): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.signature`;
}

interface Calls {
  otp: Array<Record<string, unknown>>;
  verify: Array<Record<string, unknown>>;
  logout: number;
}

async function fakeSupabase(page: Page): Promise<Calls> {
  const calls: Calls = { otp: [], verify: [], logout: 0 };
  const now = Math.floor(Date.now() / 1000);
  const user = {
    id: "00000000-0000-4000-8000-000000000001",
    aud: "authenticated",
    role: "authenticated",
    email: EMAIL,
    app_metadata: { provider: "email" },
    user_metadata: {},
    created_at: new Date().toISOString(),
  };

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
    if (url.pathname === "/auth/v1/otp") {
      calls.otp.push(req.postDataJSON());
      return json(200, {});
    }
    if (url.pathname === "/auth/v1/verify") {
      const body = req.postDataJSON();
      calls.verify.push(body);
      if (body.token !== GOOD_CODE) {
        return json(403, { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" });
      }
      return json(200, {
        access_token: fakeJwt({ sub: user.id, email: EMAIL, exp: now + 3600, aud: "authenticated", role: "authenticated" }),
        token_type: "bearer",
        expires_in: 3600,
        expires_at: now + 3600,
        refresh_token: "fake-refresh-token",
        user,
      });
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

test("signed-out visitors are sent to the login screen", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/today");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: /send me a code/i })).toBeVisible();
  await expect(page.getByTestId("setup-help")).toBeHidden();
});

test("log in with an email code, see my account, then sign out", async ({ page }) => {
  const calls = await fakeSupabase(page);
  await page.goto("/login");

  await page.getByLabel("Email").fill(`  ${EMAIL} `);
  await page.getByRole("button", { name: /send me a code/i }).click();
  await expect(page.getByText(`We sent a code to ${EMAIL}`)).toBeVisible();
  expect(calls.otp).toHaveLength(1);
  expect(calls.otp[0]).toMatchObject({ email: EMAIL, create_user: true });
  await expect(page.getByRole("button", { name: /resend code in \d+s/i })).toBeDisabled();

  const codeBox = page.getByLabel("Code from the email");
  await codeBox.fill("123 456");
  await expect(codeBox).toHaveValue(GOOD_CODE);
  await page.getByRole("button", { name: "Log in" }).click();

  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();
  expect(calls.verify[0]).toMatchObject({ email: EMAIL, token: GOOD_CODE, type: "email" });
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

test("a wrong code shows a friendly error and lets me retry", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByRole("button", { name: /send me a code/i }).click();
  await page.getByLabel("Code from the email").fill("999999");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByTestId("form-error")).toContainText("didn't work");
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel("Code from the email").fill(GOOD_CODE);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/today$/);
});

test("an invalid email is caught before sending", async ({ page }) => {
  const calls = await fakeSupabase(page);
  await page.goto("/login");
  await page.getByLabel("Email").fill("me@example");
  await page.getByRole("button", { name: /send me a code/i }).click();
  await expect(page.getByTestId("form-error")).toContainText("doesn't look right");
  expect(calls.otp).toHaveLength(0);
});
