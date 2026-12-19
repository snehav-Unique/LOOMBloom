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
  await expect(results.locator(".collection-count")).toContainText("of 8 weaves");
  await expect(exact.locator('img[src^="collection-saree_64.jpg"]')).toBeVisible();
  await expect(exact.locator("[data-product]").first()).toHaveAttribute("data-product", "l_tussar");
  await expect(results.getByRole("heading", { name: "Exact matches" })).toBeFocused();

  await search.fill("");
  await search.press("Enter");
  const filters = page.locator("#shop-filters");
  if (!(await filters.isVisible())) await page.getByText("Filter the collection", { exact: true }).click();
  await expect(filters.getByLabel("Region")).toHaveCount(0);
  for (const key of ["fabric","colour","budget"]) {
    const menu = filters.locator('select[name="'+key+'"]');
    const actual = await menu.evaluate(el => [...el.options].map(o => o.value).filter(Boolean));
    const expected = await page.evaluate(key => [...new Set(Store.published().flatMap(l =>
      key === "colour" ? l.colours : key === "budget" ? l.price : l.fabric).filter(Boolean).map(String))],key);
    expect([...actual].sort()).toEqual(expected.sort());
    if (key === "budget") expect(actual.map(Number)).toEqual(actual.map(Number).sort((a,b)=>a-b));
  }
  await filters.getByLabel("Fabric", {exact:true}).selectOption("cotton");
  await filters.getByLabel("Colour", {exact:true}).selectOption("indigo");
  await filters.getByLabel("Max ₹ per unit").selectOption("420");
  await filters.getByRole("button", { name: "Find weaves" }).click();
  await expect(exact).toHaveCount(1);
  await expect(exact.locator("[data-product]").first()).toHaveAttribute("data-product", "l_cotton_yardage");
  await expect(results.getByText("Show alternatives")).toBeVisible();
});
