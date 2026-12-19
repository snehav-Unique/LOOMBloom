import {expect,test} from "@playwright/test";
import { accounts } from "./auth.mjs";

test("exact material, texture and price", async ({page})=>{
  await page.goto("/#/customer");
  const search=page.getByLabel("Search the collection");
  const sort=page.locator("#collection-sort");
  await expect(sort.locator("option")).toHaveCount(2);
  for(const [term,key] of [["cotton","cotton"],["silk cotton","silkcotton"],["silk","silk"]]){
    await search.fill(term);
    await search.press("Enter");
    await sort.selectOption("texture");
    const cards=page.locator("#shop-results .exact-products .product");
    await expect(cards.first()).toBeVisible();
    while(await page.locator(".collection-pager button:visible").count()){
      await page.locator(".collection-pager button").evaluate(b=>b.click());
      await page.waitForTimeout(400);
    }
    const ids=await cards.evaluateAll(nodes=>nodes.map(n=>n.querySelector("[data-product]").dataset.product));
    expect(ids).toEqual(await page.evaluate(k=>Store.published().filter(l=>l.fabric===k).sort((a,b)=>{
      const field=k==="silkcotton"?"mixed":k;
      return (textureScores[b.id]?.[field] ?? -1)-(textureScores[a.id]?.[field] ?? -1);
    }).map(l=>l.id),key));
    await sort.selectOption("cost");
    const prices=await cards.evaluateAll(nodes=>nodes.map(n=>Store.listing(n.querySelector("[data-product]").dataset.product).price));
    expect(prices).toEqual([...prices].sort((a,b)=>a-b));
  }
});

test("studio story reaches visitors and can be removed",async({page,browser})=>{
  await page.goto("/");
  await accounts(page)("weaver");
  await page.getByRole("link", {name:"Video story"}).click();
  const studio=page.locator("#studio-story");
  await studio.locator("input").setInputFiles("assets/stories/sample-product.webm");
  await studio.getByText("Publish story").click();
  await expect(studio).toContainText("Published to");
  const guest=await browser.newPage();
  await guest.goto(new URL("/#/customer",page.url()).href);
  const clip=guest.locator('.artisan-feed video[src^="/api/stories/"]').first();
  await expect(clip).toBeVisible();
  await expect.poll(()=>clip.evaluate(v=>v.duration)).toBeGreaterThan(0);
  await studio.getByText("Remove story").click();
  await expect(studio).toContainText("Story removed");
  await guest.close();
});

test("guest half-body mirror with local camera stream",async({page})=>{
  await page.route("**/vision/**",r=>r.abort());
  await page.route("https://cdn.jsdelivr.net/**",r=>r.abort());
  await page.goto("/#/customer");
  await page.evaluate(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{
      const canvas=document.createElement("canvas"); canvas.width=480;canvas.height=720;
      setInterval(()=>canvas.getContext("2d").fillRect(0,0,480,720),60);
      return canvas.captureStream(15);
    };
  });
  await page.locator('[data-product="l_ilkal"]').first().click();
  await page.locator("#mirror").click();
  await page.locator("#fitting-camera-on").click();
  await expect(page.locator("#mirror-fit")).toBeVisible();
  for (const mode of ["upper","lower"]){
    await page.locator("#mirror-fit").selectOption(mode);
    await expect.poll(()=>page.locator("#fitting-drape").evaluate(c=>c.getContext("2d").getImageData(240,360,1,1).data[3])).toBeGreaterThan(0);
  }
  expect(await page.evaluate(async()=>{
    const c=document.createElement("canvas");c.width=480;c.height=720;
    const draw=LiveDrape.mesh(c,Store.listing("l_ilkal"));
    await new Promise(r=>setTimeout(r,400));
    const frame = (span,y) => {
      const p=[];
      p[0]={x:.5,y:.2,visibility:1,z:0};
      if (span) for (const j of [0,1]) p[11+j]={x:.5+(.5-j)*span,y,visibility:1,z:0};
      draw(p);
      const data=c.getContext("2d").getImageData(0,0,480,720).data;
      let left=480,right=-1;
      for(let i=3;i<data.length;i+=4) if(data[i]>100) {
        const x=(i-3)/4%480;
        left=Math.min(left,x);right=Math.max(right,x);
      }
      return Math.max(0,right-left+1);
    };
    const small=frame(.22,.4), large=frame(.48,.4);
    if (!small || large<small*1.5 || frame(0) || frame(.4,.21)) throw Error("Incorrect torso tracking");
    return [11,23,25].map(i=>{
      const p=[];p[i]={x:.65,y:.25,visibility:1,z:0};p[i+1]={x:.35,y:.25,visibility:1,z:0};
      return draw(p);
    });
  })).toEqual([true,true,true]);
  await page.locator("#fitting-camera-off").click();
  await expect(page.locator("#fitting-camera")).toBeHidden();
});
