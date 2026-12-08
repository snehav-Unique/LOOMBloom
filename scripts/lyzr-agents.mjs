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
    (fields) => Boolean(fields.palette && fields.rationale)]]
};

async function create(task) {
  const key = process.env.LYZR_API_KEY;
  const provider = process.env.LYZR_PROVIDER_ID;
  const model = process.env.LYZR_MODEL;
  const credential = process.env.LYZR_LLM_CREDENTIAL_ID;
  if (![key, provider, model, credential].every((value) => value?.trim())) {
    throw new Error("Set the Lyzr API key, provider, model and LLM credential ID in .env first.");
  }
  const variable = agentIdVariable(task);
  if (process.env[variable]?.trim()) {
    console.log(task + " · existing agent retained");
    return;
  }
  let response;
  try {
    response = await fetch(lyzrOrigin + "/v3/agents/", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { "x-api-key": key, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        name: tasks[task].name, description: "LoomBloom " + task + " draft assistant",
        agent_instructions: agentInstructions(tasks[task]), provider_id: provider, model,
        llm_credential_id: credential, tools: [], store_messages: false, temperature: 0.1
      })
    });
  } catch {
    throw new Error("Lyzr creation could not be confirmed. Check Agent Studio before retrying.");
  }
  if (!response.ok) throw new Error("Lyzr rejected agent creation (HTTP " + response.status + ").");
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
    throw new Error("Use --check [listing|campaign|sourcing|style] or --create <task>.");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
