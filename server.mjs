import { createServer } from "node:http";
import { createReadStream, mkdirSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { agentDraft } from "./lyzr.mjs";
import { sourceMatches, validRequirements } from "./sourcing.mjs";
import JuryRules from "./js/jury-rules.js";

const databasePath = process.env.LOOM_DATABASE || fileURLToPath(new URL("./.loom-data/jury.sqlite", import.meta.url));
mkdirSync(dirname(databasePath), { recursive: true });
const db = new DatabaseSync(databasePath);
db.exec(`PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS marketplace (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    revision INTEGER NOT NULL,
    data TEXT NOT NULL
  )`);
const read = db.prepare("SELECT revision, data FROM marketplace WHERE id = 1");
const version = db.prepare("SELECT revision FROM marketplace WHERE id = 1");
const write = db.prepare(`INSERT INTO marketplace (id, revision, data) VALUES (1, 1, ?)
  ON CONFLICT(id) DO UPDATE SET revision = revision + 1, data = excluded.data
  WHERE marketplace.revision = ?
  RETURNING revision`);
const assets = new Map(Object.entries({
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".webm": "video/webm"
}));
const maxBytes = 64 * 1024 * 1024;

function json(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(value));
}

function stateResponse(res, status = 200) {
  const row = read.get();
  json(res, status, { revision: row?.revision || 0, data: row ? JSON.parse(row.data) : null });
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
            quote?.amount !== listing.price || quote.version !== 1) return false;
      } else if (request.type === "trial") {
        if (request.status !== "paid" || !isPositiveInteger(listing.price) || quote?.amount !== listing.price * quantity ||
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

async function save(req, res) {
  if (req.headers.origin !== `http://${req.headers.host}` ||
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
  const { revision, data } = request || {};
  if (!Number.isSafeInteger(revision) || revision < 0 || !isRecord(data) || data.v !== 1 ||
      !isRecord(data.weavers) || !isRecord(data.buyers) ||
      !["listings", "messages", "stories"].every((key) => Array.isArray(data[key]))) {
    return json(res, 400, { error: "Invalid marketplace data" });
  }
  if ((version.get()?.revision || 0) !== revision) return stateResponse(res, 409);
  const prior = read.get();
  const oldData = prior ? JSON.parse(prior.data) : null;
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
  const result = write.get(JSON.stringify({ v, weavers, buyers, listings, messages, stories }), revision);
  if (!result) return stateResponse(res, 409);
  json(res, 200, { revision: result.revision });
}

async function smallJson(req) {
  if (req.headers.origin !== `http://${req.headers.host}` ||
      req.headers["content-type"]?.split(";")[0] !== "application/json") return null;
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 12000) return null;
  }
  try {
    const parsed = JSON.parse(body);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

const server = createServer(async (req, res) => {
  try {
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host || "")) {
      return json(res, 403, { error: "Local host required" });
    }
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/api/marketplace") {
      if (req.method === "GET") return stateResponse(res);
      if (req.method === "PUT") return await save(req, res);
      return json(res, 405, { error: "Method not allowed" });
    }
    if (["/api/sourcing", "/api/agent"].includes(url.pathname)) {
      if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
      const input = await smallJson(req);
      if (!input) return json(res, 400, { error: "Same-origin JSON required" });
      if (url.pathname === "/api/agent") return json(res, 200, await agentDraft(input));
      if (!validRequirements(input)) return json(res, 422, { error: "Invalid sourcing requirements" });
      const row = read.get();
      return json(res, 200, sourceMatches(row ? JSON.parse(row.data) : null, input));
    }
    if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "Method not allowed" });
    const path = url.pathname === "/" ? "/index.html" : url.pathname;
    if (!/^\/(?:index\.html|(?:style|jury)\.css|[\w-]+\.(?:jpg|png|webm)|js\/[\w-]+\.js)$/.test(path)) {
      return json(res, 404, { error: "Not found" });
    }
    const file = fileURLToPath(new URL("." + path, import.meta.url));
    const stat = statSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile()) return json(res, 404, { error: "Not found" });
    res.writeHead(200, {
      "Content-Type": assets.get(path.slice(path.lastIndexOf("."))),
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
});
const port = Number(process.env.PORT || 8020);
server.listen(port, "127.0.0.1", () => console.log(`Loom & Bloom database server on http://localhost:${server.address().port}`));
