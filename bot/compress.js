// Compress a video to at most 2 MB with H.264 video at 480p and AAC audio.
// Uses ffmpeg-static so the binary is installed with the bot on Render.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import ffmpegPath from "ffmpeg-static";

const execFileAsync = promisify(execFile);

export const FFMPEG = process.env.FFMPEG_PATH || ffmpegPath || "ffmpeg";
export const TARGET_BYTES = 2 * 1024 * 1024;
const AUDIO_KBPS = 96;
const MAX_HEIGHT = 480;

function parseDuration(text) {
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(String(text || ""));
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

async function runFfmpeg(args) {
  try {
    return await execFileAsync(FFMPEG, args, { maxBuffer: 16 * 1024 * 1024 });
  } catch (e) {
    const tail = String((e && e.stderr) || (e && e.message) || e).slice(-1200);
    throw new Error(`ffmpeg failed: ${tail}`);
  }
}

export async function ffmpegReady() {
  try {
    await runFfmpeg(["-hide_banner", "-version"]);
    return true;
  } catch {
    return false;
  }
}

export async function compressTo2MB(buffer, fallbackSeconds = 5) {
  if (!buffer || !buffer.length) return null;
  if (buffer.length <= TARGET_BYTES) return buffer;

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "aicloudy-video-"));
  const inFile = path.join(tmpDir, "input.mp4");
  const outFile = path.join(tmpDir, "output.mp4");
  const passLog = path.join(tmpDir, "pass");

  try {
    await fs.writeFile(inFile, buffer);

    let duration = Number(fallbackSeconds) || 5;
    let infoText = "";
    try {
      const info = await execFileAsync(FFMPEG, ["-hide_banner", "-i", inFile], { maxBuffer: 16 * 1024 * 1024 });
      infoText = String(info.stderr || "");
    } catch (e) {
      infoText = String((e && e.stderr) || "");
    }
    const parsed = parseDuration(infoText);
    if (parsed > 0.2) duration = parsed;
    duration = Math.max(0.5, duration);

    const scale = `scale=-2:'min(${MAX_HEIGHT},ih)'`;
    // Leave room for the MP4 container and the AAC audio track.
    const usableBits = TARGET_BYTES * 8 * 0.94;
    const totalKbps = usableBits / duration / 1000;
    let videoKbps = Math.max(80, Math.floor(totalKbps - AUDIO_KBPS));

    for (let attempt = 0; attempt < 4; attempt++) {
      const pass1 = [
        "-y", "-hide_banner", "-loglevel", "error",
        "-i", inFile,
        "-map", "0:v:0",
        "-vf", scale,
        "-c:v", "libx264", "-preset", "veryfast", "-b:v", `${videoKbps}k`,
        "-pass", "1", "-passlogfile", passLog,
        "-an", "-f", "null", "-",
      ];
      const pass2 = [
        "-y", "-hide_banner", "-loglevel", "error",
        "-i", inFile,
        "-map", "0:v:0", "-map", "0:a:0?",
        "-vf", scale,
        "-c:v", "libx264", "-preset", "veryfast", "-b:v", `${videoKbps}k`,
        "-pass", "2", "-passlogfile", passLog,
        "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", `${AUDIO_KBPS}k`, "-ac", "2", "-ar", "44100",
        "-movflags", "+faststart",
        outFile,
      ];

      await runFfmpeg(pass1);
      await runFfmpeg(pass2);

      const stat = await fs.stat(outFile);
      if (stat.size <= TARGET_BYTES) return await fs.readFile(outFile);

      videoKbps = Math.max(60, Math.floor(videoKbps * 0.8));
    }

    console.warn("[compress] output stayed over 2 MB after retries");
    return null;
  } catch (e) {
    console.error("[compress] failed", e && e.message);
    return null;
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
