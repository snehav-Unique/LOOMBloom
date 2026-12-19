import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { statement, schemaExec } from "./database.mjs";

await schemaExec(`CREATE TABLE IF NOT EXISTS loom_users (
  id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  role TEXT NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS loom_videos (
  owner_id TEXT PRIMARY KEY REFERENCES loom_users(id), clip TEXT UNIQUE NOT NULL,
  mime TEXT NOT NULL, video BYTEA NOT NULL, published BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS loom_sessions (
  token TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES loom_users(id), expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS loom_attempts (bucket TEXT PRIMARY KEY, tries INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS loom_ad_access (ad_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL);`);
const hash = value => createHash("sha256").update(value).digest("hex");
const token = req => hash(req.headers.cookie?.match(/(?:^|; *)loom_session=([a-f0-9]{64})(?:;|$)/)?.[1] || "");
const derive = (password,salt) => promisify(scrypt)(password,salt,64,{N:32768,r:8,p:3,maxmem:67108864});
export const currentUser = req => statement("SELECT id,username,name,role FROM loom_users JOIN loom_sessions ON id=owner_id WHERE token=? AND expires>?").get(token(req),Date.now());
export const ownAd = (id,user) => statement("INSERT INTO loom_ad_access VALUES (?,?)").get(id,user.id);
export const canReadAd = (id,user) => statement("SELECT 1 FROM loom_ad_access WHERE ad_id=? AND owner_id=?").get(id,user.id);

export async function auth(req,res,action,input,json) {
  const cookie = (value,seconds) => res.setHeader("Set-Cookie", "loom_session="+value+"; HttpOnly; SameSite=Lax; Path=/; Max-Age="+seconds+((process.env.VERCEL || req.socket.encrypted)?"; Secure":""));
  if (action === "logout") {
    await statement("DELETE FROM loom_sessions WHERE token=?").get(token(req));
    cookie("",0);
    return json(res,200,{ok:true});
  }
  const username = String(input.username || "").trim().toLowerCase();
  const name = String(input.name || "").trim();
  const {role,password} = input;
  if (!/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(username) || typeof password !== "string" || password.length<10 || password.length>128)
    return json(res,400,{error:"Use a 3–40 character username and a password of 10–128 characters."});
  const address = process.env.VERCEL ? req.headers["x-real-ip"] || req.headers["x-forwarded-for"] : req.socket.remoteAddress;
  const bucket = hash(String(address)+":"+Math.floor(Date.now()/600000));
  const attempts = await statement("INSERT INTO loom_attempts VALUES (?,1) ON CONFLICT(bucket) DO UPDATE SET tries=loom_attempts.tries+1 RETURNING tries").get(bucket);
  if (attempts.tries>40) return json(res,429,{error:"Too many attempts. Please try again in 10 minutes."});
  let user;
  if (action==="register") {
    if (!["customer","weaver","boutique"].includes(role) || !name || name.length>70 || /[<>]/.test(name))
      return json(res,400,{error:"Choose an account type and enter a display name."});
    const salt = randomBytes(16).toString("hex");
    const verifier = (await derive(password,salt)).toString("hex");
    user = await statement("INSERT INTO loom_users VALUES (?,?,?,?,?,?) ON CONFLICT(username) DO NOTHING RETURNING id,name,role,username")
      .get("acct_"+randomUUID(),username,name,role,salt,verifier);
    if (!user) return json(res,409,{error:"That username is taken. Choose another or sign in."});
  } else {
    const row = await statement("SELECT * FROM loom_users WHERE username=?").get(username);
    const check = await derive(password,row?.salt || "unregistered");
    if (!row || !timingSafeEqual(check,Buffer.from(row.verifier,"hex"))) return json(res,401,{error:"Incorrect username or password."});
    user = {id:row.id,name:row.name,role:row.role,username};
  }
  const session = randomBytes(32).toString("hex");
  await statement("DELETE FROM loom_sessions WHERE token=? OR expires<=?").get(token(req),Date.now());
  await statement("INSERT INTO loom_sessions VALUES (?,?,?)").get(hash(session),user.id,Date.now()+604800000);
  cookie(session,604800);
  return json(res,200,{user});
}

const owns = (r,user) => user && r.accountId && (user.role==="weaver" ? r.weaverId===user.id : r.accountId===user.id);
export function visible(data,user) {
  if (!data) return null;
  const weavers = {...data.weavers};
  if (user?.role==="weaver") weavers[user.id] ??= {id:user.id,brand:user.name,lang:"en",boostCredits:0};
  return {v:1,weavers,buyers:{},stories:data.stories,listings:data.listings.filter(l=>l.published || l.weaverId===user?.id),
    messages:data.messages.filter(r=>owns(r,user))};
}

