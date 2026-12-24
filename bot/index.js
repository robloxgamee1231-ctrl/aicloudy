// Aicloudy Discord bot (runs 24/7)
// - Server locked to GUILD_ID: leaves any other server, ignores any other interaction.
// - Role tiers: OWNER_ROLE_ID -> Owner, VERIFIED_ROLE_ID -> Verified, everyone else -> Member.
// - Small HTTP health server on PORT so Render can run it as a web service and the
//   Cloudflare Worker cron can ping it every 5 minutes to keep the free instance awake.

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

if (!TOKEN) {
  console.error("[fatal] DISCORD_BOT_TOKEN is not set");
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const commands = [
  new SlashCommandBuilder().setName("ping").setDescription("Check if the bot is awake").toJSON(),
  new SlashCommandBuilder().setName("whoami").setDescription("Show your access tier in this server").toJSON(),
  new SlashCommandBuilder().setName("server").setDescription("Show server and bot status").toJSON(),
];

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
  } else {
    client.application.commands.set(commands, GUILD_ID).catch((e) => console.error("[commands] register failed", e));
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
