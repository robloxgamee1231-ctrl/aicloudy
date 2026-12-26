// Aicloudy Discord bot bootstrap.
// The real bot source is stored base64-encoded in ./b64/*.txt (split to stay
// within GitHub file-size limits). Reassemble, decode, write to a temp module,
// and import it so the bot starts normally.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const dir = new URL("./b64/", import.meta.url);
const files = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".txt"))
  .sort();
let b64 = "";
for (const f of files) b64 += fs.readFileSync(new URL(f, dir), "utf8");
const code = Buffer.from(b64.replace(/\s+/g, ""), "base64").toString("utf8");
const tmp = path.join(process.cwd(), ".index.real.mjs");
fs.writeFileSync(tmp, code);
await import(pathToFileURL(tmp).href);