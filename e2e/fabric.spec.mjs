import {test,expect} from "@playwright/test";
import {accounts} from "./auth.mjs";
test("fabric preview and metre checkout without blocking catalogue reads",async({page})=>{
  await page.goto("/");
  await accounts(page)("customer");
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  const reads=[];
  page.on("request",req=>{if(req.method()==="GET" && req.url().endsWith("/api/marketplace")) reads.push(req.url())});
  await page.locator('[data-product="l_cotton_yardage"]').first().click();
  await page.locator("#mirror").click();
  await expect(page.locator("#fitting-measures")).toHaveCount(0);
  const preview=page.locator("#kurta-preview canvas");
  await expect(preview).toBeVisible();
  expect(await preview.evaluate(c=>c.getContext("2d").getImageData(200,250,1,1).data[3])).toBe(255);
  await page.evaluate(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{
      const c=document.createElement("canvas"); c.width=480;c.height=720;
      setInterval(()=>c.getContext("2d").fillRect(0,0,480,720),60);
      return c.captureStream(15);
    };
  });
  await page.locator("#fitting-camera-on").click();
  await expect(page.locator("#mirror-fit")).toHaveValue("auto");
  await page.locator("#mirror-fit").selectOption("upper");
  await expect.poll(()=>page.locator("#fitting-drape").evaluate(c=>c.getContext("2d").getImageData(240,360,1,1).data[3])).toBeGreaterThan(0);
  await page.locator("#fitting-camera-off").click();
  await expect(preview).toBeVisible();
  await page.locator("#fitting-back").click();
  await page.locator("#qty-more").click();
  await page.locator("#qty-more").click();
  await expect(page.locator("#order-total")).toContainText("1,260");
  // Force a stale revision to exercise an unrelated simultaneous marketplace edit.
  await page.evaluate(async()=>{
    const snapshot=await (await fetch("/api/marketplace?test=conflict")).json();
    const result=await fetch("/api/marketplace",{method:"PUT",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...snapshot,accountId:snapshot.user.id})});
    if (!result.ok && result.status!==409) throw Error("Could not simulate a concurrent change");
  });
  await page.locator("#standard").click();
  await page.locator('[data-update="pay"]').click();
  await expect(page.locator(".payment-sheet")).toContainText("3 metres");
  await page.locator(".payment-sheet [type=submit]").click();
  await expect(page.locator("#detail-body")).toContainText("Order confirmed");
  expect(reads).toEqual([]);
  await page.goto("/?verify#customer/orders");
  await expect(page.locator("#request-list")).toContainText("3 metres");
  expect(errors).toEqual([]);
});
