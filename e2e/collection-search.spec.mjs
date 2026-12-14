import { expect, test } from "@playwright/test";

test("collection loads in batches and search and filters update the exact matches", async ({ page }) => {
  await page.goto("/#/customer");
  const results = page.locator("#shop-results");
  const exact = results.locator(".exact-products .product");
  await expect(exact).toHaveCount(6);
  await results.getByRole("button", { name: "Load more weaves" }).scrollIntoViewIfNeeded();
  await expect(exact).toHaveCount(12);

  const search = page.getByLabel("Search the collection");
  await search.fill("tussar silk");
  await search.press("Enter");
  await expect(exact).toHaveCount(1);
  await expect(exact.locator("[data-product]").first()).toHaveAttribute("data-product", "l_tussar");
  await expect(results.getByRole("heading", { name: "Exact matches" })).toBeFocused();

  await search.fill("");
  await search.press("Enter");
  const filters = page.locator("#shop-filters");
  if (!(await filters.isVisible())) await page.getByText("Filter the collection", { exact: true }).click();
  await filters.getByLabel("Region").fill("Karnataka");
  await filters.getByLabel("Max ₹ per unit").fill("1000");
  await filters.getByRole("button", { name: "Find weaves" }).click();
  await expect(exact).toHaveCount(1);
  await expect(exact.locator("[data-product]").first()).toHaveAttribute("data-product", "l_cotton_yardage");
  await expect(results.getByText("Show alternatives")).toBeVisible();
});
