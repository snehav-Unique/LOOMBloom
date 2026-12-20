import { auth, currentUser, visible, mergePrivate, ownAd, canReadAd } from "./accounts.mjs";
import { createServer } from "node:http";
import { createServer as secureServer } from "node:https";
import { readFileSync } from "node:fs";
const phoneIP = !process.env.VERCEL && process.env.LOOM_PHONE_IP;
import { randomUUID } from "node:crypto";
import { createReadStream, statSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { statement, version, read, write, readAd, saveAd } from "./database.mjs";
import { agentDraft } from "./lyzr.mjs";
import { fitPhoto, fittingBodyLimit, fittingMode, renderFitAd } from "./fitting.mjs";
import { sourceMatches, validRequirements } from "./sourcing.mjs";
import JuryRules from "./js/jury-rules.js";

// Keep the original public URLs for saved listings and shared links.
const mediaPaths = new Map([["/js/three-core.js",new URL("./node_modules/three/build/three.module.min.js",import.meta.url)]]);
if (!process.env.VERCEL) {
  for (const folder of readdirSync(new URL("./assets/", import.meta.url), {withFileTypes:true})) {
    if (!folder.isDirectory()) continue;
    const dir = new URL("./assets/"+folder.name+"/", import.meta.url);
    for (const file of readdirSync(dir)) {
      if (mediaPaths.has("/"+file)) throw Error("Duplicate media filename: "+file);
      mediaPaths.set("/"+file, new URL(file,dir));
    }
  }
}
const assets = new Map(Object.entries({
  ".mjs":"text/javascript", ".task":"application/octet-stream", ".wasm":"application/wasm",
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".webm": "video/webm"
}));
const maxBytes = 64 * 1024 * 1024;

function json(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(value));
}

