import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import addSarees from "./js/sarees.js";

const url = process.env.LOOM_POSTGRES_URL || (process.env.VERCEL && (process.env.DATABASE_URL || process.env.POSTGRES_URL));
if (process.env.VERCEL && !url) throw new Error("Hosted PostgreSQL is not configured");
const local = process.env.VERCEL ? null : process.env.LOOM_DATABASE;
const postgres = local ? null : url
  ? new (await import("pg")).default.Pool({ connectionString:url, max:3, connectionTimeoutMillis:10000 })
  : await (await import("./postgres.mjs")).openPostgres();
if (local && local !== ":memory:") mkdirSync(dirname(local), {recursive:true});
const sqlite = local && new DatabaseSync(local);
const schema = `CREATE TABLE IF NOT EXISTS private_marketplace (
  id INTEGER PRIMARY KEY CHECK (id = 1), revision INTEGER NOT NULL, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS private_fitting_ads (
  id TEXT PRIMARY KEY, listing_id TEXT NOT NULL, created_at BIGINT NOT NULL, video ${local ? "BLOB" : "BYTEA"} NOT NULL
)`;
if (sqlite) sqlite.exec("PRAGMA journal_mode = WAL;" + schema);
else {
  await postgres.query(schema);
  await postgres.query(`CREATE OR REPLACE VIEW private_catalogue AS
    SELECT item->>'id' AS id, item->>'title' AS title, item->>'garment' AS garment,
      item->>'fabric' AS fabric, item->>'price' AS price, item AS listing
    FROM private_marketplace CROSS JOIN LATERAL jsonb_array_elements(data::jsonb->'listings') AS item`);
}

export async function schemaExec(sql) {
  if (sqlite) sqlite.exec(sql); else await postgres.query(sql);
}
export function statement(sql) {
  if (sqlite) return sqlite.prepare(sql);
  let i = 0;
  const query = sql.replaceAll("?", () => "$" + ++i);
  return {all: async (...values) => (await postgres.query(query, values)).rows, get: async (...values) => (await postgres.query(query, values)).rows[0]};
}

export const version = statement("SELECT revision FROM private_marketplace WHERE id=1");
export const read = statement("SELECT revision, data FROM private_marketplace WHERE id = 1");
export const saveAd = statement("INSERT INTO private_fitting_ads (id, listing_id, created_at, video) VALUES (?, ?, ?, ?)");
export const readAd = statement("SELECT video FROM private_fitting_ads WHERE id = ?");
export const write = statement(`INSERT INTO private_marketplace (id, revision, data) VALUES (1, 1, ?)
  ON CONFLICT(id) DO UPDATE SET revision = private_marketplace.revision + 1, data = excluded.data
  WHERE private_marketplace.revision = ? RETURNING revision`);

if (!(await read.get())) {
  const { readFileSync } = await import("node:fs");
  let data;
  if (process.env.VERCEL) {
    data = JSON.parse(readFileSync(new URL("./seed.json",import.meta.url),"utf8"));
  } else {
    const vm = await import("node:vm");
    const source = ["lexicon","ai","jury-rules","sarees","store"].map(f=>readFileSync(new URL("./js/"+f+".js",import.meta.url),"utf8")).join("\n");
    data = vm.runInNewContext(source+"\nStore.state",{localStorage:{getItem(){return null}}});
  }
  data.messages=[];
  data.buyers={};
  delete data.session;
  delete data.uiLang;
  await write.get(JSON.stringify(data),0);
}
const current = await read.get();
if (current) {
  const data = JSON.parse(current.data);
  const count = data.listings.length;
  addSarees(data);
  const fabric = data.listings.find(l => l.id==="l_cotton_yardage" && l.weaverId==="w_sharada");
  const seller = data.weavers.w_sharadha;
  if (fabric && seller) {
    fabric.region ??= data.weavers.w_sharada?.place;
    fabric.weaverId = seller.id;
    fabric.brand = seller.brand;
  }
  if (data.listings.length !== count || (fabric && seller)) await write.get(JSON.stringify(data), current.revision);
}
