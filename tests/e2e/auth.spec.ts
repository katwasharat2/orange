import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import ExcelJS from "exceljs";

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
  expect((await request.get("/api/templates")).status()).toBe(401);
  expect((await request.post("/api/export", { data: {} })).status()).toBe(401);

  await page.goto("/dashboard");
  await expect(page).toHaveURL("/sign-in");
  await expect(
    page.getByRole("heading", { name: "Sign in to your workspace" }),
  ).toBeVisible();
});

test("imports a template, reviews a resume, and exports a spreadsheet before signing out", async ({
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
  await expect(
    page.getByText(/sent to Google Gemini as separate sources/),
  ).toBeVisible();
  await expect(page.getByText(/OpenAI may also process them/)).toBeVisible();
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

  await page.getByRole("link", { name: "Templates" }).click();
  await expect(
    page.getByRole("heading", { name: "Templates", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Use recruitment template" }).click();
  await expect(page.getByLabel("Template name")).toHaveValue(
    "Recruitment template",
  );
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(
    page.getByText("Template saved.", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "New template", exact: true }).click();
  await page.getByLabel("Template name").fill("Client tracker");
  const sourceWorkbook = new ExcelJS.Workbook();
  sourceWorkbook
    .addWorksheet("Client")
    .addRow(["Candidate", "Expected pay", "Notice", "Comment"]);
  await page.getByLabel("Import XLSX headers").setInputFiles({
    name: "synthetic-tracker.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(
      new Uint8Array(await sourceWorkbook.xlsx.writeBuffer()),
    ),
  });
  await expect(page.getByLabel("Header 2")).toHaveValue("Expected pay");
  await page.getByLabel("Candidate field 1").selectOption("fullName");
  await page.getByLabel("Candidate field 2").selectOption("expectedCtcLpa");
  await page.getByLabel("Candidate field 3").selectOption("noticePeriodDays");
  await page.getByLabel("Required column 1").check();
  await page.getByLabel("Required column 2").check();
  await page.getByRole("button", { name: "Move column 2 up" }).click();
  await expect(page.getByLabel("Header 1")).toHaveValue("Expected pay");
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(
    page.getByText("Template saved.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Dashboard" }).click();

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

  const corrupt = await page.request.post("/api/extract", {
    headers: { origin },
    multipart: {
      requestId: randomUUID(),
      file: {
        name: "synthetic-corrupt.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\ncorrupt"),
      },
    },
  });
  expect(corrupt.status()).toBe(422);
  expect(await corrupt.json()).toMatchObject({
    error: { code: "DOCUMENT_UNREADABLE" },
  });

  const textOnlyInput = {
    requestId: randomUUID(),
    notes: "Candidate: Sky Example",
  };
  const textOnly = await page.request.post("/api/extract", {
    headers: { origin },
    data: textOnlyInput,
  });
  expect(textOnly.status()).toBe(200);
  expect(await textOnly.json()).toMatchObject({
    data: {
      fields: {
        fullName: {
          value: "Sky Example",
          evidence: [{ source: "notes", quote: "Candidate: Sky Example" }],
        },
      },
    },
  });

  const docx = await page.request.post("/api/extract", {
    headers: { origin },
    multipart: {
      requestId: randomUUID(),
      file: {
        name: "synthetic-resume.docx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        buffer: await readFile(
          new URL(
            "../fixtures/documents/synthetic-resume.docx",
            import.meta.url,
          ),
        ),
      },
    },
  });
  expect(docx.status()).toBe(200);
  expect(await docx.json()).toMatchObject({
    data: {
      fields: {
        fullName: {
          value: "River Example",
          evidence: [{ source: "resume", quote: "Candidate: River Example" }],
        },
      },
    },
  });

  const file = page.getByLabel("Resume file");
  const syntheticPdf = {
    name: "synthetic-resume.pdf",
    mimeType: "application/pdf",
    buffer: await readFile(
      new URL("../fixtures/documents/synthetic-resume.pdf", import.meta.url),
    ),
  };
  await file.setInputFiles(syntheticPdf);
  await expect(
    page.getByText(syntheticPdf.name, { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Remove file" }).click();
  await expect(
    page.getByRole("button", { name: "Extract details" }),
  ).toBeDisabled();
  await file.setInputFiles(syntheticPdf);
  await page
    .getByRole("textbox", { name: /Candidate notes/ })
    .fill("Expected CTC: 18 LPA\nMight be released in 30 days");
  await page.getByRole("button", { name: "Extract details" }).click();
  await expect(page.getByLabel("Full name")).toHaveValue("River Example");
  await expect(
    page.getByText("Expected CTC: 16 LPA", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Expected CTC: 18 LPA", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Conflict", { exact: true })).toBeVisible();
  const payEvidence = page
    .getByText("Expected CTC: 16 LPA", { exact: true })
    .locator("..");
  const notesEvidence = page
    .getByText("Expected CTC: 18 LPA", { exact: true })
    .locator("..");
  await expect(payEvidence.getByText("Resume", { exact: true })).toBeVisible();
  await expect(
    notesEvidence.getByText("Screening notes", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Official notice (days)" }),
  ).toHaveValue("60");
  await page
    .getByLabel("Export template")
    .selectOption({ label: "Client tracker" });
  const approve = page.getByRole("button", { name: "Approve candidate" });
  const downloadButton = page.getByRole("button", { name: "Download XLSX" });
  await expect(approve).toBeDisabled();
  await expect(downloadButton).toBeDisabled();
  await page
    .getByText("Follow-up for required fields", { exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Follow-up message" }),
  ).toHaveValue(/Expected CTC/);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy follow-up" }).click();
  await expect(
    page.getByText("Follow-up copied.", { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "Expected CTC (LPA)",
  );
  const payInput = page.getByRole("textbox", { name: /Expected CTC/ });
  await payInput.fill("17");
  await expect(page.getByText("Edited", { exact: true })).toBeVisible();
  await page.getByLabel("Confirm Expected CTC (LPA)", { exact: true }).check();
  await approve.click();
  await expect(downloadButton).toBeEnabled();

  await payInput.fill("18");
  await expect(downloadButton).toBeDisabled();
  await page.getByLabel("Confirm Expected CTC (LPA)", { exact: true }).check();
  await approve.click();
  await page
    .getByLabel("Export template")
    .selectOption({ label: "Recruitment template" });
  await page
    .getByLabel("Export template")
    .selectOption({ label: "Client tracker" });
  await expect(downloadButton).toBeDisabled();
  await approve.click();

  const downloadPromise = page.waitForEvent("download");
  await downloadButton.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("rowready-candidates.xlsx");
  const spreadsheet = new ExcelJS.Workbook();
  await spreadsheet.xlsx.readFile(await download.path());
  const candidates = spreadsheet.worksheets[0];
  expect(candidates.getRow(1).values).toEqual([
    ,
    "Expected pay",
    "Candidate",
    "Notice",
    "Comment",
  ]);
  expect(candidates.getRow(2).getCell(1).value).toBe(18);
  expect(candidates.getRow(2).getCell(2).value).toBe("River Example");
  expect(candidates.getRow(2).getCell(3).value).toBeNull();

  await page.getByRole("button", { name: "Copy row only" }).click();
  await expect(
    page.getByText("Approved row copied.", { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "18\tRiver Example\t\t",
  );

  await page.getByRole("button", { name: "Copy with headers" }).click();
  await expect(
    page.getByText("Headers and approved row copied.", { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "Expected pay\tCandidate\tNotice\tComment\n18\tRiver Example\t\t",
  );

  const duplicate = await page.request.post("/api/extract", {
    headers: { origin },
    data: textOnlyInput,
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