async function stateResponse(res, user, status = 200) {
  const row = await read.get();
  json(res, status, { revision: row?.revision || 0, user, data: row ? visible(JSON.parse(row.data),user) : null });
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

const requestTransitions = {
  requested: ["clarifying", "quoted", "declined"],
  clarifying: ["quoted", "declined"],
  quoted: ["clarifying", "declined", "accepted"],
  accepted: ["paid"],
  paid: ["dispatched"],
  dispatched: ["completed"]
};
const isPositiveInteger = (number) => Number.isSafeInteger(number) && number > 0;
const sameFields = (first, second) => JSON.stringify(first) === JSON.stringify(second);

function validDemoRequests(before, after) {
  const prior = new Map((before?.messages || []).filter((request) => Array.isArray(request?.thread)).map((request) => [request.id, request]));
  const ids = new Set();
  for (const request of after.messages) {
    if (!Array.isArray(request?.thread)) continue;
    if (typeof request.id !== "string" || !request.id.startsWith("req_") || ids.has(request.id)) return false;
    ids.add(request.id);
    if (JuryRules.hasContact(request.note) || request.thread.some((entry) => !entry || JuryRules.hasContact(entry.text))) return false;
    if (request.review && (request.status !== "completed" || !Number.isInteger(request.review.rating) ||
        request.review.rating < 1 || request.review.rating > 5 || JuryRules.hasContact(request.review.text))) return false;
    const old = prior.get(request.id);
    const quote = request.quote;
    if (!old) {
      const listing = after.listings.find((entry) => entry?.id === request.listingId);
      const allowedTypes = request.buyerId === "customer" ? ["custom", "standard", "sample", "trial"] :
        request.buyerId === "boutique" ? ["sample", "wholesale"] : [];
      if (listing?.published !== true || !["saree", "fabric"].includes(listing.garment) ||
          listing.weaverId !== request.weaverId || !allowedTypes.includes(request.type) || request.review) return false;
      if (request.type === "custom" && (request.spec?.version !== 1 || !JuryRules.validSpec(listing, request.spec?.zones) ||
          (request.spec.pins !== undefined && !JuryRules.validPins(request.spec.pins)))) return false;
      const quantity = request.requirements?.quantity;
      if (request.buyerId === "customer" && ["sample", "trial"].includes(request.type) &&
          (!isPositiveInteger(quantity) || quantity > 100)) return false;
      if (request.type === "standard") {
        if (request.status !== "accepted" || !isPositiveInteger(listing.price) || listing.stock === 0 ||
            !isPositiveInteger(quantity ?? 1) || (quantity ?? 1) > 100 ||
            (Number.isInteger(listing.stock) && (quantity ?? 1) > listing.stock) ||
            !isPositiveInteger(quote?.amount) || quote.amount !== listing.price * (quantity ?? 1) || quote.version !== 1) return false;
      } else if (request.type === "trial") {
        if (request.status !== "accepted" || !isPositiveInteger(listing.price) || quote?.amount !== listing.price * quantity ||
            quote.version !== 1 || (Number.isInteger(listing.stock) && quantity > listing.stock)) return false;
      } else if (request.status !== "requested" || quote) return false;
      continue;
    }
    prior.delete(request.id);
    for (const field of ["listingId", "weaverId", "buyerId", "type", "spec", "requirements"]) {
      if (!sameFields(old[field], request[field])) return false;
    }
    if (old.status !== request.status && !requestTransitions[old.status]?.includes(request.status)) return false;
    if (old.review && !sameFields(old.review, request.review)) return false;
    if (["quoted", "accepted", "paid", "dispatched", "completed"].includes(request.status) &&
        (!isPositiveInteger(quote?.amount) || !isPositiveInteger(quote?.version))) return false;
    if (!sameFields(old.quote, quote) && (request.status !== "quoted" ||
        !isPositiveInteger(quote?.days) || quote?.version !== (old.quote?.version || 0) + 1)) return false;
  }
  return prior.size === 0;
}

async function save(req, res, user) {
  if (req.headers.origin !== `${process.env.VERCEL || req.socket.encrypted ? "https" : "http"}://${req.headers.host}` ||
      req.headers["content-type"]?.split(";")[0] !== "application/json") {
    return json(res, 403, { error: "Same-origin JSON required" });
  }
  const parts = [];
  let bytes = 0;
  for await (const part of req) {
    bytes += part.length;
    if (bytes > maxBytes) return json(res, 413, { error: "Database request too large" });
    parts.push(part);
  }
  let request;
  try { request = JSON.parse(Buffer.concat(parts).toString("utf8")); }
  catch { return json(res, 400, { error: "Invalid JSON" }); }
  let { revision, data } = request || {};
  if (!Number.isSafeInteger(revision) || revision < 0 || !isRecord(data) || data.v !== 1 ||
      !isRecord(data.weavers) || !isRecord(data.buyers) ||
      !["listings", "messages", "stories"].every((key) => Array.isArray(data[key]))) {
    return json(res, 400, { error: "Invalid marketplace data" });
  }
  const prior = await read.get();
  if ((prior?.revision || 0) !== revision) return stateResponse(res, user, 409);
  const oldData = prior ? JSON.parse(prior.data) : null;
  if (!user || request.accountId !== user.id) return json(res,403,{error:"Sign in again"});
  data = mergePrivate(oldData,data,user);
  if (!data) return json(res,403,{error:"This change is not permitted"});
  if (data.listings.some((listing) => listing?.storyVideo !== undefined &&
      !JuryRules.isUploadedVideo(listing.storyVideo))) {
    return json(res, 422, { error: "Invalid story video" });
  }
  if (oldData) {
    const oldListings = new Map(oldData.listings.map((listing) => [listing.id, listing]));
    for (const listing of data.listings) {
      if (!isRecord(listing)) return json(res, 422, { error: "Invalid listing" });
      if (listing.published && !oldListings.get(listing.id)?.published &&
          (!isPositiveInteger(listing.approvedAt) || !JuryRules.hasProductVideo(listing))) {
        return json(res, 422, { error: "Publication requires approval and a product video" });
      }
    }
  }
  if (!validDemoRequests(oldData, data)) {
    return json(res, 422, { error: "Invalid demo request transition or listing options" });
  }
  const { v, weavers, buyers, listings, messages, stories } = data;
  const result = await write.get(JSON.stringify({ v, weavers, buyers, listings, messages, stories }), revision);
  if (!result) return stateResponse(res, user, 409);
  json(res, 200, { revision: result.revision });
}

async function smallJson(req, limit = 12000) {
  if (req.headers.origin !== `${process.env.VERCEL || req.socket.encrypted ? "https" : "http"}://${req.headers.host}` ||
      req.headers["content-type"]?.split(";")[0] !== "application/json") return null;
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > limit) return null;
  }
  try {
    const parsed = JSON.parse(body);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function videoStories(req,res,user,clip) {
  if (req.method === "GET" || req.method === "HEAD") {
    if (!clip) {
      const items = await statement(`SELECT clip,owner_id,name AS brand FROM loom_videos
        JOIN loom_users ON id=owner_id ORDER BY published DESC,clip`).all();
      const data = JSON.parse((await read.get()).data);
      for (const item of items) item.brand = data.weavers[item.owner_id]?.brand || item.brand;
      return json(res,200,{items, mine:user?.role==="weaver" ?
        (await statement("SELECT clip FROM loom_videos WHERE owner_id=?").get(user.id))?.clip : null});
    }
    const row = await statement("SELECT mime,video FROM loom_videos WHERE clip=?").get(clip);
    if (!row) return json(res,404,{error:"Story unavailable"});
    const size = row.video.length;
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(size-1,Number(range[2])) : size-1;
    if (start>end) { res.writeHead(416,{"Content-Range":"bytes */"+size}); return res.end(); }
    if (range) res.setHeader("Content-Range","bytes "+start+"-"+end+"/"+size);
    res.writeHead(range ? 206 : 200,{"Content-Type":row.mime,"Content-Length":end-start+1,
      "Accept-Ranges":"bytes","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
    return res.end(req.method==="HEAD" ? undefined : row.video.subarray(start,end+1));
  }
  if (clip || user?.role!=="weaver" || req.headers.origin !==
    (process.env.VERCEL || req.socket.encrypted ? "https://" : "http://")+req.headers.host)
    return json(res,403,{error:"Weaver sign-in required"});
  if (req.method==="DELETE") {
    await statement("DELETE FROM loom_videos WHERE owner_id=?").get(user.id);
    return json(res,200,{ok:true});
  }
  const mime = req.headers["content-type"];
  if (req.method!=="PUT" || !["video/mp4","video/webm","video/quicktime"].includes(mime))
    return json(res,415,{error:"Choose MP4, WebM or MOV"});
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    if ((length+=chunk.length)>4000000) return json(res,413,{error:"Maximum 4 MB"});
    chunks.push(chunk);
  }
  const video = Buffer.concat(chunks);
  if (length<16 || !(mime==="video/webm" ? video.readUInt32BE()===0x1a45dfa3 : video.toString("ascii",4,8)==="ftyp"))
    return json(res,422,{error:"Invalid video"});
  await statement(`INSERT INTO loom_videos VALUES (?,?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET
    clip=excluded.clip,mime=excluded.mime,video=excluded.video,published=excluded.published`)
    .get(user.id,randomUUID(),mime,video,Date.now());
  return json(res,200,{ok:true});
}

export default async function handler(req, res) {
  try {
    if (!process.env.VERCEL && !(phoneIP && req.socket.encrypted && req.headers.host === phoneIP+":"+req.socket.localPort) && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host || "")) {
      return json(res, 403, { error: "Local host required" });
    }
    const url = new URL(req.url, "http://localhost");
    const action = /^\/api\/auth\/(register|login|logout)$/.exec(url.pathname)?.[1];
    if (action && req.method==="POST") {
      const input = await smallJson(req);
      if (!input) return json(res,400,{error:"Invalid sign-in request"});
      return await auth(req,res,action,input,json);
    }
    const user = url.pathname.startsWith("/api/") ? (await currentUser(req) || null) : null;
    const storyPath = /^\/api\/stories(?:\/([a-f0-9-]{36}))?$/.exec(url.pathname);
    if (storyPath) return await videoStories(req,res,user,storyPath[1]);
    if (url.pathname.startsWith("/api/") && !user && !(req.method==="GET" && ["/api/marketplace","/api/fitting"].includes(url.pathname)))
      return json(res,401,{error:"Sign in required"});
    if (url.pathname === "/api/marketplace") {
      if (req.method === "GET" && url.searchParams.has("revision")) {
        return json(res, 200, { user, revision: (await version.get())?.revision || 0 });
      }
      if (req.method === "GET") return await stateResponse(res,user);
      if (req.method === "PUT") return await save(req, res,user);
      return json(res, 405, { error: "Method not allowed" });
    }
    const savedAd = /^\/api\/fitting\/ad\/([0-9a-f-]{36})$/.exec(url.pathname);
    if (savedAd && (req.method === "GET" || req.method === "HEAD")) {
      if (!(await canReadAd(savedAd[1],user))) return json(res,404,{error:"Not found"});
      const ad = await readAd.get(savedAd[1]);
      if (!ad) return json(res, 404, { error: "Saved video not found" });
      res.writeHead(200, {
        "Content-Type": "video/mp4", "Content-Length": ad.video.length, "Cache-Control": "no-store",
        "Content-Disposition": 'attachment; filename="loombloom-fitting-ad.mp4"'
      });
      return res.end(req.method === "HEAD" ? undefined : ad.video);
    }
    if (url.pathname === "/api/fitting/ad" && req.method === "POST") {
      const input = await smallJson(req, fittingBodyLimit);
      if (!input) return json(res, 400, { error: "Same-origin JSON required" });
      const cancellation = new AbortController();
      res.once("close", () => cancellation.abort());
      let video;
      try { video = await renderFitAd(input, cancellation.signal); }
      catch { if (!res.destroyed) json(res, 502, { error: "Could not encode the ad. Check the server's FFmpeg setup." }); return; }
      if (res.destroyed) return;
      if (!video) return json(res, 422, { error: "Select a rendered try-on image first." });
      const id = randomUUID();
      await saveAd.get(id, input.listingId, Date.now(), video);
      await ownAd(id,user);
      return json(res, 201, { url: "/api/fitting/ad/" + id });
    }
    if (["/api/sourcing", "/api/agent", "/api/fitting"].includes(url.pathname)) {
      if (url.pathname === "/api/fitting" && req.method === "GET") {
        return json(res, 200, { processing: fittingMode() });
      }
      if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
      const fitting = url.pathname === "/api/fitting";
      const input = await smallJson(req, fitting ? fittingBodyLimit : undefined);
      if (!input) return json(res, 400, { error: "Same-origin JSON required" });
      if (fitting) {
        const cancellation = new AbortController();
        res.once("close", () => cancellation.abort());
        const row = await read.get();
        const { status, ...result } = await fitPhoto(input, row ? JSON.parse(row.data).listings : [], cancellation.signal);
        if (!res.destroyed) json(res, status, result);
        return;
      }
      if (url.pathname === "/api/agent") return json(res, 200, await agentDraft(input));
      if (!validRequirements(input)) return json(res, 422, { error: "Invalid sourcing requirements" });
      const row = await read.get();
      return json(res, 200, sourceMatches(row ? JSON.parse(row.data) : null, input));
    }
    if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "Method not allowed" });
    const path = url.pathname === "/" ? "/index.html" : url.pathname;
    const visionFile = /^\/vision\/(?:vision_bundle\.mjs|pose_landmarker_lite\.task|wasm\/vision_wasm_(?:nosimd_)?internal\.(?:js|wasm))$/.test(path);
    if (!visionFile && !/^\/(?:index\.html|(?:style|jury)\.css|[\w-]+\.(?:jpg|png|webm)|js\/[\w-]+\.js)$/.test(path)) {
      return json(res, 404, { error: "Not found" });
    }
    const file = fileURLToPath(mediaPaths.get(path) || new URL((visionFile ? "./.loom-data" : ".") + path, import.meta.url));
    const stat = statSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile()) return json(res, 404, { error: "Not found" });
    res.writeHead(200, {
      "Content-Type": assets.get(path.slice(path.lastIndexOf("."))),
      "Cache-Control": /\.(html|js|css)$/.test(path) ? "no-cache" : "private",
      "Content-Length": stat.size,
      "X-Content-Type-Options": "nosniff"
    });
    if (req.method === "HEAD") return res.end();
    createReadStream(file).on("error", () => res.destroy()).pipe(res);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) json(res, 500, { error: "Could not access the database" });
    else res.end();
  }
}
if (!process.env.VERCEL) {
const server = createServer(handler);
if (phoneIP) {
  const tls = secureServer({key:readFileSync(".loom-data/phone.key"),cert:readFileSync(".loom-data/phone.crt")},handler);
  tls.listen(Number(process.env.LOOM_PHONE_PORT || 8443),phoneIP,() =>
    console.log("Phone preview: https://"+phoneIP+":"+tls.address().port));
}
const port = Number(process.env.PORT || 8020);
server.listen(port, "127.0.0.1", () => console.log(`Loom & Bloom database server on http://localhost:${server.address().port}`));

}
