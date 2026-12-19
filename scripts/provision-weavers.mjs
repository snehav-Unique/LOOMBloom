import {randomBytes, scryptSync, timingSafeEqual} from "node:crypto";
import {existsSync,readFileSync,writeFileSync} from "node:fs";
import pg from "pg";
import assert from "node:assert/strict";

// Deliberate administrative command, never invoked from public API routes.
const hosted = process.argv.includes("--production");
if (hosted) {
  delete process.env.VERCEL;
  assert(process.env.DATABASE_URL);
  process.env.LOOM_POSTGRES_URL = process.env.DATABASE_URL;
} else {
  assert(!process.env.LOOM_POSTGRES_URL && !process.env.LOOM_DATABASE);
}
await import("../accounts.mjs");
const client = new pg.Client(hosted ? {connectionString:process.env.DATABASE_URL} :
  {host:"127.0.0.1",port:55432,user:"loom",database:"loombloom",password:readFileSync(".loom-data/postgres.key","utf8")});
const sellers = [
  ["w_sharadha","sharadha","Sharadha Handlooms"],
  ["w_krish","krish","Krish Handlooms"]
];
const path = ".loom-data/weaver-logins.json";
if (!existsSync(path)) writeFileSync(path,JSON.stringify(sellers.map(([,username,brand])=>
  ({brand,username,password:randomBytes(18).toString("base64url")})),null,2),{mode:0o600,flag:"wx"});
