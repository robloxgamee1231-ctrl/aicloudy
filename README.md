# Aicloudy

- `bot/` — Discord bot (discord.js). Runs 24/7 as a Render background worker.
- Site (Cloudflare Worker + assets) is deployed from the Freebuff workspace with `wrangler deploy`.

## Bot rules

- Server locked to guild `1517657288444346398`. The bot leaves any other server.
- Owner role `1560096573835182200`, Verified role `1517662442119762052`.
- Commands: `/ping`, `/whoami`, `/server`, `/profile [user]`, `/library`, `/feed`.
- `/profile`, `/library` and `/feed` read the site's data through the site bot API
  (`/api/bot/profile`, `/api/bot/library`, `/api/bot/feed`) using `DISCORD_BOT_TOKEN`.

## Site data (Cloudflare KV)

The Worker's `FEED` KV namespace stores:

- `profile:<discordId>` — member profile (name, avatar, tier, avatar decoration, profile effect, joined date). Saved on Discord login.
- `gen:<discordId>` — the member's saved creations (Library). Saved on each Generate.
- `feed:posts` — community video posts.

## Bot env vars

| Name | Value |
| --- | --- |
| `DISCORD_BOT_TOKEN` | Bot token |
| `GUILD_ID` | `1517657288444346398` |
| `OWNER_ROLE_ID` | `1560096573835182200` |
| `VERIFIED_ROLE_ID` | `1517662442119762052` |
| `SITE_URL` | optional, defaults to `https://aicloudy.robloxgamee1231.workers.dev` |
