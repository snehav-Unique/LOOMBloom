import { execFileSync } from "node:child_process";
import EmbeddedPostgres from "embedded-postgres";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

export async function openPostgres() {
  const dir = fileURLToPath(new URL("./.loom-data/", import.meta.url));
  mkdirSync(dir, {recursive:true});
  const key = dir + "postgres.key";
  if (!existsSync(key)) writeFileSync(key, randomBytes(32).toString("hex"), {flag:"wx", mode:0o600});
  const databaseDir = dir + "postgres";
  const cluster = new EmbeddedPostgres({
    databaseDir, user:"loom", password:readFileSync(key,"utf8"), port:55432,
    persistent:true, authMethod:"scram-sha-256", initdbFlags:["--encoding=UTF8","--locale=C"],
    postgresFlags:["-h","127.0.0.1"]
  });
  if (!existsSync(databaseDir + "/PG_VERSION")) await cluster.initialise();
  const windows = process.platform === "win32" && process.arch === "x64";
  const ctl = fileURLToPath(new URL("./node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe", import.meta.url));
  if (windows) {
    if (!existsSync(databaseDir + "/postmaster.pid") || !await new Promise(resolve => {
      const probe = cluster.getPgClient("postgres","127.0.0.1");
      probe.connect().then(() => { probe.end(); resolve(true); }, () => resolve(false));
    })) execFileSync(ctl, ["start","-D",databaseDir,"-l",dir+"postgres.log","-o","-p 55432 -h 127.0.0.1","-w"], {windowsHide:true, stdio:"ignore"});
  } else await cluster.start();
  const admin = cluster.getPgClient("postgres","127.0.0.1");
  await admin.connect();
  if (!(await admin.query("SELECT 1 FROM pg_database WHERE datname='loombloom'")).rowCount)
    await admin.query("CREATE DATABASE loombloom");
  await admin.end();
  const client = new pg.Pool({host:"127.0.0.1", port:55432, user:"loom", database:"loombloom",
    password:readFileSync(key,"utf8"), max:1});
  client.on("error", err => console.error("Postgres disconnected:", err.message));
  for (const signal of ["SIGINT","SIGTERM"]) process.once(signal, async () => {
    await client.end();
    if (!windows) await cluster.stop();
    process.exit();
  });
  return client;
}
