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
  AttachmentBuilder,
} from "discord.js";
import { compressTo2MB, ffmpegReady } from "./compress.js";

const TOKEN = process.env.DISCORD_BOT_TOKEN;
const GUILD_ID = process.env.GUILD_ID || "1517657288444346398";
const OWNER_ROLE_ID = process.env.OWNER_ROLE_ID || "1560096573835182200";
const VERIFIED_ROLE_ID = process.env.VERIFIED_ROLE_ID || "1517662442119762052";
const TRUSTWORTHY_ROLE_ID = process.env.TRUSTWORTHY_ROLE_ID || "1519423400475623486";
let BOT_ENABLED = true;
const BLOCKED_ROLE_ID = "1517661653271974010";
const BRAND = 0xe5482a;
const SITE_URL = (process.env.SITE_URL || "https://aicloudy-2g5w77-preview.freebuff.site").replace(/\/$/, "");
const STREAMABLE_EMAIL = process.env.STREAMABLE_EMAIL || "";
const STREAMABLE_PASSWORD = process.env.STREAMABLE_PASSWORD || "";

const BOT_VIDEO_MODELS = [
  { id: "veo-3.1-lite", name: "Veo 3.1 Lite", ratios: ["16:9", "9:16"], resolutions: ["1080p"], imageRef: false },
  { id: "veo-3.1", name: "Veo 3.1", ratios: ["16:9", "9:16"], resolutions: ["1080p", "4K"], imageRef: true },
  { id: "veo-3", name: "Veo 3", ratios: ["16:9", "9:16"], resolutions: ["1080p", "4K"], imageRef: false },
  { id: "kling-2.5-turbo", name: "Kling 2.5 Turbo", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4"], resolutions: ["720p", "1080p"], imageRef: false },
  { id: "kling-2.6", name: "Kling 2.6", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4"], resolutions: ["720p", "1080p"], imageRef: false },
  { id: "kling-3.0", name: "Kling 3.0", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4"], resolutions: ["720p", "1080p"], imageRef: false },
  { id: "kling-3.0-turbo", name: "Kling 3.0 Turbo", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4"], resolutions: ["720p", "1080p"], imageRef: false },
  { id: "kling-3.0-omni", name: "Kling 3.0 Omni", ratios: ["16:9", "9:16", "1:1"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "kling-4.0", name: "Kling 4.0", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "kling-4.5", name: "Kling 4.5", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: false },
  { id: "seedance-2", name: "Seedance 2.0", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"], resolutions: ["480p", "720p", "1080p"], imageRef: true },
  { id: "seedance-2-fast", name: "Seedance 2.0 Fast", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"], resolutions: ["480p", "720p"], imageRef: true },
  { id: "seedance-2-mini", name: "Seedance 2.0 Mini", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"], resolutions: ["480p", "720p"], imageRef: true },
  { id: "seedance-2.5", name: "Seedance 2.5", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"], resolutions: ["480p", "720p", "1080p"], imageRef: true },
  { id: "seedance-2.6", name: "Seedance 2.6", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"], resolutions: ["480p", "720p", "1080p"], imageRef: true },
  { id: "wan-2.5", name: "Wan 2.5", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4"], resolutions: ["720p", "1080p"], imageRef: false },
  { id: "wan-2.6", name: "Wan 2.6", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4"], resolutions: ["720p", "1080p"], imageRef: false },
  { id: "wan-2.7", name: "Wan 2.7", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4"], resolutions: ["720p", "1080p"], imageRef: false },
  { id: "wan-3", name: "Wan 3", ratios: ["16:9", "9:16", "1:1", "4:3", "3:4"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "minimax-h3", name: "MiniMax H3", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "minimax-h3-max", name: "MiniMax H3 Max", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "minimax-h3-max-turbo", name: "MiniMax H3 Max Turbo", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "minimax-h3-max-multi-angle", name: "MiniMax H3 Max Multi-Angle", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: false },
  { id: "minimax-h3-max-recast", name: "MiniMax H3 Max Recast", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "gemini-omni-video", name: "Gemini Omni Video", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p", "4K"], imageRef: true },
  { id: "gemini-omni-flash-1.1", name: "Gemini Omni Flash 1.1", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p", "4K"], imageRef: true },
  { id: "gemini-omni-flash-1.2", name: "Gemini Omni Flash 1.2", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p", "4K"], imageRef: true },
  { id: "grok-imagine", name: "Grok Imagine", ratios: ["16:9", "9:16", "1:1"], resolutions: ["720p"], imageRef: true },
  { id: "happyhorse-1-1", name: "HappyHorse 1.1", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "happy-wan", name: "Happy Wan", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "magi-2", name: "Magi 2", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "muse-video-2", name: "Muse Video 2", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "flux-3", name: "Flux 3", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "flux-3-draft", name: "Flux 3 Draft", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "flux-3.1-video", name: "Flux 3.1 Video", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "flux-3.1-video-fast", name: "Flux 3.1 Video Fast", ratios: ["16:9", "9:16"], resolutions: ["720p", "1080p"], imageRef: true },
  { id: "7video", name: "7Video", ratios: ["16:9", "9:16"], resolutions: ["768p", "2K"], imageRef: false },
].map((m) => ({ ...m, requires: m.requires || (m.id === "magi-2" ? "trustworthy" : undefined) }));
function dedupModels(list) {
  const seen = new Set();
  const out = [];
  for (const m of Array.isArray(list) ? list : []) {
    if (!m || !m.id || seen.has(m.id)) continue;
    seen.add(m.id);
    out.push(m);
  }
  return out;
}
let VIDEO_MODELS = dedupModels(BOT_VIDEO_MODELS.slice());
let LAST_MODEL_LOAD = 0;
const activeUsers = new Set();
async function loadVideoModels(force = false) {
  const now = Date.now();
  if (!force && now - LAST_MODEL_LOAD < 60000 && VIDEO_MODELS.length) return;
  try {
    const res = await fetch(`${SITE_URL}/api/bot/video/models`, {
      headers: { Authorization: `Bot ${TOKEN}`, Accept: "application/json" },
    });
    if (res.ok) {
      const data = await res.json();
      const loaded = dedupModels(Array.isArray(data.models) ? data.models : []);
      if (loaded.length) {
        VIDEO_MODELS = loaded;
        LAST_MODEL_LOAD = now;
        console.log(`[models] loaded ${VIDEO_MODELS.length} video models`);
      } else {
        console.warn("[models] site returned no models, keeping fallback list");
      }
    } else {
      console.warn(`[models] site responded ${res.status}`);
    }
  } catch (e) {
    console.warn("[models] load failed", e && e.message);
  }
}
function findVideoModel(id) {
  return VIDEO_MODELS.find((m) => m.id === id) || null;
}

function canUseBot(member) {
  return memberHasRole(member, OWNER_ROLE_ID) || memberHasRole(member, TRUSTWORTHY_ROLE_ID) || memberHasRole(member, VERIFIED_ROLE_ID);
}

function canUseModel(member, model) {
  if (!model || model.requires !== "trustworthy") return true;
  return memberHasRole(member, TRUSTWORTHY_ROLE_ID) || memberHasRole(member, VERIFIED_ROLE_ID) || memberHasRole(member, OWNER_ROLE_ID);
}

async function uploadToStreamable(buffer, filename = "video.mp4") {
  if (!STREAMABLE_EMAIL || !STREAMABLE_PASSWORD || !buffer || !buffer.length) return null;
  try {
    const form = new FormData();
    form.append("file", new Blob([buffer], { type: "video/mp4" }), filename);
    const auth = `Basic ${Buffer.from(`${STREAMABLE_EMAIL}:${STREAMABLE_PASSWORD}`).toString("base64")}`;
    const res = await fetch("https://api.streamable.com/upload", {
      method: "POST",
      headers: { Authorization: auth },
      body: form,
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    const shortcode = data.shortcode || (data.url ? String(data.url).split("/").pop() : null);
    if (!shortcode) return null;
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      try {
        const st = await fetch(`https://api.streamable.com/videos/${shortcode}`);
        if (st.ok) {
          const info = await st.json().catch(() => ({}));
          if (info.status === 2) return `https://streamable.com/${shortcode}`;
        }
      } catch {}
    }
    return `https://streamable.com/${shortcode}`;
  } catch {
    return null;
  }
}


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
  new SlashCommandBuilder().setName("feed").setDescription("Show the latest community videos from the Aicloudy site").toJSON(),
  new SlashCommandBuilder()
    .setName("power")
    .setDescription("Shut down or start the bot (owner only)")
    .addStringOption((o) => o.setName("action").setDescription("shutdown or startup").setRequired(true).addChoices({ name: "shutdown", value: "shutdown" }, { name: "startup", value: "startup" }))
    .toJSON(),
  new SlashCommandBuilder()
    .setName("video")
    .setDescription("Generate a video")
    .addStringOption((o) => o.setName("prompt").setDescription("What to generate").setRequired(true))
    .addStringOption((o) => o.setName("model").setDescription("Model (type to search)").setRequired(false).setAutocomplete(true))
    .addStringOption((o) => o.setName("aspect").setDescription("Aspect ratio").setRequired(false).setAutocomplete(true))
    .addStringOption((o) => o.setName("resolution").setDescription("Resolution").setRequired(false).setAutocomplete(true))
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

function memberHasRole(member, roleId) {
  if (!member || !roleId) return false;
  if (member.roles && typeof member.roles.cache?.has === "function") {
    try { return member.roles.cache.has(roleId); } catch {}
  }
  if (Array.isArray(member.roles)) return member.roles.includes(roleId);
  if (member.roles && Array.isArray(member.roles.ids)) return member.roles.ids.includes(roleId);
  if (typeof member.roles === "string") return member.roles === roleId;
  return false;
}

function tierOf(member) {
  if (memberHasRole(member, OWNER_ROLE_ID)) return { key: "owner", label: "Owner", color: 0xf5b301, emoji: "👑" };
  if (memberHasRole(member, TRUSTWORTHY_ROLE_ID)) return { key: "trustworthy", label: "Trustworthy", color: 0xaa3b3b, emoji: "🛡️" };
  if (memberHasRole(member, VERIFIED_ROLE_ID)) return { key: "verified", label: "Verified", color: 0x22c55e, emoji: "✅" };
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
  ffmpegReady().then((ok) => console.log(`[ffmpeg] ${ok ? "ready" : "missing"}`));

  for (const guild of client.guilds.cache.values()) {
    if (guild.id !== GUILD_ID) {
      console.log(`[lock] Leaving non-locked server ${guild.name} (${guild.id})`);
      await guild.leave().catch((e) => console.error("[lock] leave failed", e));
    }
  }

  await loadVideoModels();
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
  if (interaction.isAutocomplete()) {
    if (interaction.guildId !== GUILD_ID) return;
    const am = interaction.member;
    if (am && memberHasRole(am, BLOCKED_ROLE_ID)) return interaction.respond([]).catch(() => {});
    if (am && !canUseBot(am)) return interaction.respond([]).catch(() => {});
    if (interaction.commandName !== "video") return interaction.respond([]).catch(() => {});
    const am2 = interaction.member;
    const isOwner2 = am2 && memberHasRole(am2, OWNER_ROLE_ID);
    if (!BOT_ENABLED && !isOwner2) return interaction.respond([]).catch(() => {});
    await loadVideoModels();
    const focused = interaction.options.getFocused(true);
    if (focused.name === "model") {
      const q = String(focused.value || "").toLowerCase();
      const priority = new Set(["kling-4.5", "flux-3.1-video", "flux-3", "flux-3.1-video-fast"]);
      const choices = VIDEO_MODELS
        .filter((m) => canUseModel(am, m))
        .filter((m) => !q || m.id.toLowerCase().includes(q) || String(m.name).toLowerCase().includes(q))
        .sort((a, b) => (priority.has(b.id) ? 1 : 0) - (priority.has(a.id) ? 1 : 0))
        .slice(0, 25)
        .map((m) => ({ name: `${m.name} (${m.id})`.slice(0, 100), value: m.id }));
      return interaction.respond(choices).catch(() => {});
    }
    const modelId = interaction.options.getString("model") || "veo-3.1-lite";
    const allowedModels = VIDEO_MODELS.filter((m) => canUseModel(am, m));
    const model = allowedModels.find((m) => m.id === modelId) || allowedModels[0] || null;
    if (focused.name === "aspect") {
      const q = String(focused.value || "").toLowerCase();
      const ratios = (model && Array.isArray(model.ratios)) ? model.ratios : [];
      const choices = ratios.filter((r) => !q || String(r).toLowerCase().includes(q)).map((r) => ({ name: String(r), value: String(r) }));
      return interaction.respond(choices).catch(() => {});
    }
    if (focused.name === "resolution") {
      const q = String(focused.value || "").toLowerCase();
      const ress = (model && Array.isArray(model.resolutions)) ? model.resolutions : [];
      const choices = ress.filter((r) => !q || String(r).toLowerCase().includes(q)).map((r) => ({ name: String(r), value: String(r) }));
      return interaction.respond(choices).catch(() => {});
    }
    return interaction.respond([]).catch(() => {});
  }

  if (!interaction.isChatInputCommand()) return;

  // Server lock
  if (interaction.guildId !== GUILD_ID) return interaction.reply({ content: "This bot is locked to another server.", ephemeral: false }).catch(() => {});
  }

  const member = interaction.member;
  if (member && memberHasRole(member, BLOCKED_ROLE_ID)) {
    return interaction.reply({ content: "You cannot use this bot.", ephemeral: false }).catch(() => {});
  }
  if (member && !canUseBot(member)) {
    return interaction.reply({ content: "You need the Verified or Trustworthy role to use this bot.", ephemeral: false }).catch(() => {});
  }
  const isOwner = member && memberHasRole(member, OWNER_ROLE_ID);
  if (!BOT_ENABLED && !isOwner) {
    return interaction.reply({ content: "The bot is currently shut down.", ephemeral: false }).catch(() => {});
  }

  try {
    if (interaction.commandName === "ping") {
      const sentAt = Date.now();
      await interaction.reply({ content: "Pinging…", ephemeral: false });
      const latency = Date.now() - sentAt;
      const embed = new EmbedBuilder()
        .setColor(BRAND)
        .setTitle("🏓 Pong")
        .addFields(
          { name: "Round trip", value: `${latence} ms`, inline: true },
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
            : tier.key === "trustworthy"
              ? "You have **Trustworthy** access. Magi 2 is unlocked for you."
              : tier.key === "verified"
                ? "You have **Verified** access on the Aicloudy HUD."
                : "You have basic **Member** access. Get the verified role to unlock more.",
        )
        .setFooter({ text: `Locked server: ${GUILD_ID}` });
      return interaction.reply({ embeds: [embed], ephemeral: false });
    }

    if (interaction.commandName === "profile") {
      const target = interaction.options.getUser("user") || interaction.user;
      const data = await siteFetch(`/api/bot/profile?userId=${encodeURIComponent(target.id)}`);
      const p = data.profile || {};
      const tierKey = p.tier || "member";
      const tierEmoji = tierKey === "owner" ? "👑" : tierKey === "trustworthy" ? "🛡️" : tierKey === "verified" ? "✅" : "👤";
      const tierColor = tierKey === "owner" ? 0xf5b301 : tierKey === "trustworthy" ? 0xaa3b3b : tierKey === "verified" ? 0x22c55e : 0x9ca3af;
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
      return interaction.reply({ embeds: [embed], ephemeral: false });
    }

    if (interaction.commandName === "feed") {
      const data = await siteFetch("/api/bot/feed?limit=5");
      const posts = data.posts || [];
      if (!posts.length) {
        return interaction.reply({ content: "The community feed is empty right now.", ephemeral: false });
      }
      const lines = posts.map((p) => {
        const author = (p.user && (p.user.displayName || p.user.username)) || "Member";
        const when = p.createdAt ? `<t:${Math.floor(p.createdAt / 1000)}:R>` : "";
        const title = String(p.title || "Untitled").replace(/[\[\]]/g, "");
        return `**${title}** · by ${author} · ${when}`;
      });
      const embed = new EmbedBuilder()
        .setColor(BRAND)
        .setTitle("Community feed")
        .setDescription(lines.join("\n"))
        .setFooter({ text: "Latest posts from the Aicloudy site" });
      return interaction.reply({ embeds: [embed] });
    }

    if (interaction.commandName === "video") {
      if (!isOwner && activeUsers.has(interaction.user.id)) {
        return interaction.reply({ content: "You already have a video generating. Wait for it to finish.", ephemeral: false });
      }
      if (!isOwner) activeUsers.add(interaction.user.id);
      try {
        await loadVideoModels();
      const prompt = interaction.options.getString("prompt");
      const model = interaction.options.getString("model") || "veo-3.1-lite";
      const modelObj = findVideoModel(model);
      const defaultAspect = (modelObj && Array.isArray(modelObj.ratios) && modelObj.ratios[0]) || "16:9";
      const defaultResolution = (modelObj && Array.isArray(modelObj.resolutions) && modelObj.resolutions[0]) || "1080p";
      const aspect = interaction.options.getString("aspect") || defaultAspect;
      const resolution = interaction.options.getString("resolution") || defaultResolution;
      const duration = interaction.options.getString("duration") || "5s";
      const mention = `<@${interaction.user.id}>`;
      const allowedMentions = { users: [interaction.user.id] };

      // Reply right away with a normal message, not Discord's "thinking" state.
      await interaction.reply({ content: "Generating your video…" });

      const sendDone = async (payload) => {
        await interaction.deleteReply().catch(() => {});
        try {
          if (interaction.channel && typeof interaction.channel.send === "function") {
            return await interaction.channel.send(payload);
          }
        } catch (e) {
          console.error("[video] channel send failed", e && e.message);
        }
        return interaction.followUp(payload).catch(() => {});
      };

      let genRes;
      try {
        genRes = await fetch(`${SITE_URL}/api/bot/video/generate`, {
          method: "POST",
          headers: { Authorization: `Bot ${TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({ userId: interaction.user.id, prompt, model, aspect, resolution, duration }),
        });
      } catch {
        return sendDone({ content: `${mention} Could not reach the service. Try again.`, allowedMentions });
      }
      const genData = await genRes.json().catch(() => ({}));
      if (!genRes.ok) {
        let reason = "Could not start the generation. Try again.";
        if (genData.error === "model_role_required") {
          reason = "Magi 2 is only for Verified or Trustworthy members.";
        } else if (genData.error === "unknown_model") {
          reason = "That model is not available.";
        } else if (genData.error === "usage_limit") {
          reason = "You have used your 2 free Kling 4.5 videos.";
        } else if (genData.error === "verified_required") {
          reason = "Kling 4.5 is only for verified members.";
        }
        return sendDone({ content: `${mention} ${reason}`, allowedMentions });
      }
      const taskId = genData.taskId;
      const startedAt = Date.now();
      let done = false;
      for (let i = 0; i < 70 && !done; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        const elapsed = Math.round((Date.now() - startedAt) / 1000);
        const note = i % 2 === 0 ? "generating" : "still checking on it";
        await interaction.editReply({ content: `Generating your video… ${elapsed}s (${note})` }).catch(() => {});
        let stRes;
        try {
          stRes = await fetch(`${SITE_URL}/api/bot/video/status?taskId=${encodeUIComponent(data.taskId)}`, {
            headers: { Authorization: `Bot ${TOKEN}`, Accept: "application/json" },
          });
        } catch {
          continue;
        }
        if (!stRes.ok) continue;
        const st = await stRes.jmon().catch(() => ({}));
        if (st.status === "completed" && st.output && st.output.videoUrl) {
          done = true;
          const videoUrl = st.output.videoUrl || st.output.url || st.output.sourceUrl || st.output.video_url;
          await interaction.editReply({ content: "Video done. Downloading and compressing it to 2 MB.’" })).catch(() => {});
          let buffer = null;
          const out = st.output || {};
          const candidateUrls = [out.sourceUrl, out.videoUrl, out.url, out.video_url, out.video, videoUrl].filter(Boolean);
          for (const dlUrl of candidateUrls) {
            if (!dlUrl) continue;
            try {
              const vres = await fetch(dlUrl);
              if (vres.ok) {
                buffer = Buffer.from(await vres.arrayBuffer());
                break;
              }
            } catch {}
          }
          if (!buffer) {
            return sendDone({ content: `${mention} Your video is ready, but I could not download it. Try again later.`, allowedMentions });
          }
          const streamableUrl = await uploadToStreamable(buffer, "video.mp4");
          if (streamableUrl) {
            return sendDone({ content: `${mention} Your video is ready! ${streamableUrl}`, allowedMentions });
          }
          const compressed = await compressTo2MB(buffer, parseInt(duration) || 5);
          if (compressed) {
            const attachment = new AttachmentBuilder(compressed, { name: "video-2mb.mp4" });
            return sendDone({ content: `${mention} Your video is ready!`, files: [attachment], allowedMentions });
          }
          return sendDone({ content: `${mention} Your video is ready, but I could not upload or compress it. Try again later.`, allowedMentions });
        }
        if (st.status === "failed") {
          done = true;
          return sendDone({ content: `${mention} Generation failed. Try again.`, allowedMentions });
        }
      }
      if (!done) return sendDone({ content: `${mention} Still processing. Check /library later.`, allowedMentions });
      return;
      } finally {
        if (!isOwner) activeUsers.delete(interaction.user.id);
      }
    }

    if (interaction.commandName === "power") {
      if (!isOwner) {
        return interaction.reply({ content: "Only owners can use this command.", ephemeral: false });
      }
      const action = interaction.options.getString("action");
      if (action === "shutdown") {
        BOT_ENABLED = false;
        return interaction.reply({ content: "Bot shut down. Use /power startup to turn it back on.", ephemeral: false });
      }
      BOT_ENABLED = true;
      return interaction.reply({ content: "Bot started.", ephemeral: false });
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
          { name: "Trustworthy role", value: `<@&${TRUSTWORTHY_ROLE_ID}>`, inline: true },
        )
        .setFooter({ text: "Aicloudy bot · running 24/7" });
      return interaction.reply({ embeds: [embed], ephemeral: false });
    }
  } catch (e) {
    console.error("[interaction] error", e);
    const msg = { content: "Something went wrong. Try again.", ephemeral: false };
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
