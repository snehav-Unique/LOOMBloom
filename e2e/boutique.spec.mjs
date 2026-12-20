import { test, expect } from "@playwright/test";
import { accounts } from "./auth.mjs";

test("boutique catalogue filters and price ranges", async ({page}) => {
  await page.goto("/");
  await accounts(page)("boutique");
  const form = page.locator("#sourcing-form");
  await expect(form.locator("select")).toHaveCount(4);
  await expect(form.locator('[name=region],[name=garment]')).toHaveCount(0);
  await expect(form.locator('[name=deadline]')).toBeVisible();
  await page.locator("#brief-example").click();
  await page.locator("#brief button[type=submit]").click();
  await expect(form.locator("[name=budget]")).toHaveValue("1:2500");
  await expect(form.locator("[name=quantity]")).toHaveValue("10");
  await form.locator("[name=quantity]").selectOption("other");
  await form.locator("[name=exactQuantity]").fill("7");
  await form.locator("[name=budget]").selectOption("2001:3000");
  const pending = page.waitForResponse(r => r.url().endsWith("/api/sourcing"));
  await form.locator("button").click();
  const response = await pending;
  expect(response.status()).toBe(200);
  const input = response.request().postDataJSON();
  expect(input).toMatchObject({quantity:7,minBudget:2001,budget:3000});
  expect(input).not.toHaveProperty("region");
  expect(input).not.toHaveProperty("garment");
});
