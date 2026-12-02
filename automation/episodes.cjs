#!/usr/bin/env node

// Local episode preparation only. This file never connects to publishing services.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { createOfflineGame, render, validateAudioOptions, FPS } = require("./render-preview.cjs");

const RESULT_SECONDS = 5;
const SHORT_LIMIT_SECONDS = 180;
const MAIN_MIN_SECONDS = 300;
const MAIN_MAX_SECONDS = 480;
const CATEGORIES = ["countries", "prefectures", "municipalities", "sports", "colors"];

function simulateRace(options, maxSeconds = SHORT_LIMIT_SECONDS - RESULT_SECONDS) {
  const item = createOfflineGame(options);
  const maxFrames = Math.floor(maxSeconds * FPS);
  let frameCount = 0;
  while (frameCount < maxFrames && item.game.state.running) {
    item.clock.milliseconds = frameCount / FPS * 1000;
    item.game.updateRace(1 / FPS);
    frameCount += 1;
  }
  const winner = item.game.state.winningRacer?.label;
  if (!winner) return null;
  return {
    seed: options.seed,
    category: options.category,
    rotateEntrants: Boolean(options.rotateEntrants),
    raceFrames: frameCount,
    durationFrames: frameCount + RESULT_SECONDS * FPS,
    winner,
    settings: options.settings ?? {},
    entrants: Array.from(item.game.state.racers, (racer) => racer.label)
  };
}

function selectRaces(candidates, minFrames = MAIN_MIN_SECONDS * FPS, maxFrames = MAIN_MAX_SECONDS * FPS) {
  const selected = [];
  let totalFrames = 0;
  for (const race of candidates) {
    if (!race || !race.winner || race.durationFrames > SHORT_LIMIT_SECONDS * FPS) continue;
    if (totalFrames + race.durationFrames > maxFrames) continue;
    selected.push(race);
    totalFrames += race.durationFrames;
    if (totalFrames >= minFrames) return selected;
  }
  throw new Error("Not enough completed races to create a 5-8 minute episode.");
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function todayInJapan() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function createPlan(date, report = () => {}, { category = "countries", racers = 4, sound = "softChime", music = "harmony" } = {}) {
  if (!validDate(date)) throw new Error("Date must be a valid YYYY-MM-DD.");
  if (!CATEGORIES.includes(category)) throw new Error(`Unknown category: ${category}`);
  if (!Number.isInteger(racers) || racers < 2 || racers > 6) throw new Error("Racers must be an integer from 2 to 6.");
  validateAudioOptions(sound, music);
  const baseSeed = Number(date.replaceAll("-", "")) * 100;
  const candidates = [];
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const options = { seed: baseSeed + attempt, category, rotateEntrants: true,
      settings: { racerCount: racers, soundType: sound, musicMode: music } };
    const race = simulateRace(options);
    report({ seed: options.seed, winner: race?.winner ?? null });
    if (!race) continue;
    candidates.push(race);
    try {
      const races = selectRaces(candidates);
      return { date, category, racers, sound, music, desiredPublishAt: `${date}T18:00:00+09:00`, races,
        mainDurationSeconds: races.reduce((sum, item) => sum + item.durationFrames, 0) / FPS,
        shortDurationSeconds: races[0].durationFrames / FPS,
        publishing: "not configured" };
    } catch (error) {
      if (!error.message.startsWith("Not enough completed races")) throw error;
    }
  }
  throw new Error("Could not find enough suitable finished races after 30 attempts; no files were published.");
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-nostdin", ...args], { stdio: ["ignore", "ignore", "pipe"] });
    let errors = "";
    child.stderr.on("data", (chunk) => { errors = (errors + chunk).slice(-8000); });
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error(`ffmpeg failed (${code}): ${errors}`)));
  });
}

