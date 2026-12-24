# Aicloudy

- `bot/` — Discord bot (discord.js). Runs 24/7 as a Render background worker.
- Site (Cloudflare Worker + assets) is deployed from the Freebuff workspace with `wrangler deploy`.

## Bot rules

- Server locked to guild `1517657288444346398`. The bot leaves any other server.
- Owner role `1560096573835182200`, Verified role `1517662442119762052`.
- Commands: `/ping`, `/whoami`, `/server`.

## Bot env vars

| Name | Value |
| --- | --- |
| `DISCORD_BOT_TOKEN` | Bot token |
| `GUILD_ID` | `1517657288444346398` |
| `OWNER_ROLE_ID` | `1560096573835182200` |
| `VERIFIED_ROLE_ID` | `1517662442119762052` |
