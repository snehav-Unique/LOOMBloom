import { accounts } from "./auth.mjs";
﻿import { expect, test } from "@playwright/test";

test("publish, find, request a customization and read the weaver reply", async ({ page, isMobile }) => {
  const title = isMobile ? "Mobile E2E Ilkal" : "Desktop E2E Ilkal";
  const notes = "Please use a maroon border.";
  const reply = "Maroon is available. I can finish in 15 days.";
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const signIn = accounts(page);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const findRequest = () => page.locator(".request-row").filter({ hasText: title }).getByRole("button", { name: "Open request" });

  await page.goto("/");
  await signIn("weaver");
  await button("Start in English").click();
  for (const [label, capture] of [["Choose from files", null], ["Record video", "environment"]]) {
    await expect(page.locator("#video-sources")).toBeHidden();
    await button("Product video").click();
    const picker = page.waitForEvent("filechooser");
    await button(label).click();
    const chooser = await picker;
    expect(await chooser.element().getAttribute("capture")).toBe(capture);
    await chooser.setFiles("assets/stories/sample-product.webm");
    await expect(page.locator("#media-status")).toContainText("Playable product video attached.");
  }
  await button("Use sample transcript").click();
  await button("Attach demo photo and clip").click();
  await button("Generate editable draft").click();
  await page.getByLabel("Listing title").fill(title);
  await page.getByLabel("Craft region").fill("Ilkal, Karnataka");
  await page.getByLabel("Unit price").fill("2175");
  await page.getByLabel("Lead time").fill("13");
  if (isMobile) await page.getByLabel("Story video (optional)").setInputFiles("assets/stories/sample-product.webm");
  await page.getByLabel("Allow customization").check();
  await page.locator('[name="option-border"]').fill("gold, maroon");
  await button("Review complete draft").click();
  await expect.poll(() => page.locator("video").first().evaluate((video) => video.videoWidth)).toBeGreaterThan(0);
  if (isMobile) await expect(page.getByLabel("Story video preview")).toBeVisible();
  await page.getByLabel("I approve these details and the media").check();
  await button("Approve & publish").click();
  await expect(page.getByRole("heading", { name: "Published to the marketplace" })).toBeVisible();

  await page.reload();
  await signIn("customer");
  const filterSummary = page.getByText("Filter the collection", { exact: true });
  const filters = page.locator("#shop-filters");
  if (!(await filters.isVisible())) await filterSummary.click();
  await expect(filters.getByLabel("Region")).toHaveCount(0);
  await filters.getByLabel("Max ₹ per unit").selectOption("2175");
  await page.getByLabel("Search the collection").fill(title);
  await button("Find weaves").click();
  await expect(page.getByRole("heading", { name: "Exact matches" })).toBeVisible();
  await button(title).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("₹2,175");
  await expect(dialog).toContainText("13 days lead time");
  if (isMobile) {
    await dialog.getByText("Watch the weaver’s story", { exact: true }).click();
    const storyVideo = dialog.getByLabel("Weaver’s story video");
    await expect(storyVideo).toBeVisible();
    await expect(storyVideo).toHaveAttribute("src", /^data:video\/webm;base64,/);
    await storyVideo.evaluate((video) => { video.preload = "metadata"; video.load(); });
    await expect.poll(() => storyVideo.evaluate((video) => video.videoWidth)).toBeGreaterThan(0);
  }
  await button("Customize").click();
  await dialog.getByRole("button", { name: "Maroon", exact: true }).click();
  await dialog.getByLabel("Note for the weaver").fill(notes);
  await button("Send customization request").click();
  await expect(dialog).toContainText("Awaiting weaver");
  await button("Close").click();

  await signIn("weaver");
  await page.getByRole("navigation", { name: "Weaver Studio" }).getByRole("link", { name: "Requests" }).click();
  await findRequest().click();
  await expect(dialog).toContainText(notes);
  await expect(dialog).toContainText("maroon");
  await dialog.getByLabel("Message").fill(reply);
  await button("Send message").click();
  await expect(dialog.locator(".thread li")).toContainText(reply);
  await dialog.getByLabel("Total (₹)").fill("2500");
  await dialog.getByLabel("ETA (days)").fill("15");
  await button("Send quote").click();
  await expect(dialog).toContainText("Quote ready");
  await button("Close").click();

  await signIn("customer");
  await page.getByRole("link", { name: "Requests & orders" }).click();
  await findRequest().click();
  await expect(dialog).toContainText(reply);
  await expect(dialog).toContainText("₹2,500");
  await expect(dialog).toContainText("15 days");
  expect(errors).toEqual([]);
});

test("weaver icons and sentence-by-sentence narration", async ({page}) => {
  await page.addInitScript(() => {
    window.spoken = [];
    Object.defineProperty(window, "speechSynthesis", {value: {
      getVoices: () => [{lang:"en-IN",localService:true}],
      cancel() {},
      speak(item) { window.spoken.push(item.text); window.currentLine = item; }
    }});
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  });
  await page.goto("/");
  await accounts(page)("weaver");
  await page.getByText("Start in English",{exact:true}).click();
  await expect(page.locator("#dictate svg")).toBeVisible();
  await expect(page.locator("#product-video svg")).toBeVisible();
  const read = page.locator(".studio .studio-read").first();
  await read.click();
  await expect(read).toHaveText("Stop reading");
  await page.evaluate(() => window.currentLine.onend());
  expect(await page.evaluate(() => window.spoken.slice(-2).join(" "))).toContain("Record description");
  await read.click();
  await expect(read).toHaveText("Read aloud");
});