const logins = JSON.parse(readFileSync(path,"utf8"));
const designs = [
  "The first line we drew was a row of temple peaks. Fold the cloth once and the points become a narrow crown; open it out and the whole border comes into view.",
  "A single blossom sets the spacing for the next. We left a little ground between the repeats so the flowers remain distinct when the cotton gathers into pleats.",
  "We imagined a climbing vine crossing a window. The small breaks between its leaves are as important as the leaves themselves: they let the cotton ground show through.",
  "The diamond begins as a plan for the yarn rather than a drawing on finished cloth. In this ikat study, the softer outlines keep the geometry from looking rigid.",
  "The curve of a peacock feather gave us a starting point. We kept the smaller motifs quiet so the border can catch the light as the pallu moves.",
  "For this brocade study, we paired the weight of a floral repeat with a bright edge. Let the pallu fall open to see the pattern change as the silk turns.",
  "We treated each buta like a small pause in a line of music. The spaces between motifs leave room for the silk-cotton ground to change in the light.",
  "A lotus opening on still water inspired this Kalamkari study. Follow the outline from petal to petal and notice how the spaces between the blooms echo their shape.",
  "This design started with a pencil-thin stripe. At a distance the lines soften into one field; close up, their spacing sets the rhythm of the cotton.",
  "The irregular texture of tussar was our starting point. Small motifs leave broad stretches of silk uncovered so the uneven thread remains part of the design."
];
const shades = [
  "We chose red for the warmth of a lamp just after dusk. Across a deep fold it darkens, bringing the pattern forward.",
  "The blue recalls the sky just before nightfall. Spread the pallu in daylight to see the quieter contrast between motif and ground.",
  "The green came from the underside of a leaf. A narrow pleat puts its shaded and sunlit tones side by side.",
  "Mustard brings the warmth of a turmeric market to this version. The colour gives even the narrowest visible strip a strong presence.",
  "We took the pink from a flower bud rather than an open bloom. A loose drape lets the softer ground frame the details.",
  "The purple was chosen for its contrast between light and shadow. Look at the ridge of a pleat and then into its valley.",
  "Cream brings the design back to the colour of unbleached thread. In this quieter version the outline of each detail carries the story."
];
const originals = {
  l_ilkal:[0,"Red was the starting point for this Ilkal design. A gold edge gives the eye somewhere to rest, and each pleat turns the single bright band into a series of small flashes."],
  l_ilkal2:[0,"We reversed the emphasis of our red Ilkal study. Here a dark field frames a row of red peaks, like a distant roofline at the end of the day."],
  l_ikat:[1,"A streak of blue against black was the first sketch for this Pochampally design. The softened outlines recall the way dyed yarns meet at the loom, bringing movement to a still fold."],
  l_checks:[1,"We pictured a lattice window at twilight. Black lines divide the blue into small panes that narrow and widen as the cloth gathers."],
  l_gadwal_checks_small:[1,"This Gadwal study began with a square of cream against blue. Repeating it at a small scale gives a different impression from across the room and up close."],
  l_gadwal_blue_slow:[1,"Imagine two paths running beside one another. The blue and maroon stripes stay parallel across the open cloth, then meet and separate again in the pleats."],
  l_gadwal_blue_premium:[1,"We used a line of gold peaks to mark the turn from blue ground to border. Draped over a shoulder, the edge traces a clean diagonal across the body."],
  l_kanchi:[1,"Green leaves lit from behind inspired this Kanjeevaram pairing. A turn of the silk changes the brightness of the gold and gives the border a second life in motion."],
  l_jamdani:[0,"We wanted a pattern as quiet as a shadow on a white wall. Grey against white lets the fine Jamdani details emerge slowly as you move closer."],
  l_mangalagiri:[0,"For this Mangalagiri design, think of a yellow field edged by green. A fine line of zari marks the meeting point, like sunlight on the edge of a leaf."],
  l_tussar:[0,"We kept a natural beige ground so the irregular grain of tussar could be seen. Maroon stripes draw a steady line across that changing texture."]
};
await client.connect();
try {
  await client.query("BEGIN");
  const {rows:[row]}=await client.query("SELECT data FROM private_marketplace WHERE id=1 FOR UPDATE");
  const data=JSON.parse(row.data);
  for (const [id,username,brand] of sellers) {
    const {password}=logins.find(x=>x.username===username);
    const salt=randomBytes(16).toString("hex");
    const hash=s=>scryptSync(password,s,64,{N:32768,r:8,p:3,maxmem:67108864});
    await client.query("INSERT INTO loom_users (id,username,name,role,salt,verifier) VALUES ($1,$2,$3,'weaver',$4,$5) ON CONFLICT DO NOTHING",
      [id,username,brand,salt,hash(salt).toString("hex")]);
    const {rows:[owner]}=await client.query("SELECT salt, verifier FROM loom_users WHERE id=$1 AND username=$2 AND role='weaver'",[id,username]);
    assert(owner && timingSafeEqual(hash(owner.salt),Buffer.from(owner.verifier,"hex")),"Existing account conflict; no credentials changed");
    data.weavers[id] ??= {id,brand,lang:"en",branding:{template:"heritage"}};
  }
  const counts=[0,0], texts=new Set();
  for (const l of data.listings) {
    if (l.garment!=="saree") continue;
    let design=originals[l.id];
    const n=/^saree_(\d+)$/.exec(l.id)?.[1]-1;
    if (n>=0 && n<70) {
      const family=Math.floor(n/7);
      design=[[0,1,0,1,1,1,0,0,0,1][family],designs[family]+" "+shades[n%7]];
    }
    if (!design) continue;
    const [index,text]=design;
    const [id,,brand]=sellers[index];
    assert(data.weavers[l.weaverId]?.seeded || l.weaverId===id);
    l.region ??= data.weavers[l.weaverId].place;
    Object.assign(l,{weaverId:id,brand,story:text,illustratedStory:true});
    for(const entry of data.stories.filter(s=>s.listingId===l.id)) entry.weaverId=id;
    counts[index]++;
    texts.add(text);
  }
  assert.equal(texts.size,81);
  await client.query("UPDATE private_marketplace SET data=$1, revision=revision+1 WHERE id=1",[JSON.stringify(data)]);
  await client.query("COMMIT");
  console.log(hosted?"Production":"Local",counts,"unique stories:",texts.size);
} catch(error) {
  await client.query("ROLLBACK");
  throw error;
} finally { await client.end(); }
