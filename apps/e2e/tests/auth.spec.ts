import { expect, test } from "@playwright/test";
import { accounts } from "../e2e-data";
import { logIn } from "./helpers";

test("a wrong password is refused without revealing which part was wrong", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(accounts().owner);
  await page.getByLabel("Password", { exact: true }).fill("not-the-right-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator(".alert-error")).toHaveText(/Email or password is incorrect/);
});

test("the right password opens the dashboard", async ({ page }) => {
  await logIn(page, accounts().owner);
  await expect(page.getByRole("link", { name: "Billing" })).toBeVisible();
});

test("signed-out visitors are sent to log in from the dashboard", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=\/dashboard/);
});
