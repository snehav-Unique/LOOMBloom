import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { test } from "node:test";
import { agentDraft, agentIdVariable, tasks } from "../lyzr.mjs";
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

test("each Lyzr task uses its own agent and validates structured replies", async (context) => {
  const names = ["LYZR_API_KEY", ...Object.keys(tasks).map(agentIdVariable)];
  const previous = names.map((name) => process.env[name]);
  context.after(() => names.forEach((name, index) => {
    if (previous[index] === undefined) delete process.env[name];
    else process.env[name] = previous[index];
  }));
  process.env.LYZR_API_KEY = "test-placeholder";
  const examples = {
    listing: { title: "Red cotton saree", garment: "saree", price: 2200 },
    campaign: { headline: "Red cotton saree", caption: "From LoomBloom", storyboard: "Show the approved photo." },
    sourcing: { garment: "saree", deadline: "2099-01-16", quantity: 10 },
    style: { palette: "Indigo, Gold", rationale: "A contrasting festive palette." }
  };
  let session;
  context.mock.method(globalThis, "fetch", async (url, options) => {
    assert.match(url, /\/v3\/inference\/chat\/$/);
    const request = JSON.parse(options.body);
    const task = request.agent_id;
    assert.notEqual(request.session_id, session);
    session = request.session_id;
    assert.match(request.message, /Reference date: \d{4}-\d{2}-\d{2}/);
    const fields = Object.fromEntries(Object.keys(tasks[task].schema).map((key) => [key, examples[task][key] ?? null]));
    return { ok: true, json: async () => ({ response: task === "listing" ? JSON.stringify(fields) : fields }) };
  });
  for (const task of Object.keys(examples)) {
    process.env[agentIdVariable(task)] = task;
    const text = task === "style" ? '{"colours":["indigo","gold"]}' : "Synthetic saree brief";
    assert.equal((await agentDraft({ task, text, language: "en" })).mode, "live");
  }
  assert.equal((await agentDraft({ task: "style", text: '{"colours":["red"]}', language: "en" })).mode, "demo");
  examples.sourcing.deadline = "2099-02-30";
  assert.equal((await agentDraft({ task: "sourcing", text: "Synthetic brief", language: "en" })).mode, "demo");
});

test("private orders enforce ownership, locked options, checkout transitions and sign-out", {timeout:30000}, async context => {
  const server=spawn(process.execPath,["server.mjs"],{
    env:{...process.env,PORT:"0",LOOM_DATABASE:":memory:"},stdio:["ignore","pipe","inherit"]
  });
  context.after(()=>server.kill());
  const [line]=await once(server.stdout,"data");
  const origin=String(line).match(/http:\/\/localhost:\d+/)[0];
  const request=(path,cookie="",data,method="POST")=>fetch(origin+"/api/"+path,{
    method:data?method:"GET",headers:{Origin:origin,Cookie:cookie,"Content-Type":"application/json"},
    body:data?JSON.stringify(data):undefined
  });
  const register=async (username,role)=>{
    const r=await request("auth/register","",{username,password:"private-test-password",name:username,role});
    assert.equal(r.status,200);
    return r.headers.get("set-cookie").split(";")[0];
  };
  const snapshot=async cookie=>(await request("marketplace",cookie)).json();
  const put=async (cookie,state)=> (await request("marketplace",cookie,{...state,accountId:state.user.id},"PUT")).status;
  const customer=await register("first","customer");
  const other=await register("second","customer");
  const weaver=await register("weaver","weaver");
  const seller=await snapshot(weaver);
  seller.data.listings.unshift({...base,id:"l_private",title:"New weave",weaverId:seller.user.id,
    approvedAt:1,image:{kind:"svg"},styles:[],options:{}});
  assert.equal(await put(weaver,seller),422);
  seller.data.listings[0].video="sample-product.webm";
  assert.equal(await put(weaver,seller),200);
  const state=await snapshot(customer);
  const order={id:"req_order1",listingId:"l_private",weaverId:seller.user.id,buyerId:"customer",
    type:"custom",status:"requested",thread:[],spec:{version:1,zones:{border:"gold"}}};
  state.data.messages.push(order);
  assert.equal(await put(customer,state),422);
  Object.assign(order,{type:"standard",status:"accepted",spec:null,quote:{version:1,amount:2350}});
  order.requirements={quantity:3};
  assert.equal(await put(customer,state),422);
  order.quote.amount=7050;
  assert.equal(await put(customer,state),200);
  assert.equal(await put(customer,state),409);
  for(const cookie of ["",other]) assert.deepEqual((await snapshot(cookie)).data.messages,[]);
  const stranger=await snapshot(other);
  stranger.data.messages.push(order);
  assert.equal(await put(other,stranger),403);
  const inbox=await snapshot(weaver);
  assert.equal(inbox.data.messages.length,1);
  assert.equal(inbox.data.messages[0].requirements.quantity,3);
  assert.equal(inbox.data.messages[0].quote.amount,7050);
  inbox.data.messages[0].status="paid";
  assert.equal(await put(weaver,inbox),403);
  const checkout=await snapshot(customer);
  checkout.data.messages[0].status="dispatched";
  assert.equal(await put(customer,checkout),403);
  checkout.data.messages[0].status="paid";
  assert.equal(await put(customer,checkout),200);
  const dispatch=await snapshot(weaver);
  dispatch.data.messages[0].status="dispatched";
  assert.equal(await put(weaver,dispatch),200);
  assert.equal((await snapshot(customer)).data.messages[0].status,"dispatched");
  await request("auth/logout",customer,{});
  assert.equal(await put(customer,checkout),401);
  assert.deepEqual((await snapshot(customer)).data.messages,[]);
});
