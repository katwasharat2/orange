import { randomUUID } from "node:crypto";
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

  const extraction = await request.post("/api/extract", {
    data: { notes: "synthetic notes" },
  });
  expect(extraction.status()).toBe(401);
  expect(extraction.headers()["cache-control"]).toContain("no-store");

  await page.goto("/dashboard");
  await expect(page).toHaveURL("/sign-in");
  await expect(
    page.getByRole("heading", { name: "Sign in to your workspace" }),
  ).toBeVisible();
});

test("extracts and edits candidate details after Google sign-in, then revokes the session", async ({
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
  const recruiterEmail = /^recruiter\+[0-9a-f-]+@example\.test$/;
  await expect(page.getByText(recruiterEmail)).toBeVisible();

  const dashboard = await page.request.get("/dashboard");
  expect(dashboard.headers()["cache-control"]).toContain("no-store");

  const session = await page.request.get("/api/auth/get-session");
  expect(await session.json()).toMatchObject({
    user: { email: expect.stringMatching(recruiterEmail) },
  });
  const cookieHeader = (await page.context().cookies())
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");

  const origin = new URL(page.url()).origin;
  const rejectedOrigin = await page.request.post("/api/extract", {
    headers: { origin: "https://example.test" },
    data: { requestId: randomUUID(), notes: "Synthetic candidate" },
  });
  expect(rejectedOrigin.status()).toBe(403);

  const oversized = await page.request.post("/api/extract", {
    headers: { origin },
    data: { requestId: randomUUID(), notes: "x".repeat(70_000) },
  });
  expect(oversized.status()).toBe(413);

  const badResponse = await page.request.post("/api/extract", {
    headers: { origin },
    multipart: { requestId: randomUUID(), notes: "Malformed response fixture" },
  });
  expect(badResponse.status()).toBe(422);
  expect(await badResponse.json()).toMatchObject({
    error: { code: "INVALID_MODEL_OUTPUT" },
  });

  await page.getByRole("button", { name: "Use sample" }).click();
  const submitted = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname === "/api/extract" &&
      request.method() === "POST",
  );
  await page.getByRole("button", { name: "Extract details" }).click();
  const lastRequest = await submitted;
  await expect(page.getByLabel("Full name")).toHaveValue("River Example");
  await expect(
    page.getByText("Expected CTC: 16 LPA", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Expected CTC: 18 LPA", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Conflict", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Official notice (days)")).toHaveValue("60");
  await page.getByLabel("Expected CTC (LPA)").fill("17");
  await expect(page.getByText("Edited", { exact: true })).toBeVisible();

  const duplicate = await page.request.post("/api/extract", {
    headers: { origin },
    data: lastRequest.postDataJSON(),
  });
  expect(duplicate.status()).toBe(409);

  const exhausted = await page.request.post("/api/extract", {
    headers: { origin },
    data: { requestId: randomUUID(), notes: "Candidate: Sky Example" },
  });
  expect(exhausted.status()).toBe(429);
  expect(await exhausted.json()).toMatchObject({
    error: { code: "MONTHLY_LIMIT" },
  });

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");

  const revokedSession = await page.request.get("/api/auth/get-session", {
    headers: { cookie: cookieHeader },
  });
  expect(await revokedSession.json()).toBeNull();

  await page.goto("/dashboard");
  await expect(page).toHaveURL("/sign-in");
});
