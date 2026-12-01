#!/usr/bin/env node

// This renders a fixed-length preview, not a finished or scheduled upload.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { fileURLToPath, pathToFileURL } = require("node:url");
const { createCanvas, Path2D, Image } = require("@napi-rs/canvas");

const ROOT = path.resolve(__dirname, "..");
const FPS = 30;
const SAMPLE_RATE = 44100;
const WIDTH = 720;
const HEIGHT = 1280;

function readOptions(argv) {
  const options = { seconds: 10, seed: 42, category: "countries" };
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (key === "--help") return { help: true };
    if (!["--output", "--seconds", "--seed", "--category"].includes(key) || !argv[index + 1]) {
      throw new Error(`Unknown option or missing value: ${key}`);
    }
    options[key.slice(2)] = argv[++index];
  }
  options.seconds = Number(options.seconds);
  options.seed = Number(options.seed);
  if (!options.output || !/\.mp4$/i.test(options.output)) throw new Error("Specify --output with an .mp4 path.");
  if (!Number.isInteger(options.seconds) || options.seconds < 1 || options.seconds > 180) throw new Error("--seconds must be an integer from 1 to 180.");
  if (!Number.isSafeInteger(options.seed) || options.seed < 1) throw new Error("--seed must be a positive integer.");
  if (!["colors", "countries", "prefectures", "municipalities", "sports"].includes(options.category)) throw new Error("Unknown racer category.");
  options.output = path.resolve(options.output);
  if (fs.existsSync(options.output)) throw new Error(`Output already exists: ${options.output}`);
  return options;
}

function createOfflineGame(options) {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const elements = new Map();
  const values = {
    racerCount: 4, simSpeed: 1, pathLength: 36, widthVariance: 35,
    branchRate: 35, breakWallCount: 4, movingWallDirection: "up",
    movingWallSpeed: 180, seedInput: options.seed, wallStyle: "brick",
    courseEditMode: "off", courseTheme: "original", soundType: "synth",
    musicMode: "pentatonic", recordStatus: options.production ? "Race" : "Preview", recordFormat: "MP4",
    ...(options.settings ?? {})
  };
  const document = {
    getElementById(id) {
      if (id === "arena") return canvas;
      if (!elements.has(id)) elements.set(id, {
        value: values[id] ?? "",
        textContent: values[id] ?? "",
        checked: id === "hudToggle" || id === "racerLabels",
        style: {}
      });
      return elements.get(id);
    }
  };
  class LocalImage extends Image {
    set src(value) {
      super.src = typeof value === "string" && value.startsWith("file:")
        ? fs.readFileSync(fileURLToPath(value))
        : value;
    }
    get src() { return super.src; }
  }
  let randomState = options.seed >>> 0;
  const deterministicMath = Object.create(Math);
  deterministicMath.random = () => {
    randomState = (randomState + 0x6d2b79f5) >>> 0;
    let value = Math.imul(randomState ^ (randomState >>> 15), 1 | randomState);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const optionsSource = fs.readFileSync(path.join(ROOT, "race-options.js"), "utf8").replace(/^export /gm, "");
  const shapesSource = fs.readFileSync(path.join(ROOT, "prefecture-shapes.js"), "utf8").replace(/^export /gm, "");
  let gameSource = fs.readFileSync(path.join(ROOT, "game.js"), "utf8")
    .replace(/^import .*;\n/gm, "")
    .replaceAll("import.meta.url", JSON.stringify(pathToFileURL(path.join(ROOT, "game.js")).href));
  const startup = gameSource.lastIndexOf('\nsetEntrantGroup("colors");');
  if (startup === -1) throw new Error("Could not locate game startup; the preview renderer needs updating.");
  gameSource = gameSource.slice(0, startup);
  const source = `${optionsSource}\n${shapesSource}\n${gameSource}\n
    renderPodium = () => {};
    persistRaceResult = () => {};
    playCollisionTone = (racer, impactSpeed) => {
      if (state.elapsed < racer.nextSoundAt) return;
      racer.nextSoundAt = state.elapsed + 0.08;
      const preset = getSoundPreset();
      const melody = getMusicPattern();
      const noteIndex = racer.noteStep;
      let frequency = racer.frequency;
      if (preset.useRacerScale) {
        const scale = racer.scalePattern?.length ? racer.scalePattern : [0];
        frequency = intervalToFrequency(racer.rootFrequency ?? racer.frequency,
          scale[noteIndex % scale.length] + (melody?.length ? melody[noteIndex % melody.length] : 0));
        racer.noteStep += 1;
      } else if (melody?.length) {
        frequency = intervalToFrequency(racer.frequency, melody[noteIndex % melody.length]);
        racer.noteStep += 1;
      }
      recordTone({ at: state.elapsed, frequency, wave: preset.primaryWave ?? racer.wave,
        overtoneWave: preset.overtoneWave ?? 'sine', overtoneRatio: preset.overtoneRatio,
        attack: preset.attack, decay: preset.decay, level: clamp((impactSpeed / 320) * preset.level, 0.05, 0.2) });
    };
    globalThis.game = {
      state, updateRace, draw,
      cacheStaticTrack() {
        drawBackground();
        drawBrickWalls(state.course.wallRects);
        drawCells(state.course.pathRects, COLORS.path);
        staticContext.drawImage(canvas, 0, 0);
        drawBackground = () => {
          context.save();
          context.setTransform(1, 0, 0, 1, 0, 0);
          context.globalAlpha = 1;
          context.drawImage(staticCanvas, 0, 0);
          context.restore();
        };
        drawBrickWalls = () => {};
        drawCells = () => {};
      },
      initialize(seed, category, rotateEntrants, production) {
        state.entrantGroup = category;
        const entries = ENTRANT_GROUPS[category].entries;
        const offset = rotateEntrants ? seed % entries.length : 0;
        state.entrants = entries.slice(offset).concat(entries.slice(0, offset))
          .map((entry) => ({ id: entry.id, customName: '' }));
        applyCourseTheme();
        state.course = buildCourse(seed);
        if (production) state.course.title = "PUYO RACE LAB";
        state.racers = createRacers(Number(racerCountInput.value));
        state.running = true;
      }
    };
  `;
  const tones = [];
  const clock = { milliseconds: 0 };
  const staticCanvas = createCanvas(WIDTH, HEIGHT);
  const staticContext = staticCanvas.getContext("2d");
  const sandbox = {
    document, window: { location: { origin: "http://localhost" } }, Path2D, Image: LocalImage,
    URL, Math: deterministicMath, performance: { now: () => clock.milliseconds },
    recordTone: (tone) => tones.push(tone), staticCanvas, staticContext, console
  };
  vm.runInNewContext(source, sandbox, { filename: "offline-game.js" });
  sandbox.game.initialize(options.seed, options.category, Boolean(options.rotateEntrants), Boolean(options.production));
  return { canvas, game: sandbox.game, tones, clock };
}

function startFfmpeg(args) {
  const child = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", ...args], { stdio: ["pipe", "ignore", "pipe"] });
  let errors = "";
  child.stderr.on("data", (chunk) => { errors = (errors + chunk).slice(-8000); });
  const completion = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error(`ffmpeg failed (${code}): ${errors}`)));
  });
  completion.catch(() => {});
  return { child, completion };
}

