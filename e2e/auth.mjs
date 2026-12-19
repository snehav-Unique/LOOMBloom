import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";

export function accounts(page) {
  const users = new Map();
  return async role => {
    const existing = users.get(role);
    const credentials = existing || {role, username: "test_"+randomUUID().slice(0,12), password:randomUUID(), name:"Test "+role};
    users.set(role,credentials);
    const url = new URL(page.url());
    const response = await page.request.post("/api/auth/"+(existing?"login":"register"),{
      headers:{Origin:url.origin},data:credentials
    });
    expect(response.status()).toBe(200);
    await page.goto("/?account="+randomUUID()+"#"+role);
    await expect(page.locator("#logout")).toBeVisible();
  };
}
