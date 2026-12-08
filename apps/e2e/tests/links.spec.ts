import { expect, test } from "@playwright/test";
import { accounts, runId } from "../e2e-data";
import { logIn } from "./helpers";

test("a signed-in user creates a short link that redirects to its target", async ({
  page,
  request,
}) => {
  const slug = `e2e-${runId()}-promo`;
  const target = "https://example.com/e2e-landing";
  await logIn(page, accounts().owner);

  await page.getByLabel("Long URL").fill(target);
  await page.locator("#slug").fill(slug);
  await page.getByRole("button", { name: "Create short link" }).click();
  await expect(page.getByText("Your link is ready")).toBeVisible();
  await expect(page.locator(".link-short", { hasText: slug })).toBeVisible();

  const redirect = await request.get(`/r/${slug}`, { maxRedirects: 0 });
  expect(redirect.status()).toBe(302);
  expect(redirect.headers()["location"]).toBe(target);
});

test("a taken back-half is reported to the user", async ({ page }) => {
  const slug = `e2e-${runId()}-promo`;
  await logIn(page, accounts().owner);
  await page.getByLabel("Long URL").fill("https://example.com/other");
  await page.locator("#slug").fill(slug);
  await page.getByRole("button", { name: "Create short link" }).click();
  await expect(page.locator(".alert-error")).toContainText(/already taken/i);
});
