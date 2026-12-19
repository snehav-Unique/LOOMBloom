import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const origin = "https://fashn-ai-fashn-vton-1-5.hf.space";
const api = origin + "/gradio_api";
const modeled = new Set(["l_ilkal", "l_ikat", "l_checks", "l_kanchi", "l_mangalagiri", "l_tussar"]);
const catalogue = new Set(["l_ilkal2", "l_gadwal_checks_small", "l_gadwal_blue_slow", "l_gadwal_blue_premium", "l_jamdani"]);
const imageLimit = 2 * 1024 * 1024;
export const fittingBodyLimit = 3 * 1024 * 1024;
export const fittingMode = () => process.env.FITTING_LOCAL_WEIGHTS ? "local" : "hosted";
let localBusy = false;

export async function renderFitAd({ photo, listingId }, cancelled) {
  const image = imageFile(photo);
  if (!image || typeof listingId !== "string" || !/^[\w-]{1,80}$/.test(listingId)) return null;
  const input = Buffer.from(await image.arrayBuffer());
  const signal = AbortSignal.any([cancelled, AbortSignal.timeout(45000)]);
  return new Promise((resolve, reject) => {
    const worker = spawn(process.env.FITTING_FFMPEG || "ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-f", "image2pipe", "-i", "pipe:0",
      "-vf", "scale=720:1080:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=720:1080:(ow-iw)/2:(oh-ih)/2:color=0xe9dcca,zoompan=z='1+on*0.0002':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=150:s=720x1080:fps=30,setsar=1",
      "-t", "5", "-r", "30", "-c:v", "libx264", "-preset", "fast", "-pix_fmt", "yuv420p",
      "-movflags", "frag_keyframe+empty_moov+default_base_moof", "-f", "mp4", "pipe:1"
    ], { signal, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
    const chunks = [];
    let size = 0;
    worker.once("error", reject);
    worker.stdin.on("error", reject);
    worker.stdout.on("data", (chunk) => {
      size += chunk.length;
      if (size <= 12 * 1024 * 1024) chunks.push(chunk);
      else worker.kill();
    });
    worker.once("close", (code) => {
      if (code !== 0 || size === 0 || size > 12 * 1024 * 1024) return reject(new Error("Video encoder did not finish"));
      resolve(Buffer.concat(chunks));
    });
    worker.stdin.end(input);
  });
}

function imageFile(value) {
  if (typeof value !== "string" || value.length > fittingBodyLimit) return null;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/]+={0,2})$/i.exec(value);
  if (!match) return null;
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length < 16 || bytes.length > imageLimit) return null;
  const signature = {
    "image/jpeg": bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
    "image/png": bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    "image/webp": bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
  };
  return signature[match[1]] ? new Blob([bytes], { type: match[1] }) : null;
}

async function garmentReference(id, listings) {
  const listing = listings?.find((item) => item.id === id);
  if (listing && (!listing.published || listing.garment !== "saree")) return null;
  const uploaded = listing?.image?.kind === "upload" && imageFile(listing.image.data);
  if (uploaded) return { image: uploaded, type: "flat-lay" };
  const ref = modeled.has(id) ? "fitting" : (catalogue.has(id) || /^saree_([1-9]|[1-6]\d|70)$/.test(id)) ? "collection" : null;
  if (!ref) return null;
  const bytes = await readFile(new URL(`./${process.env.VERCEL ? "public/" : "assets/"+ref+"/"}${ref}-${id}.jpg`, import.meta.url));
  return { image: new Blob([bytes], { type: "image/jpeg" }), type: ref === "fitting" ? "model" : "flat-lay" };
}

async function eventResult(response, id) {
  let buffer = "";
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const event = JSON.parse(line.slice(5));
      if (event.msg === "unexpected_error") throw new Error("provider");
      if (event.msg !== "process_completed" || event.event_id !== id) continue;
      if (!event.success) {
        throw new Error(/quota|rate limit/i.test(event.output?.error || "") ? "quota" : "provider");
      }
      return event.output?.data?.[0]?.url;
    }
  }
  throw new Error("provider");
}

