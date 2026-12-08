import { expect, test } from "@playwright/test";
import { accounts } from "../e2e-data";
import { logIn } from "./helpers";

test("a regular user cannot use the admin area", async ({ page }) => {
  await logIn(page, accounts().owner);
  await page.goto("/admin");
  await expect(page.getByText("This area is for Atlinky administrators.")).toBeVisible();
});

test("an admin sees metrics and the user list", async ({ page }) => {
  await logIn(page, accounts().admin);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByText("Open abuse reports")).toBeVisible();

  await page.goto("/admin/users");
  await page.getByLabel("Search by email").fill(accounts().owner);
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("cell", { name: accounts().owner })).toBeVisible();
});
