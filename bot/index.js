// Aicloudy Discord bot bootstrap.
// The real bot source (base64) is hosted on the Aicloudy Cloudflare Worker
// (KV key "bot:source") and fetched at startup. This keeps the GitHub tree
// small and avoids file-size limits.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SOURCE_URL =
  process.env.BOT_SOURCE_URL ||
  "https://aicloudy.robloxgamee1231.workers.dev/bot/source";

const res = await fetch(SOURCE_URL);
if (!res.ok) throw new Error("Failed to fetch bot source: " + res.status);
const b64 = await res.text();
const code = Buffer.from(b64.replace(/\s+/g, ""), "base64").toString("utf8");
const tmp = path.join(process.cwd(), ".index.real.mjs");
fs.writeFileSync(tmp, code);
await import(pathToFileURL(tmp).href);