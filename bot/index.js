// Aicloudy Discord bot (24/7 background worker)
// - Server locked to GUILD_ID: leaves any other server, ignores any other interaction.
// - Role tiers: OWNER_ROLE_ID -> Owner, VERIFIED_ROLE_ID -> Verified, everyone else -> Member.
// - Reads profile data and saved site data from the Aicloudy site bot API.

import http from "node:http";
import {
  Client,
  GatewayIntentBits,
  Events,
  SlashCommandBuilder,
  EmbedBuilder,
  ActivityType,
} from "discord.js";

const TOKEN = process.env.DISCORD_BOT_TOKEN;
const GUILD_ID = process.env.GUILD_ID || "1517657288444346398";
const OWNER_ROLE_ID = process.env.OWNER_ROLE_ID || "1560096573835182200";
const VERIFIED_ROLE_ID = process.env.VERIFIED_ROLE_ID || "1517662442119762052";
const BRAND = 0xe5482a;
const SITE_URL = (process.env.SITE_URL || "https://aicloudy.robloxgamee1231.workers.dev").replace(/\/$/, "");

if (!TOKEN) {
  console.error("[fatal] DISCORD_BOT_TOKEN is not set");
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const commands = [
  new SlashCommandBuilder().setName("ping").setDescription("Check if the bot is awake").toJSON(),
  new SlashCommandBuilder().setName("whoami").setDescription("Show your access tier in this server").toJSON(),
  new SlashCommandBuilder().setName("server").setDescription("Show server and bot status").toJSON(),
  new SlashCommandBuilder()
    .setName("profile")
    .setDescription("Show a member's Aicloudy site profile")
    .addUserOption((o) => o.setName("user").setDescription("Member to look up").setRequired(false))
    .toJSON(),
  new SlashCommandBuilder().setName("library").setDescription("Show your saved creations from the Aicloudy site").toJSON(),
  new SlashCommandBuilder().setName("feed").setDescription("Show the latest community videos from the Aicloudy site").toJSON(),
  new SlashCommandBuilder()
    .setName("video")
    .setDescription("Generate a video")
    .addStringOption((o) => o.setName("prompt").setDescription("What to generate").setRequired(true))
    .addStringOption((o) => o.setName("model").setDescription("Model slug (default veo-3.1-lite)").setRequired(false))
    .addStringOption((o) => o.setName("aspect").setDescription("Aspect ratio (default 16:9)").setRequired(false))
    .addStringOption((o) => o.setName("duration").setDescription("Duration like 5s").setRequired(false))
    .toJSON(),
];

// Calls the site's bot API. The site checks the same bot token, so the bot reads
// the profile data and saved site data that members create on the website.
async function siteFetch(path) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(`${SITE_URL}${path}`, {
      headers: { Authorization: `Bot ${TOKEN}`, Accept: "application/json" },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`site responded ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function tierOf(member) {
  if (member.roles.cache.has(OWNER_ROLE_ID)) return { key: "owner", label: "Owner", color: 0xf5b301, emoji: "👑" };
  if (member.roles.cache.has(VERIFIED_ROLE_ID)) return { key: "verified", label: "Verified", color: 0x22c55e, emoji: "✅" };
  return { key: "member", label: "Member", color: 0x9ca3af, emoji: "👤" };
}

function formatUptime(ms) {
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${d}d ${h}h ${m}m`;
}

client.once(Events.ClientReady, async () => {
  console.log(`[ready] Logged in as ${client.user.tag} (${client.user.id})`);
  client.user.setActivity("Aicloudy", { type: ActivityType.Watching });

  for (const guild of client.guilds.cache.values()) {
    if (guild.id !== GUILD_ID) {
      console.log(`[lock] Leaving non-locked server ${guild.name} (${guild.id})`);
      await guild.leave().catch((e) => console.error("[lock] leave failed", e));
    }
  }

  try {
    const guild = client.guilds.cache.get(GUILD_ID);
    if (guild) {
      await client.application.commands.set(commands, GUILD_ID);
      console.log(`[ready] Slash commands registered in ${guild.name} (${GUILD_ID})`);
    } else {
      console.warn(`[warn] Bot is not in the locked server ${GUILD_ID} yet. Invite it, then restart or wait.`);
    }
  } catch (e) {
    console.error("[commands] register failed", e);
  }
});

client.on(Events.GuildCreate, async (guild) => {
  if (guild.id !== GUILD_ID) {
    console.log(`[lock] Joined non-locked server ${guild.name} (${guild.id}) — leaving`);
    await guild.leave().catch(() => {});
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  // Server lock
  if (interaction.guildId !== GUILD_ID) {
    return interaction.reply({ content: "This bot is locked to another server.", ephemeral: true }).catch(() => {});
  }

  try {
    if (interaction.commandName === "ping") {
      const sentAt = Date.now();
      await interaction.reply({ content: "Pinging…", ephemeral: true });
      const latency = Date.now() - sentAt;
      const embed = new EmbedBuilder()
        .setColor(BRAND)
        .setTitle("🏓 Pong")
        .addFields(
          { name: "Round trip", value: `${latency} ms`, inline: true },
          { name: "Gateway", value: `${Math.round(client.ws.ping)} ms`, inline: true },
          { name: "Uptime", value: formatUptime(client.uptime ?? 0), inline: true },
        )
        .setFooter({ text: "Aicloudy bot" });
      return interaction.editReply({ embeds: [embed] });
    }

    if (interaction.commandName === "whoami") {
      const member = interaction.member;
      const tier = tierOf(member);
      const embed = new EmbedBuilder()
        .setColor(tier.color)
        .setAuthor({
          name: interaction.user.globalName || interaction.user.username,
          iconURL: interaction.user.displayAvatarURL({ size: 128 }),
        })
        .setTitle(`${tier.emoji} ${tier.label}`)
        .setDescription(
          tier.key === "owner"
            ? "You have full **Owner** access on the Aicloudy HUD."
            : tier.key === "verified"
              ? "You have **Verified** access on the Aicloudy HUD."
              : "You have basic **Member** access. Get the verified role to unlock more.",
        )
        .setFooter({ text: `Locked server: ${GUILD_ID}` });
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (interaction.commandName === "profile") {
      const target = interaction.options.getUser("user") || interaction.user;
      const data = await siteFetch(`/api/bot/profile?userId=${encodeURIComponent(target.id)}`);
      const p = data.profile || {};
      const tierKey = p.tier || "member";
      const tierEmoji = tierKey === "owner" ? "👑" : tierKey === "verified" ? "✅" : "👤";
      const tierColor = tierKey === "owner" ? 0xf5b301 : tierKey === "verified" ? 0x22c55e : 0x9ca3af;
      const deco = p.decoration && p.decoration.name ? p.decoration.name : p.decoration && p.decoration.url ? "Custom decoration" : "None";
      const effect = p.profileEffect && p.profileEffect.name ? p.profileEffect.name : p.profileEffect && p.profileEffect.url ? "Custom effect" : "None";
      const embed = new EmbedBuilder()
        .setColor(tierColor)
        .setAuthor({
          name: p.displayName || target.username,
          iconURL: p.avatarUrl || target.displayAvatarURL({ size: 128 }),
        })
        .setTitle(`${tierEmoji} ${p.roleName || tierKey}`)
        .setThumbnail(p.avatarUrl || null)
        .addFields(
          { name: "Avatar decoration", value: deco, inline: true },
          { name: "Profile effect", value: effect, inline: true },
          { name: "Saved creations", value: `${p.generationsCount ?? 0}`, inline: true },
          { name: "Feed posts", value: `${p.postsCount ?? 0}`, inline: true },
          {
            name: "Aicloudy profile",
            value: p.joinedAt ? `Saved on the site <t:${Math.floor(p.joinedAt / 1000)}:R>` : "Not signed in on the site yet",
            inline: false,
          },
        )
        .setFooter({ text: "Aicloudy site profile data" });
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (interaction.commandName === "library") {
      const data = await siteFetch(`/api/bot/library?userId=${encodeURIComponent(interaction.user.id)}&limit=5`);
      const items = data.generations || [];
      if (!items.length) {
        return interaction.reply({ content: "You have no saved creations on the site yet. Make one in the Create tab.", ephemeral: true });
      }
      const lines = items.map((g, i) => {
        const when = g.createdAt ? `<t:${Math.floor(g.createdAt / 1000)}:R>` : "";
        const prompt = String(g.prompt || "").replace(/\s+/g, " ").slice(0, 120);
        return `**${i + 1}. Video** · ${g.aspect || "16:9"} · ${when}\n${prompt}`;
      });
      const embed = new EmbedBuilder()
        .setColor(BRAND)
        .setTitle("Your saved creations")
        .setDescription(lines.join("\n\n"))
        .setFooter({ text: "Synced from the Aicloudy site" });
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (interaction.commandName === "feed") {
      const data = await siteFetch("/api/bot/feed?limit=5");
      const posts = data.posts || [];
      if (!posts.length) {
        return interaction.reply({ content: "The community feed is empty right now.", ephemeral: true });
      }
      const lines = posts.map((p) => {
        const author = (p.user && (p.user.displayName || p.user.username)) || "Member";
        const when = p.createdAt ? `<t:${Math.floor(p.createdAt / 1000)}:R>` : "";
        const title = String(p.title || "Untitled").replace(/[\[\]]/g, "");
        return `**[${title}](${p.videoUrl})** · by ${author} · ${when}`;
      });
      const embed = new EmbedBuilder()
        .setColor(BRAND)
        .setTitle("Community feed")
        .setDescription(lines.join("\n"))
        .setFooter({ text: "Latest posts from the Aicloudy site" });
      return interaction.reply({ embeds: [embed] });
    }

    if (interaction.commandName === "video") {
      await interaction.deferReply();
      const prompt = interaction.options.getString("prompt");
      const model = interaction.options.getString("model") || "veo-3.1-lite";
      const aspect = interaction.options.getString("aspect") || "16:9";
      const duration = interaction.options.getString("duration") || "5s";
      let genRes;
      try {
        genRes = await fetch(`${SITE_URL}/api/bot/video/generate`, {
          method: "POST",
          headers: { Authorization: `Bot ${TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({ userId: interaction.user.id, prompt, model, aspect, duration }),
        });
      } catch {
        return interaction.editReply("Could not reach the service. Try again.");
      }
      if (!genRes.ok) {
        return interaction.editReply("Could not start the generation. Try again.");
      }
      const genData = await genRes.json();
      const taskId = genData.taskId;
      let done = false;
      for (let i = 0; i < 70 && !done; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        let stRes;
        try {
          stRes = await fetch(`${SITE_URL}/api/bot/video/status?taskId=${encodeURIComponent(taskId)}`, {
            headers: { Authorization: `Bot ${TOKEN}`, Accept: "application/json" },
          });
        } catch {
          continue;
        }
        if (!stRes.ok) continue;
        const st = await stRes.json();
        if (st.status === "completed" && st.output && st.output.videoUrl) {
          done = true;
          const embed = new EmbedBuilder()
            .setColor(BRAND)
            .setTitle("Your video is ready")
            .setDescription(String(prompt).slice(0, 300))
            .addFields({ name: "Video", value: st.output.videoUrl })
            .setFooter({ text: "Aicloudy" });
          if (st.output.thumbnailUrl) embed.setThumbnail(st.output.thumbnailUrl);
          return interaction.editReply({ embeds: [embed] });
        }
        if (st.status === "failed") {
          done = true;
          return interaction.editReply("Generation failed. Try again.");
        }
      }
      if (!done) return interaction.editReply("Still processing. Check /library later.");
      return;
    }

    if (interaction.commandName === "server") {
      const guild = interaction.guild;
      const embed = new EmbedBuilder()
        .setColor(BRAND)
        .setTitle(guild.name)
        .setThumbnail(guild.iconURL({ size: 128 }) || null)
        .addFields(
          { name: "Members", value: `${guild.memberCount}`, inline: true },
          { name: "Locked server ID", value: `\`${GUILD_ID}\``, inline: true },
          { name: "Bot uptime", value: formatUptime(client.uptime ?? 0), inline: true },
          { name: "Owner role", value: `<@&${OWNER_ROLE_ID}>`, inline: true },
          { name: "Verified role", value: `<@&${VERIFIED_ROLE_ID}>`, inline: true },
        )
        .setFooter({ text: "Aicloudy bot · running 24/7" });
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }
  } catch (e) {
    console.error("[interaction] error", e);
    const msg = { content: "Something went wrong. Try again.", ephemeral: true };
    if (interaction.replied || interaction.deferred) await interaction.followUp(msg).catch(() => {});
    else await interaction.reply(msg).catch(() => {});
  }
});

client.on(Events.Error, (e) => console.error("[client error]", e));
client.on(Events.Warn, (w) => console.warn("[client warn]", w));
client.on(Events.ShardDisconnect, (event, id) => console.warn(`[shard ${id}] disconnected: ${event.code}`));
client.on(Events.ShardReconnecting, (id) => console.log(`[shard ${id}] reconnecting`));
client.on(Events.ShardResume, (id) => console.log(`[shard ${id}] resumed`));

process.on("unhandledRejection", (e) => console.error("[unhandledRejection]", e));
process.on("uncaughtException", (e) => console.error("[uncaughtException]", e));

// Tiny health server. Render web services must bind to PORT and answer HTTP.
// The Cloudflare Worker pings this every 5 minutes, so the free instance stays awake 24/7.
const PORT = Number(process.env.PORT || 10000);
const server = http.createServer((req, res) => {
  const payload = {
    ok: true,
    service: "aicloudy-bot",
    ready: client.isReady(),
    bot: client.user ? { id: client.user.id, tag: client.user.tag } : null,
    uptimeSeconds: Math.floor((client.uptime ?? 0) / 1000),
    linkedSite: SITE_URL,
    lockedGuildId: GUILD_ID,
    time: new Date().toISOString(),
  };
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(payload));
});
server.listen(PORT, "0.0.0.0", () => console.log(`[http] health server listening on :${PORT}`));

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, async () => {
    console.log(`[shutdown] ${sig} received`);
    server.close();
    await client.destroy();
    process.exit(0);
  });
}

// Heartbeat log so the Render logs show the worker is alive.
setInterval(() => {
  console.log(`[alive] ${new Date().toISOString()} uptime=${formatUptime(client.uptime ?? 0)} ping=${Math.round(client.ws.ping)}ms`);
}, 10 * 60 * 1000).unref();

async function start() {
  try {
    await client.login(TOKEN);
  } catch (e) {
    console.error("[login] failed, retrying in 15s", e);
    setTimeout(start, 15000);
  }
}
start();