async function assembleMain(clips, output) {
  if (clips.length === 0) throw new Error("At least one completed race is required.");
  const inputs = clips.flatMap((clip) => ["-i", clip]);
  const concat = clips.map((_, index) => `[${index}:v:0][${index}:a:0]`).join("");
  const filter = `${concat}concat=n=${clips.length}:v=1:a=1[vcat][audio];` +
    "[vcat]split[foreground][background];" +
    "[background]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,boxblur=20:10,eq=brightness=-0.25[back];" +
    "[foreground]scale=-2:720[front];[back][front]overlay=(W-w)/2:(H-h)/2,setsar=1[video]";
  await runFfmpeg([...inputs, "-filter_complex", filter, "-map", "[video]", "-map", "[audio]",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-n", output]);
}

async function inspectMedia(file) {
  const { stdout } = await promisify(execFile)("ffprobe", ["-v", "error", "-show_entries",
    "format=duration:stream=codec_name,codec_type,width,height", "-of", "json", file], { timeout: 30000 });
  return JSON.parse(stdout);
}

function validateMedia(media, { width, height, minSeconds, maxSeconds }) {
  const video = media.streams?.find((stream) => stream.codec_type === "video");
  const audio = media.streams?.find((stream) => stream.codec_type === "audio");
  const duration = Number(media.format?.duration);
  if (!video || video.codec_name !== "h264" || video.width !== width || video.height !== height) {
    throw new Error(`Invalid video codec or dimensions; expected H.264 ${width}x${height}.`);
  }
  if (!audio || audio.codec_name !== "aac") throw new Error("An AAC audio track is required.");
  if (!Number.isFinite(duration) || duration < minSeconds || duration > maxSeconds) {
    throw new Error(`Video duration ${duration}s is outside the allowed ${minSeconds}-${maxSeconds}s range.`);
  }
  return duration;
}

function buildMetadata(plan) {
  const label = {
    countries: "World Flag Race", prefectures: "Japan Prefecture Race",
    municipalities: "Japan City Race", sports: "Sports Race", colors: "Color Race"
  }[plan.category ?? plan.races?.[0]?.category ?? "countries"];
  const title = `${label} | PuyoRaceLab | ${plan.date}`;
  const category = plan.category ?? plan.races?.[0]?.category ?? "countries";
  const credit = category === "countries"
    ? "Flag graphics: Circle Flags by HatScripts (MIT), https://github.com/HatScripts/circle-flags.\n"
    : category === "prefectures"
      ? "Prefecture shapes: modified MLIT Administrative Areas (2025), via Kyodo News, CC BY 4.0.\n" +
        "https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2025.html\n" +
        "https://github.com/kyodo-official/japan-choropleth\nhttps://creativecommons.org/licenses/by/4.0/\n"
      : "";
  const description = "Original simulated races created with Shikaku Race Studio.\n" + credit +
    "#PuyoRaceLab #Race";
  return {
    youtubeMain: { file: "youtube-main.mp4", title, description },
    youtubeShort: { file: "youtube-short.mp4", title: `One Race, One Winner | ${title}`, description },
    instagram: { file: "youtube-short.mp4", description },
    tiktok: { file: "youtube-short.mp4", description },
    threads: { file: "youtube-short.mp4", description }
  };
}

function writeMetadataFiles(outputDir, metadata) {
  const write = (name, contents) => fs.writeFileSync(path.join(outputDir, name), contents, { flag: "wx" });
  write("youtube-main.txt", `TITLE\n${metadata.youtubeMain.title}\n\nDESCRIPTION\n${metadata.youtubeMain.description}\n`);
  write("youtube-short.txt", `TITLE\n${metadata.youtubeShort.title}\n\nDESCRIPTION\n${metadata.youtubeShort.description}\n`);
  write("social-caption.txt", `${metadata.instagram.description}\n`);
}

async function createEpisode(plan, outputDir) {
  if (fs.existsSync(outputDir)) throw new Error(`Output directory already exists: ${outputDir}`);
  const totalFrames = plan.races.reduce((sum, race) => sum + race.durationFrames, 0);
  if (totalFrames < MAIN_MIN_SECONDS * FPS || totalFrames > MAIN_MAX_SECONDS * FPS) throw new Error("Episode duration must be 5-8 minutes.");
  if (plan.races.some((race) => !race.winner || race.durationFrames > SHORT_LIMIT_SECONDS * FPS)) throw new Error("Every race must finish within the Shorts limit.");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "puyo-episode-"));
  try {
    const clips = [];
    for (const race of plan.races) {
      console.error(`Rendering race ${race.seed} (${(race.durationFrames / FPS).toFixed(1)}s)...`);
      const output = path.join(temp, `race-${race.seed}.mp4`);
      const result = await render({ ...race, frames: race.durationFrames, output, production: true,
        reportProgress: (frame, total) => console.error(`  ${Math.round(frame / total * 100)}%`) });
      if (result.winner !== race.winner) throw new Error(`Race ${race.seed} did not reproduce its planned result.`);
      if (!result.soundEvents) throw new Error(`Race ${race.seed} contains no collision sounds.`);
      validateMedia(await inspectMedia(output), { width: 720, height: 1280, minSeconds: 1, maxSeconds: SHORT_LIMIT_SECONDS });
      clips.push(output);
      console.error(`Rendered race ${race.seed}: ${race.winner}`);
    }
    const main = path.join(temp, "youtube-main.mp4");
    console.error("Combining races into the landscape episode...");
    await assembleMain(clips, main);
    validateMedia(await inspectMedia(main), { width: 1280, height: 720, minSeconds: MAIN_MIN_SECONDS, maxSeconds: MAIN_MAX_SECONDS });
    fs.mkdirSync(outputDir);
    fs.copyFileSync(main, path.join(outputDir, "youtube-main.mp4"), fs.constants.COPYFILE_EXCL);
    fs.copyFileSync(clips[0], path.join(outputDir, "youtube-short.mp4"), fs.constants.COPYFILE_EXCL);
    const metadata = buildMetadata(plan);
    writeMetadataFiles(outputDir, metadata);
    fs.writeFileSync(path.join(outputDir, "manifest.json"), JSON.stringify({ ...plan, metadata }, null, 2), { flag: "wx" });
    return { outputDir, main: "youtube-main.mp4", short: "youtube-short.mp4", publishing: "not configured" };
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

function parseEpisodeArgs(args) {
  const parsed = { date: todayInJapan(), category: "countries", racers: 4, sound: "softChime", music: "harmony", planOnly: false, outputDir: null };
  const seen = new Set();
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--help") return { help: true };
    if (seen.has(arg)) throw new Error(`Option was supplied more than once: ${arg}`);
    seen.add(arg);
    if (arg === "--plan-only") {
      parsed.planOnly = true;
      continue;
    }
    if (!["--date", "--output-dir", "--category", "--racers", "--sound", "--music"].includes(arg)) throw new Error(`Unknown option: ${arg}`);
    const value = args[++index];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for ${arg}`);
    if (arg === "--date") parsed.date = value;
    if (arg === "--category") parsed.category = value;
    if (arg === "--racers") parsed.racers = Number(value);
    if (arg === "--sound") parsed.sound = value;
    if (arg === "--music") parsed.music = value;
    if (arg === "--output-dir") parsed.outputDir = path.resolve(value);
  }
  if (!validDate(parsed.date)) throw new Error("Date must be a valid YYYY-MM-DD.");
  if (!CATEGORIES.includes(parsed.category)) throw new Error(`Unknown category: ${parsed.category}`);
  if (!Number.isInteger(parsed.racers) || parsed.racers < 2 || parsed.racers > 6) throw new Error("Racers must be an integer from 2 to 6.");
  validateAudioOptions(parsed.sound, parsed.music);
  if (parsed.planOnly === Boolean(parsed.outputDir)) throw new Error("Specify exactly one of --plan-only or --output-dir.");
  return parsed;
}

async function main() {
  const { date, category, racers, sound, music, planOnly, outputDir, help } = parseEpisodeArgs(process.argv.slice(2));
  if (help) {
    console.log("Usage: node episodes.cjs [--date YYYY-MM-DD] [--category countries] [--racers 4] [--sound softChime] [--music harmony] --plan-only | --output-dir /new/directory");
    return;
  }
  if (outputDir && fs.existsSync(outputDir)) throw new Error(`Output directory already exists: ${outputDir}`);
  if (outputDir) fs.mkdirSync(path.dirname(outputDir), { recursive: true });
  const plan = createPlan(date, ({ seed, winner }) => console.error(`Simulated seed ${seed}: ${winner ?? "no winner within limit"}`), { category, racers, sound, music });
  console.log(JSON.stringify(planOnly ? plan : await createEpisode(plan, outputDir), null, 2));
}

if (require.main === module) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
module.exports = { simulateRace, selectRaces, createPlan, assembleMain, createEpisode, buildMetadata, writeMetadataFiles, inspectMedia, validateMedia, validDate, todayInJapan, parseEpisodeArgs };
