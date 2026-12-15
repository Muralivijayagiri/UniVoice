import { expect, test } from "@playwright/test";

test.describe("Authentication Pages", () => {
  test("login page renders correctly", async ({ page }) => {
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "Welcome back" })
    ).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign up" })).toHaveCount(0);
    await expect(
      page.getByText("Need access? Contact your administrator.")
    ).toBeVisible();
  });

  test("does not expose a public sign-up route", async ({ page }) => {
    await page.goto("/register");
    await expect(page).toHaveURL("/login");
  });
});