const equal = (a,b) => JSON.stringify(a)===JSON.stringify(b);
export function mergePrivate(old,data,user) {
  const next = structuredClone(old);
  const maker = user.role==="weaver";
  if (maker) {
    const profile=data.weavers[user.id];
    if (!profile || typeof profile.brand!=="string" || !profile.brand.trim() || profile.brand.length>80 || /[<>]/.test(profile.brand)) return;
    next.weavers[user.id]={id:user.id,brand:profile.brand,lang:profile.lang,branding:profile.branding};
    for(const l of data.listings) {
      if (next.listings.some(item=>item.id===l.id)) continue;
      if (l.weaverId!==user.id || !/^l_[a-z0-9_-]{3,80}$/i.test(l.id) || !l.published ||
          !["saree","fabric"].includes(l.garment) || typeof l.title!=="string" || !l.title.trim() ||
          !Number.isSafeInteger(l.price) || l.price<1 || !Array.isArray(l.colours) || !Array.isArray(l.styles) ||
          !["svg","upload","photo"].includes(l.image?.kind) ||
          (l.image.kind==="upload" && !/^data:image\/(jpeg|png|webp);base64,/i.test(l.image.data)) ||
          (l.image.kind==="photo" && l.image.src!=="collection.jpg")) return;
      next.listings.unshift({...l,brand:profile.brand,createdAt:Date.now(),stats:{views:{},samples:0,trials:0}});
    }
  }
  for (const item of data.listings) {
    const stored=next.listings.find(l=>l.id===item.id);
    if (stored?.published && item.stats?.views?.link === (stored.stats?.views?.link || 0)+1)
      stored.stats.views.link=item.stats.views.link;
  }
  const seen=new Set();
  for(const r of data.messages) {
    if (!r || !Array.isArray(r.thread) || seen.has(r.id) || !/^req_[\w-]{5,80}$/.test(r.id)) return;
    seen.add(r.id);
    const oldRequest=next.messages.find(x=>x.id===r.id);
    if (!oldRequest) {
      if (r.paymentMethod !== undefined || maker || r.buyerId!==user.role || r.thread.length || r.review || r.accountId && r.accountId!==user.id) return;
      const listing=next.listings.find(l=>l.id===r.listingId);
      if (!listing || listing.weaverId!==r.weaverId) return;
      next.messages.unshift({...r,accountId:user.id,buyerName:user.name,at:Date.now()});
      continue;
    }
    if (r.paymentMethod !== oldRequest.paymentMethod && !(oldRequest.status==="accepted" && r.status==="paid" &&
        !maker && ["Demo UPI","Demo card · 4242"].includes(r.paymentMethod))) return;
    if (!owns(oldRequest,user) || oldRequest.weaverId!==r.weaverId || oldRequest.listingId!==r.listingId ||
        oldRequest.accountId!==r.accountId || oldRequest.buyerId!==r.buyerId) return;
    if (equal(oldRequest,r)) continue;
    if (oldRequest.status!==r.status) {
      const sellerAction=["quoted","clarifying","declined","dispatched"].includes(r.status);
      if (sellerAction!==maker && !(sellerAction && !maker && next.weavers[r.weaverId]?.seeded &&
          ((r.status==="dispatched" && oldRequest.status==="paid") || (r.status==="quoted" && oldRequest.status==="requested")))) return;
    }
    if (!equal(oldRequest.quote,r.quote)) {
      if (!maker) {
        const listing=next.listings.find(l=>l.id===r.listingId);
        if (!next.weavers[oldRequest.weaverId]?.seeded || oldRequest.status!=="requested" || r.status!=="quoted" ||
            r.quote?.amount!==listing.price*(Number(oldRequest.requirements?.quantity)||1) || r.quote?.days!==(listing.leadDays||7)) return;
      }
    }
    if (maker && !equal(oldRequest.review,r.review)) return;
    if (!equal(r.thread,oldRequest.thread)) {
      const last=r.thread.at(-1);
      if (r.thread.length!==oldRequest.thread.length+1 || !equal(r.thread.slice(0,-1),oldRequest.thread) ||
          last?.role!==user.role || typeof last.text!=="string" || last.text.length>600) return;
    }
    for (const key of ["status","thread","quote","review","paymentMethod"]) if (r[key]!==undefined) oldRequest[key]=r[key];
  }
  return next;
}
