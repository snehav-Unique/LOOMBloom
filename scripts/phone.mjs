// Opt-in preview on a single private interface. Never expose the database port.
import {networkInterfaces} from "node:os";
import {execFileSync} from "node:child_process";
import {mkdirSync,existsSync} from "node:fs";
const addresses = Object.values(networkInterfaces()).flat().filter(i=>!i.internal && i.family==="IPv4" &&
  /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)).map(i=>i.address);
const ip = process.argv[2] || addresses[0];
if (!addresses.includes(ip)) throw new Error("Choose a private adapter: "+addresses.join(", "));
const gitSSL = "C:/Program Files/Git/usr/bin/openssl.exe";
mkdirSync(".loom-data",{recursive:true});
execFileSync(existsSync(gitSSL)?gitSSL:"openssl",["req","-x509","-newkey","rsa:2048","-nodes","-days","3",
  "-subj","/CN="+ip,"-addext","subjectAltName=IP:"+ip,"-keyout",".loom-data/phone.key","-out",".loom-data/phone.crt"],
  {windowsHide:true,stdio:["ignore","ignore","pipe"]});
process.env.LOOM_PHONE_IP=ip;
await import("../server.mjs");
