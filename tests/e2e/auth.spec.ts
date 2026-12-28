import { expect, test } from "@playwright/test";

test("redirects an anonymous dashboard request and reports an empty private session", async ({
  page,
  request,
}) => {
  const response = await request.get("/dashboard", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toBe("/sign-in");

  const session = await request.get("/api/auth/get-session");
  expect(session.headers()["cache-control"]).toContain("no-store");
  expect(await session.json()).toBeNull();

  await page.goto("/dashboard");
  await expect(page).toHaveURL("/sign-in");
  await expect(
    page.getByRole("heading", { name: "Sign in to your workspace" }),
  ).toBeVisible();
});

test("signs in through the Google callback and revokes the session on sign-out", async ({
  page,
}) => {
  await page.route(
    "https://accounts.google.com/o/oauth2/v2/auth?**",
    async (route) => {
      const authorization = new URL(route.request().url());
      expect(authorization.searchParams.get("code_challenge_method")).toBe(
        "S256",
      );
      const redirectUri = authorization.searchParams.get("redirect_uri");
      const state = authorization.searchParams.get("state");
      const challenge = authorization.searchParams.get("code_challenge");
      if (!redirectUri || !state || !challenge) {
        throw new Error(
          "Google authorization request is missing callback parameters.",
        );
      }

      const callback = new URL(redirectUri);
      expect(callback.pathname).toBe("/api/auth/callback/google");
      callback.searchParams.set("code", challenge);
      callback.searchParams.set("state", state);
      await route.fulfill({
        status: 302,
        headers: { location: callback.toString() },
      });
    },
  );

  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page).toHaveURL("/dashboard");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("recruiter@example.test")).toBeVisible();

  const dashboard = await page.request.get("/dashboard");
  expect(dashboard.headers()["cache-control"]).toContain("no-store");

  const session = await page.request.get("/api/auth/get-session");
  expect(await session.json()).toMatchObject({
    user: { email: "recruiter@example.test" },
  });
  const cookieHeader = (await page.context().cookies())
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");

  const revokedSession = await page.request.get("/api/auth/get-session", {
    headers: { cookie: cookieHeader },
  });
  expect(await revokedSession.json()).toBeNull();

  await page.goto("/dashboard");
  await expect(page).toHaveURL("/sign-in");
});
