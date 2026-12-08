import { expect, test } from "@playwright/test";
import { accounts } from "../e2e-data";

test("home page links visitors to sign up", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: /start free/i }).first()).toBeVisible();
});

test("unknown pages show the branded 404 page", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "We could not find that page" })).toBeVisible();
});

test("an unknown short link shows a readable page, not JSON", async ({ request }) => {
  const response = await request.get("/r/no-such-link-here", { maxRedirects: 0 });
  expect(response.status()).toBe(404);
  expect(response.headers()["content-type"]).toContain("text/html");
  expect(await response.text()).toContain("This link does not exist");
});

test("security headers are present on pages", async ({ request }) => {
  const response = await request.get("/");
  const headers = response.headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
});

test("a visitor can report a live short link", async ({ page }) => {
  const { liveSlug } = accounts();
  await page.goto("/report");
  await page.getByLabel("Short link back-half").fill(liveSlug);
  await page.getByLabel("Why should we review it?").fill("Automated end-to-end report.");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Thanks. Our team will review this link.")).toBeVisible();
});
