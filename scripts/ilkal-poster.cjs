const {chromium}=require("playwright");
const fs=require("node:fs");
const {execFileSync}=require("node:child_process");
const url="https://loombloom-weaves.vercel.app/#/c/l_ilkal";
const qr=JSON.parse(execFileSync("python",["-c","import cv2,json,sys;print(json.dumps(cv2.QRCodeEncoder_create().encode(sys.argv[1]).tolist()))",url]));
const path=qr.map((row,y)=>row.map((v,x)=>v?"":`M${x} ${y}h1v1h-1z`).join("")).join("");
(async()=>{
const browser=await chromium.launch({channel:"chrome"});
const page=await browser.newPage({viewport:{width:1080,height:1350}});
await page.setContent(`<!doctype html><meta charset=utf-8>
<style>
@page{size:1080px 1350px;margin:0}
*{box-sizing:border-box}body{margin:0;background:#f8efdc;color:#501322;font-family:Georgia;position:relative;width:1080px;height:1350px;overflow:hidden}
header,footer{display:flex;align-items:center;justify-content:space-between}header{height:102px;border-bottom:2px solid #a77642;margin:0 56px;font-size:34px}
b,small{font: bold 19px Arial;letter-spacing:4px}main{display:flex;align-items:center;height:255px;margin:0 50px;gap:66px}
h1{font:normal 207px/.95 Georgia;letter-spacing:-14px;margin:0}i{font:italic 39px/1.22 Georgia}
figure{margin:0 55px;height:708px;overflow:hidden;position:relative;background:#581325}
img{width:100%;height:100%;object-fit:cover;object-position:center 49%}
section{height:19px;background:repeating-linear-gradient(90deg,#9f6531 0 2px,transparent 2px 6px),#64172b;margin:0 55px;border-block:4px double #e8c582}
footer{padding:36px 55px 27px}strong{font:normal 51px Georgia;display:block;margin-top:10px}
svg{width:155px;height:155px;background:white;display:block}
a{color:inherit;text-decoration:none}aside{position:absolute;bottom:20px;left:55px;font:16px Arial;color:#624938}
</style>
<header>Sharadha Handlooms <b>LOOM &amp; BLOOM</b></header>
<main><h1>Ilkal</h1><i>Follow the stripes<br>to the temple peaks.</i></main>
<section></section><figure><img src="data:image/jpeg;base64,${fs.readFileSync('ilkal-photograph.jpg').toString('base64')}"></figure><section></section>
<footer><a href="${url}"><small>ILKAL, KARNATAKA &nbsp; / &nbsp; COTTON</small><strong>Explore the weave · ₹2,450</strong></a>
<a href="${url}"><svg viewBox="-2 -2 ${qr.length+4} ${qr.length+4}" shape-rendering="crispEdges"><path d="${path}"/></svg></a></footer>
<aside><a href="https://commons.wikimedia.org/wiki/File:Ilkal_saree.jpg">Ilkal reference photograph: T B Dinesh · CC0</a> &nbsp; / &nbsp; Listing design differs from photograph.</aside>`);
await page.evaluate(()=>document.images[0].decode());
await page.screenshot({path:"ilkal-poster.png"});
await page.pdf({path:"ilkal-poster.pdf",printBackground:true,preferCSSPageSize:true});
await page.evaluate(()=>{document.body.style.zoom=".35"});
await page.screenshot({path:".loom-data/preview-ad.png",clip:{x:0,y:0,width:378,height:473}});
await browser.close();
})();
