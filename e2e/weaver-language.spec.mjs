import { accounts } from "./auth.mjs";
import { expect, test } from "@playwright/test";

test("Weaver Studio follows the selected UI language without a speech voice", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window,"speechSynthesis",{value:{getVoices:()=>[],cancel:()=>{}}});
  });
  await page.goto("/");
  await accounts(page)("weaver");
  await page.getByRole("button", { name: "ಕನ್ನಡದಲ್ಲಿ ಪ್ರಾರಂಭಿಸಿ" }).click();
  const main = page.getByRole("main");
  await expect(main).toHaveAttribute("lang", "kn");
  await expect(main.getByRole("heading", { name: "ನಿಮ್ಮ ನೇಯ್ಗೆಯನ್ನು ವಿವರಿಸಿ" })).toBeVisible();
  await expect(main.getByLabel("ಉತ್ಪನ್ನದ ವೀಡಿಯೊ", { exact: true })).toBeVisible();
  await expect(main.getByText("ಈ ಸಾಧನದಲ್ಲಿ ಈ ಭಾಷೆಯ ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ.", { exact: false })).toBeVisible();
  await main.getByRole("button", { name: "ಮಾದರಿ ವಿವರಣೆ ಬಳಸಿ" }).click();
  await main.getByRole("button", { name: "ಮಾದರಿ ಫೋಟೋ ಮತ್ತು ವೀಡಿಯೊ ಸೇರಿಸಿ" }).click();
  await main.getByRole("button", { name: "ತಿದ್ದಬಹುದಾದ ಕರಡು ರಚಿಸಿ" }).click();
  await expect(main.getByLabel("ಕಥೆಯ ವೀಡಿಯೊ (ಐಚ್ಛಿಕ)")).toBeVisible();

  await main.getByRole("button", { name: "ಭಾಷೆ ಬದಲಿಸಿ" }).click();
  await main.getByRole("button", { name: "తెలుగులో ప్రారంభించండి" }).click();
  await expect(main).toHaveAttribute("lang", "te");
  await expect(main.getByRole("heading", { name: "మీ నేత గురించి వివరించండి" })).toBeVisible();
  await expect(main.getByRole("button", { name: "సవరించగల ముసాయిదా తయారుచేయండి" })).toBeVisible();
  await page.goto("/#customer");
  await expect(main).not.toHaveAttribute("lang", "te");
});
