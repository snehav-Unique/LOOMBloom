import { test,expect } from "@playwright/test";
import { accounts } from "./auth.mjs";

test("Ilkal 3D drape rotates, changes colour and length, and sends the selected length",async({page},info)=>{
  await page.goto("/");
  await accounts(page)("customer");
  await page.locator('[data-product="l_ilkal"]').first().click();
  await page.locator("#customize").click();
  const view=page.locator("#garment garment-view");
  await expect(view.locator("canvas")).toBeVisible();
  await expect.poll(()=>view.evaluate(v=>v.renderer?.info.render.triangles||0)).toBeGreaterThan(1000);
  const shot=async()=>view.screenshot();
  const front=await shot();
  await view.screenshot({path:".loom-data/front-"+info.project.name+".png"});
  for (const focus of ["shoulder","hem",""]) {
    await page.locator('[data-focus="'+focus+'"]').click();
    await expect(view).toHaveAttribute("focus",focus);
    if (focus) {
      expect((await shot()).equals(front)).toBe(false);
      await view.screenshot({path:".loom-data/"+focus+"-"+info.project.name+".png"});
    }
  }
  await page.locator("#rotation").fill("90");
  await view.screenshot({path:".loom-data/profile-"+info.project.name+".png"});
  await page.locator("#rotation").fill("135");
  expect((await shot()).equals(front)).toBe(false);
  const rear=await shot();
  await page.locator('select[name=length]').selectOption("6 m");
  expect((await shot()).equals(rear)).toBe(false);
  const longer=await shot();
  await page.locator('select[name=body]').selectOption("indigo");
  expect((await shot()).equals(longer)).toBe(false);
  await view.screenshot({path:".loom-data/back-"+info.project.name+".png"});
  await page.getByRole("button",{name:"Send customization request"}).click();
  await expect(page.locator("#detail-body")).toContainText("Awaiting weaver");
  await expect(page.locator("#detail-body")).toContainText("6 m");
});
