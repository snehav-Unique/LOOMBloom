import { accounts } from "./auth.mjs";
import { expect, test } from "@playwright/test";

test("customer stories have playable clips and open the matching order page", async ({ page }) => {
  await page.goto("/");
  await accounts(page)("customer");
  const cards = page.locator(".textile-card");
  const dialog = page.getByRole("dialog");
  await expect(cards).toHaveCount(6);

  for (const card of await cards.all()) {
    const clip = card.locator("video");
    const trigger = card.getByRole("button");
    const listingId = await trigger.getAttribute("data-textile-story");
    const title = await trigger.innerText();
    await expect.poll(() => clip.evaluate((video) => video.duration)).toBeCloseTo(8, 1);
    if (await card.getByText("8-sec HD preview", { exact: false }).count()) {
      expect(await clip.evaluate((video) => [video.videoWidth, video.videoHeight])).toEqual([1620, 1080]);
    }
    await expect.poll(() => clip.evaluate(async (video) => {
      await video.play();
      const frames = video.getVideoPlaybackQuality().totalVideoFrames;
      video.pause();
      return frames;
    })).toBeGreaterThan(0);
    await trigger.click();
    await expect(dialog.getByRole("heading", { name: title })).toBeVisible();
    await expect(dialog.getByRole("link", { name: /Wikipedia/ })).toBeVisible();
    await dialog.getByRole("button", { name: "Buy this saree" }).click();
    await expect(dialog.getByRole("link", { name: "Shared listing link" })).toHaveAttribute("href", new RegExp("#/c/" + listingId + "$"));
    await expect(dialog.getByRole("button", { name: /Order one/ })).toBeVisible();
    if (listingId === "l_ilkal") {
      await dialog.getByText("Watch the weaver’s story", { exact: true }).click();
      await dialog.getByRole("button", { name: "Read the textile story" }).click();
      await expect(dialog.getByRole("heading", { name: title })).toBeVisible();
      await dialog.getByRole("button", { name: "Back to product" }).click();
      await expect(dialog.getByRole("button", { name: /Order one/ })).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
  }
});
