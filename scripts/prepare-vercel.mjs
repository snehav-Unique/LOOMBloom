import { unlinkSync, existsSync, mkdirSync, copyFileSync, readdirSync, writeFileSync, readFileSync } from "node:fs";
import vm from "node:vm";
const out = ".loom-data/vercel-site";
for (const dir of ["api","js","public/js"]) mkdirSync(out+"/"+dir,{recursive:true});
// Do not republish stale media left in a previous staging directory.
for (const dir of [out+"/public",out+"/.vercel/output/static"]) {
  if (existsSync(dir)) for (const file of readdirSync(dir))
    if (/^[\w-]+\.(jpg|png|webm)$/.test(file)) unlinkSync(dir+"/"+file);
}
for (const file of ["index.html","style.css","jury.css"]) copyFileSync(file,out+"/public/"+file);
for (const dir of readdirSync("assets",{withFileTypes:true}).filter(d=>d.isDirectory())) {
  for (const file of readdirSync("assets/"+dir.name)) {
    if (!/^[\w-]+\.(jpg|png|webm)$/.test(file)) continue;
    if (existsSync(out+"/public/"+file)) throw Error("Duplicate asset: "+file);
    copyFileSync("assets/"+dir.name+"/"+file,out+"/public/"+file);
  }
}
for (const file of readdirSync("js").filter(f=>f.endsWith(".js")))
  copyFileSync("js/"+file,out+"/public/js/"+file);
for (const file of ["accounts.mjs","database.mjs","server.mjs","lyzr.mjs","sourcing.mjs","fitting.mjs","js/jury-rules.js","js/sarees.js"])
  copyFileSync(file,out+"/"+file);
copyFileSync("node_modules/three/build/three.module.min.js",out+"/public/js/three-core.js");
const seed = vm.runInNewContext(["lexicon","ai","jury-rules","sarees","store"].map(f=>readFileSync("js/"+f+".js","utf8")).join("\n")+"\nStore.state", {localStorage:{getItem(){return null}}});
if (!seed?.listings?.length) throw Error("Missing demo seed");
writeFileSync(out+"/seed.json", JSON.stringify(seed));
writeFileSync(out+"/api/index.mjs", 'import handler from "../server.mjs"; export default (req,res) => {const path=new URL(req.url,"https://localhost").searchParams.get("route"); if(path) req.url="/api/"+path; return handler(req,res)}\n');
writeFileSync(out+"/package.json",JSON.stringify({name:"loombloom",private:true,engines:{node:"24.x"},dependencies:{pg:"8.23.1"}}));
writeFileSync(out+"/vercel.json",JSON.stringify({functions:{"api/index.mjs":{includeFiles:"{seed.json,public/collection-*.jpg,public/fitting-*.jpg}",maxDuration:60}},rewrites:[{source:"/api/:path*",destination:"/api"}]}));
import {cpSync} from "node:fs";
const output = out + "/.vercel/output";
const fn = output + "/functions/api.func";
mkdirSync(fn,{recursive:true});
cpSync(out+"/public",output+"/static",{recursive:true});
// Serve the cached pose runtime from the same origin on mobile networks.
const visionFiles = ["pose_landmarker_lite.task","vision_bundle.mjs",
  ...["internal","nosimd_internal"].flatMap(name =>
    ["js","wasm"].map(ext => "wasm/vision_wasm_"+name+"."+ext))];
if (visionFiles.every(file => existsSync(".loom-data/vision/"+file))) {
  mkdirSync(output+"/static/vision/wasm",{recursive:true});
  for (const file of visionFiles) copyFileSync(".loom-data/vision/"+file,output+"/static/vision/"+file);
}
for (const file of ["accounts.mjs","server.mjs","database.mjs","fitting.mjs","lyzr.mjs","sourcing.mjs","js","seed.json","package.json"])
  cpSync(out+"/"+file,fn+"/"+file,{recursive:true});
mkdirSync(fn+"/public",{recursive:true});
for (const file of readdirSync(out+"/public").filter(f=>/^(collection-|fitting-).*jpg$/.test(f)))
  copyFileSync(out+"/public/"+file,fn+"/public/"+file);
writeFileSync(fn+"/.vc-config.json",JSON.stringify({runtime:"nodejs24.x",handler:"server.mjs",launcherType:"Nodejs",maxDuration:60}));
writeFileSync(output+"/config.json",JSON.stringify({version:3,routes:[{src:"^/api/(.*)$",dest:"/api"},{handle:"filesystem"},{src:"^/$",dest:"/index.html"}]}));
