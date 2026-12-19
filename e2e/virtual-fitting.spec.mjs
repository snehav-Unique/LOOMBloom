import { accounts } from "./auth.mjs";
import { expect, test } from "@playwright/test";

test("fitting room shows an honest offline sample and sends a photo only after consent", async ({ page, isMobile }) => {
  await page.goto("/");
  await accounts(page)("customer");
  await page.getByRole("button", { name: "Ilkal: where two warps meet" }).click();
  const detail = page.getByRole("dialog");
  await detail.getByRole("button", { name: "Buy this saree" }).click();
  await detail.getByRole("button", { name: "Virtual fitting room" }).click();
  const requests = [];
  await page.route("**/api/fitting", async (route) => {
    if (route.request().method() === "GET") return route.continue();
    requests.push(route.request().postDataJSON());
    await route.fulfill({ status: 503, json: { error: "The try-on GPU has no quota available." } });
  });

  await detail.getByRole("button", { name: "See sample try-on" }).click();
  await expect(detail.getByText("Pre-rendered Ilkal sample · not a live fit")).toBeVisible();
  await expect(detail.getByAltText("Saree try-on preview")).toBeVisible();
  if (isMobile) {
    await detail.getByRole("button", { name: "Original", exact: true }).click();
    await expect(detail.getByAltText("Original full-length photo")).toBeVisible();
    await expect(detail.getByAltText("Saree try-on preview")).not.toBeVisible();
    await detail.getByRole("button", { name: "Try-on", exact: true }).click();
    await expect(detail.getByAltText("Saree try-on preview")).toBeVisible();
  }
  expect(requests).toHaveLength(0);

  await detail.getByLabel("Choose full-length photo").setInputFiles("assets/fitting/fitting-demo-person.jpg");
  await expect(detail.getByText(/Full-body photo ready|Local pose check is unavailable/)).toBeVisible({ timeout: 30000 });
  await expect(detail.getByRole("button", { name: "Generate try-on" })).toBeDisabled();
  expect(requests).toHaveLength(0);
  await detail.getByRole("checkbox", { name: /Send this photo to the FASHN/ }).check();
  await detail.getByRole("button", { name: "Generate try-on" }).click();
  await expect(detail.getByText("The try-on GPU has no quota available.")).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ listingId: "l_ilkal", sharePhoto: true, photo: expect.stringMatching(/^data:image\/jpeg;base64,/) });
  await expect(detail.getByAltText("Original full-length photo")).toBeVisible();
  await expect(detail.getByAltText("Saree try-on preview")).not.toBeVisible();

  await detail.getByLabel("Height").fill("165");
  await detail.getByLabel("Bust").fill("90");
  await detail.getByRole("button", { name: "Get fit guidance" }).click();
  await expect(detail.getByText(/Local fit guidance: Measure waist, hip/)).toBeVisible();
  await detail.getByRole("button", { name: "Back to product" }).click();
  await expect(detail.getByRole("button", { name: /Order one/ })).toBeVisible();
});
