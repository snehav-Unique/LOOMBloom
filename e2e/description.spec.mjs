import {test,expect} from "@playwright/test";
import {accounts} from "./auth.mjs";

test("multilingual sample descriptions progress without media and accept it before review",async({page})=>{
  await page.goto("/");
  await accounts(page)("weaver");
  for(const [index,lang,kind,price] of [[0,"en","saree","2200"],[1,"kn","saree","4800"],[2,"te","fabric","420"]]){
    await page.reload();
    await page.locator('[data-language="'+lang+'"]').click();
    await page.locator("#description-example").selectOption(String(index));
    await page.locator("#sample-text").click();
    await expect(page.locator("#description-summary")).toContainText(Number(price).toLocaleString("en-IN"));
    await page.locator("#describe-form [type=submit]").click();
    await expect(page.locator("#edit-form")).toBeVisible();
    await expect(page.locator("[name=garment]")).toHaveValue(kind);
    await expect(page.locator("[name=price]")).toHaveValue(price);
    await page.locator("#edit-form [type=submit]").click();
    await expect(page.locator("#product-video")).toBeFocused();
    await page.locator("#sample-media").click();
    await page.locator("#edit-form [type=submit]").click();
    await expect(page.locator("#edit-form")).toHaveCount(0);
  }
});

test("a weaver can type a description and keep edits when going back",async({page})=>{
  await page.goto("/");
  await accounts(page)("weaver");
  await page.locator('[data-language="en"]').click();
  await page.locator("#transcript").fill("Blue cotton saree. Price ₹2500. Ready in 12 days.");
  await expect(page.locator("#description-summary")).toContainText("2,500");
  await page.locator("#describe-form [type=submit]").click();
  await page.locator("[name=title]").fill("Blue river cotton");
  await page.locator("#back").click();
  await page.locator("#describe-form [type=submit]").click();
  await expect(page.locator("[name=title]")).toHaveValue("Blue river cotton");
});
