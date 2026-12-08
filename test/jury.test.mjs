import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { test } from "node:test";
import { agentDraft } from "../lyzr.mjs";
import { sourceMatches, validRequirements } from "../sourcing.mjs";

const base = {
  weaverId: "w_demo", published: true, garment: "saree", region: "Karnataka",
  fabric: "cotton", colours: ["blue"], price: 2350, minQty: 10, capacity: 40, leadDays: 14
};
const brief = { garment: "saree", region: "Karnataka", fabric: "cotton", colour: "blue", budget: 2500, quantity: 10, deadline: "2026-12-29" };

test("sourcing keeps hard constraints and hides ranking internals", () => {
  const listings = [
    { ...base, id: "eligible" },
    { ...base, id: "budget", price: 2501 },
    { ...base, id: "capacity", capacity: 9 },
    { ...base, id: "date", leadDays: 22 },
    { ...base, id: "region", region: "Telangana" },
    { ...base, id: "unknown", minQty: null },
    { ...base, id: "unpublished", published: false }
  ];
  const result = sourceMatches({ listings }, brief, new Date(2026, 11, 8, 12).getTime());
  assert.deepEqual(result.exact, [{ id: "eligible", differences: [] }]);
  assert.deepEqual(Object.fromEntries(result.alternatives.map((item) => [item.id, item.differences[0]])), {
    budget: "Over budget", capacity: "Insufficient batch capacity", date: "Needed-by date cannot be met",
    region: "Different region", unknown: "Minimum order unknown"
  });
  assert.doesNotMatch(JSON.stringify(result), /score|weight|rank/);
  assert.equal(validRequirements(brief), true);
  assert.equal(validRequirements({ ...brief, budget: "2500" }), false);
  assert.equal(validRequirements({ ...brief, deadline: "2026-02-30" }), false);
});

test("Lyzr errors and malformed drafts preserve demo fallback", async (context) => {
  const environments = ["LYZR_API_KEY", "LYZR_LISTING_AGENT_ID"];
  const previous = environments.map((name) => process.env[name]);
  context.after(() => environments.forEach((name, i) => {
    if (previous[i] === undefined) delete process.env[name];
    else process.env[name] = previous[i];
  }));
  const input = { task: "listing", text: "Red cotton saree", language: "en" };
  process.env.LYZR_API_KEY = "";
  process.env.LYZR_LISTING_AGENT_ID = "";
  assert.equal((await agentDraft(input)).mode, "demo");
  process.env.LYZR_API_KEY = "placeholder-for-test";
  process.env.LYZR_LISTING_AGENT_ID = "fixture-agent";
  const fake = context.mock.method(globalThis, "fetch", async () => { throw new Error("Unavailable"); });
  assert.equal((await agentDraft(input)).mode, "demo");
  fake.mock.mockImplementation(async () => ({ ok: true, json: async () => ({ response: '{"title":"Incomplete"}' }) }));
  assert.equal((await agentDraft(input)).mode, "demo");
  assert.equal((await agentDraft({ ...input, text: "Contact maker@example.com" })).mode, "demo");
  assert.equal(fake.mock.callCount(), 2);
});

test("SQLite API rejects locked customization, early payment, and publication without video", { timeout: 10000 }, async (context) => {
  const server = spawn(process.execPath, ["server.mjs"], {
    env: { ...process.env, PORT: "0", LOOM_DATABASE: ":memory:" },
    stdio: ["ignore", "pipe", "inherit"]
  });
  context.after(() => server.kill());
  const [line] = await once(server.stdout, "data");
  const origin = String(line).match(/http:\/\/localhost:\d+/)?.[0];
  assert.ok(origin);
  const catalogue = [{ ...base, id: "l_locked" }, { ...base, id: "l_open", options: { border: ["gold"] } }];
  const snapshot = { v: 1, listings: catalogue, messages: [], stories: [], weavers: {}, buyers: {} };
  const put = (revision, data) => fetch(origin + "/api/marketplace", {
    method: "PUT", headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ revision, data })
  });
  assert.equal((await put(0, snapshot)).status, 200);
  const request = {
    id: "req_test", listingId: "l_locked", weaverId: "w_demo", buyerId: "customer",
    type: "custom", status: "requested", thread: [], spec: { version: 1, zones: { border: "gold" } }
  };
  assert.equal((await put(1, { ...snapshot, messages: [request] })).status, 422);
  const incoming = { ...snapshot, messages: [{ ...request, listingId: "l_open" }] };
  assert.equal((await put(1, incoming)).status, 200);
  assert.equal((await put(2, { ...incoming, messages: [{ ...incoming.messages[0], status: "paid" }] })).status, 422);
  assert.equal((await put(2, { ...incoming, listings: [...catalogue, { ...base, id: "l_no_video", approvedAt: 1 }] })).status, 422);
  assert.equal((await put(1, incoming)).status, 409);
});