function wave(name, phase) {
  if (name === "square") return Math.sin(phase) >= 0 ? 1 : -1;
  if (name === "triangle") return Math.asin(Math.sin(phase)) * 2 / Math.PI;
  if (name === "sawtooth") return 2 * ((phase / (Math.PI * 2)) % 1) - 1;
  return Math.sin(phase);
}

function makeWav(tones, seconds) {
  const samples = new Float32Array(Math.ceil(seconds * SAMPLE_RATE));
  for (const tone of tones) {
    const start = Math.max(0, Math.round(tone.at * SAMPLE_RATE));
    const end = Math.min(samples.length, start + Math.ceil(tone.decay * SAMPLE_RATE));
    for (let index = start; index < end; index += 1) {
      const t = (index - start) / SAMPLE_RATE;
      const envelope = t < tone.attack
        ? 0.0001 * (tone.level / 0.0001) ** (t / tone.attack)
        : tone.level * (0.0001 / tone.level) ** ((t - tone.attack) / (tone.decay - tone.attack));
      const phase = Math.PI * 2 * tone.frequency * t;
      samples[index] += (wave(tone.wave, phase) + wave(tone.overtoneWave, phase * tone.overtoneRatio)) * envelope * 0.5;
    }
  }
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write("RIFF", 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24); wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36);
  wav.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((sample, index) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32767), 44 + index * 2));
  return wav;
}

async function render(options) {
  const { canvas, game, tones, clock } = createOfflineGame(options);
  game.cacheStaticTrack();
  const frameCount = options.frames ?? Math.round(options.seconds * FPS);
  const seconds = frameCount / FPS;
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "puyo-preview-"));
  const video = path.join(temp, "video.mp4");
  const audio = path.join(temp, "audio.wav");
  const encoder = startFfmpeg([
    "-nostdin", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${WIDTH}x${HEIGHT}`,
    "-r", String(FPS), "-i", "pipe:0", "-an", "-c:v", "libx264", "-preset", "veryfast",
    "-crf", "22", "-pix_fmt", "yuv420p", "-y", video
  ]);
  const finishedEarly = encoder.completion.then(() => false);
  try {
    for (let frame = 0; frame < frameCount; frame += 1) {
      clock.milliseconds = frame / FPS * 1000;
      if (game.state.running) game.updateRace(1 / FPS);
      game.draw(clock.milliseconds);
      if (!encoder.child.stdin.write(canvas.data())) {
        const writable = await Promise.race([
          once(encoder.child.stdin, "drain").then(() => true),
          finishedEarly
        ]);
        if (!writable) throw new Error("ffmpeg closed before all frames were written.");
      }
      if (options.reportProgress && (frame + 1) % (FPS * 30) === 0) {
        options.reportProgress(frame + 1, frameCount);
      }
    }
    encoder.child.stdin.end();
    await encoder.completion;
    fs.writeFileSync(audio, makeWav(tones, seconds));
    const mux = startFfmpeg([
      "-nostdin", "-i", video, "-i", audio, "-c:v", "copy", "-c:a", "aac", "-b:a", "128k",
      "-movflags", "+faststart", "-shortest", "-n", options.output
    ]);
    mux.child.stdin.end();
    await mux.completion;
    return { output: options.output, seconds, seed: options.seed,
      category: options.category, soundEvents: tones.length, winner: game.state.winningRacer?.label ?? null,
      note: "Local rendering only. No scheduling or publishing was performed." };
  } catch (error) {
    encoder.child.kill();
    await encoder.completion.catch(() => {});
    throw error;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

async function main() {
  const options = readOptions(process.argv.slice(2));
  if (options.help) {
    console.log("Usage: node render-preview.cjs --output /path/to/preview.mp4 [--seconds 10] [--seed 42] [--category countries]");
    return;
  }
  console.log(JSON.stringify(await render(options)));
}

if (require.main === module) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
module.exports = { readOptions, makeWav, createOfflineGame, render, FPS };
