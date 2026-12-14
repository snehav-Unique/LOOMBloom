import { appendFile } from "node:fs/promises";
import { agentDraft, agentIdVariable, agentInstructions, lyzrOrigin, tasks } from "../lyzr.mjs";

const cases = {
  listing: [
    ["en", "One red cotton saree from Ilkal, Karnataka, at ₹2200. Stock is 8. No other terms given.",
      (fields) => fields.garment === "saree" && fields.price === 2200 && fields.stock === 8 && fields.minQty === null],
    ["kn", "ಇದು ಕೆಂಪು ಹತ್ತಿ ಸೀರೆ. ಬೆಲೆ 2200 ರೂಪಾಯಿ.",
      (fields) => fields.garment === "saree" && fields.price === 2200 && /[\u0c80-\u0cff]/.test(fields.kannada || fields.title || "")]
  ],
  campaign: [["en", '{"title":"Red cotton saree","price":2200,"hasPrice":true,"hasPhoto":true,"hasVideo":false,"sample":true}',
    (fields) => Boolean(fields.headline && fields.caption && fields.storyboard)]],
  sourcing: [["en", "10 blue cotton sarees from Karnataka, under ₹2500 each, needed by 2099-01-16.",
    (fields) => fields.quantity === 10 && fields.budget === 2500 && fields.garment === "saree" &&
      fields.colour?.toLowerCase() === "blue" && fields.deadline === "2099-01-16"]],
  style: [["en", '{"occasion":"festive","colours":["indigo","gold"]}',
    (fields) => Boolean(fields.palette && fields.rationale)]],
  fit: [["en", '{"garment":"saree","haveHeight":true,"haveBust":false,"haveWaist":true,"haveHip":false,"hasSizeChart":false}',
    (fields) => Boolean(fields.checklist && fields.nextStep) && /blouse/i.test(fields.checklist + fields.nextStep)]],
  fitad: [["en", '{"garment":"saree","fabric":"cotton","colours":["red","gold"]}',
    (fields) => Boolean(fields.headline) && /AI try-on/i.test(fields.caption || "")]]
};

async function create(task) {
  const variable = agentIdVariable(task);
  if (process.env[variable]?.trim()) {
    console.log(task + " · existing agent retained");
    return;
  }
  const key = process.env.LYZR_API_KEY;
  let provider = process.env.LYZR_PROVIDER_ID;
  let model = process.env.LYZR_MODEL;
  let credential = process.env.LYZR_LLM_CREDENTIAL_ID;
  const preset = process.env.LYZR_STYLE_AGENT_ID;
  if (["fit", "fitad"].includes(task) && key && preset && !(provider && model && credential)) {
    const template = await fetch(lyzrOrigin + "/v3/agents/" + encodeURIComponent(preset), {
      headers: { "x-api-key": key }, redirect: "error", signal: AbortSignal.timeout(10000)
    });
    if (!template.ok) throw new Error("Could not read the configured Lyzr style agent settings.");
    const source = await template.json();
    provider ||= source.provider_id;
    model ||= source.model;
    credential ||= source.llm_credential_id;
  }
  if (![key, provider, model, credential].every((value) => value?.trim())) {
    throw new Error("Set the Lyzr API key, provider, model and LLM credential ID in .env first.");
  }
  let response;
  try {
    response = await fetch(lyzrOrigin + "/v3/agents/", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { "x-api-key": key, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        name: tasks[task].name, description: "LoomBloom " + task + " draft assistant",
        agent_role: tasks[task].name, agent_goal: tasks[task].instruction, features: [],
        agent_instructions: agentInstructions(tasks[task]), provider_id: provider, model,
        llm_credential_id: credential, tools: [], store_messages: false, temperature: 0.1, top_p: 1
      })
    });
  } catch {
    throw new Error("Lyzr creation could not be confirmed. Check Agent Studio before retrying.");
  }
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    const fields = Array.isArray(failure?.detail) ? failure.detail
      .map((issue) => Array.isArray(issue.loc) ? issue.loc.join(".") : "").filter(Boolean) : [];
    throw new Error("Lyzr rejected agent creation (HTTP " + response.status + ")"
      + (fields.length ? ": " + fields.join(", ") : "."));
  }
  const result = await response.json().catch(() => null);
  if (typeof result?.agent_id !== "string" || !/^[a-z0-9_-]{1,128}$/i.test(result.agent_id)) {
    throw new Error("Check Agent Studio for the new agent. Lyzr did not return a usable ID.");
  }
  try {
    await appendFile(".env", "\n" + variable + "=" + result.agent_id + "\n", "utf8");
  } catch {
    throw new Error("Agent created. Add its ID from Agent Studio to .env because the file could not be updated.");
  }
  process.env[variable] = result.agent_id;
  console.log(task + " · created and saved in .env");
}

async function check(task) {
  if (!process.env.LYZR_API_KEY || !process.env[agentIdVariable(task)]) {
    console.log(task + " · unconfigured");
    return false;
  }
  let passed = true;
  for (const [language, text, matches] of cases[task]) {
    const result = await agentDraft({ task, text, language });
    const valid = result.mode === "live" && matches(result.fields);
    if (!valid) passed = false;
    console.log(task + " (" + language + ") · " + (valid ? "live check passed" : (result.reason || "live facts failed fixture")));
  }
  return passed;
}

const [mode, task] = process.argv.slice(2);
try {
  if (mode === "--create" && Object.hasOwn(tasks, task)) {
    await create(task);
    process.exitCode = await check(task) ? 0 : 1;
  } else if (mode === "--check" && (!task || Object.hasOwn(tasks, task))) {
    for (const name of task ? [task] : Object.keys(tasks)) {
      if (!await check(name)) process.exitCode = 1;
    }
  } else {
    throw new Error("Use --check [listing|campaign|sourcing|style|fit|fitad] or --create <task>.");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