async function localFit(person, garment, cancelled) {
  if (localBusy) return { status: 409, error: "Another preview is running on this server. Try again after it finishes." };
  localBusy = true;
  try {
    const fields = {
      person: Buffer.from(await person.arrayBuffer()).toString("base64"),
      garment: Buffer.from(await garment.image.arrayBuffer()).toString("base64"),
      garmentType: garment.type
    };
    const signal = AbortSignal.any([cancelled, AbortSignal.timeout(720000)]);
    const image = await new Promise((resolve, reject) => {
      const child = spawn(process.env.FITTING_PYTHON || "python", [
        fileURLToPath(new URL("./scripts/render-fitting.py", import.meta.url)),
        "--weights", process.env.FITTING_LOCAL_WEIGHTS
      ], { signal, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
      const chunks = [];
      let length = 0;
      let failure;
      child.once("error", (error) => { failure = error; });
      child.stdout.on("data", (chunk) => {
        length += chunk.length;
        if (length <= 8 * 1024 * 1024) chunks.push(chunk);
        else child.kill();
      });
      child.stdin.on("error", (error) => { failure = error; });
      child.once("close", (code) => {
        if (code === 3) return reject(new Error("cuda"));
        if (code !== 0 || failure || length > 8 * 1024 * 1024) return reject(failure || new Error("renderer"));
        const bytes = Buffer.concat(chunks);
        if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) return reject(new Error("image"));
        resolve("data:image/jpeg;base64," + bytes.toString("base64"));
      });
      child.stdin.end(JSON.stringify(fields));
    });
    return { status: 200, image };
  } catch (error) {
    if (error.message === "cuda") return { status: 503, error: "This server has no CUDA runtime. The original photo is still here." };
    return { status: 502, error: "The local renderer did not finish. Your original photo is still here." };
  } finally {
    localBusy = false;
  }
}

export async function fitPhoto({ photo, listingId, sharePhoto }, listings, cancelled) {
  const person = imageFile(photo);
  const mode = fittingMode();
  if ((mode === "hosted" && sharePhoto !== true) || !person || typeof listingId !== "string") {
    return { status: 422, error: "Select a supported photo and confirm processing." };
  }
  const garment = await garmentReference(listingId, listings);
  if (!garment) return { status: 422, error: "This listing needs a full garment photo for try-on." };
  if (mode === "local") return localFit(person, garment, cancelled);

  const signal = AbortSignal.any([cancelled, AbortSignal.timeout(150000)]);
  const token = process.env.HF_TOKEN;
  async function request(path, options = {}) {
    const response = await fetch(api + path, {
      ...options, signal, redirect: "error",
      headers: { ...options.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
    if (!response.ok) throw new Error(response.status === 429 ? "quota" : "provider");
    return response;
  }
  async function upload(blob, name) {
    const form = new FormData();
    form.append("files", blob, name + "." + blob.type.split("/")[1]);
    const response = await request("/upload", { method: "POST", body: form });
    const [path] = await response.json();
    if (typeof path !== "string") throw new Error("provider");
    return { path, meta: { _type: "gradio.FileData" } };
  }
  try {
    const config = await fetch(origin + "/config", { signal, redirect: "error" });
    if (!config.ok) throw new Error("provider");
    const endpoint = (await config.json()).dependencies?.find((item) => item.api_name === "try_on")?.id;
    if (!Number.isInteger(endpoint)) throw new Error("provider");
    const personFile = await upload(person, "person");
    const garmentFile = await upload(garment.image, "garment");
    const session = randomUUID();
    const job = await request("/queue/join", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fn_index: endpoint, session_hash: session,
        data: [personFile, garmentFile, "one-pieces", garment.type, 25, 1.5, 42, true]
      })
    });
    const id = (await job.json()).event_id;
    if (typeof id !== "string" || !id) throw new Error("provider");
    const result = await eventResult(await request("/queue/data?session_hash=" + session), id);
    if (typeof result !== "string" || !result.startsWith(api + "/file=")) throw new Error("provider");
    const response = await request(result.slice(api.length));
    const type = response.headers.get("content-type")?.split(";")[0];
    if (!["image/png", "image/jpeg", "image/webp"].includes(type)) throw new Error("provider");
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 8 * 1024 * 1024) throw new Error("provider");
      chunks.push(chunk);
    }
    if (!size) throw new Error("provider");
    return { status: 200, image: "data:" + type + ";base64," + Buffer.concat(chunks).toString("base64") };
  } catch (error) {
    if (error.message === "quota") {
      return { status: 503, error: "The try-on GPU has no quota available. Your original photo is still here." };
    }
    return { status: 502, error: "The try-on service did not return an image. Your original photo is still here." };
  }
}
