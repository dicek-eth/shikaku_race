const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { simulateRace, selectRaces, buildMetadata, writeMetadataFiles, validateMedia, validDate, parseEpisodeArgs } = require("../episodes.cjs");

const fps = 30;

test("episode selection rejects unfinished and overlong races", () => {
  const race = (seed, seconds, winner = "Japan") => ({ seed, winner, durationFrames: seconds * fps });
  const selected = selectRaces([null, race(1, 60, null), race(2, 181), race(3, 120), race(4, 120), race(5, 65)]);
  assert.deepEqual(selected.map((item) => item.seed), [3, 4, 5]);
  assert.equal(selected.reduce((sum, item) => sum + item.durationFrames, 0), 305 * fps);
  assert.throws(() => selectRaces([race(1, 120)]), /Not enough completed races/);
});

test("episode dates and draft metadata are explicit and valid", () => {
  assert.equal(validDate("2026-12-01"), true);
  assert.equal(validDate("2026-02-30"), false);
  assert.equal(validDate("12/01/2026"), false);
  const metadata = buildMetadata({ date: "2026-12-01" });
  assert.equal(metadata.youtubeMain.file, "youtube-main.mp4");
  assert.equal(metadata.youtubeShort.file, "youtube-short.mp4");
  assert.equal(metadata.instagram.file, "youtube-short.mp4");
  assert.equal(metadata.tiktok.file, "youtube-short.mp4");
  assert.equal(metadata.threads.file, "youtube-short.mp4");
  assert.match(metadata.youtubeShort.description, /circle-flags/);
  const prefectures = buildMetadata({ date: "2026-12-01", category: "prefectures" });
  assert.match(prefectures.youtubeMain.title, /Prefecture/);
  assert.match(prefectures.youtubeMain.description, /creativecommons.org/);
});

test("episode CLI validates categories, racer counts, and output choices", () => {
  const options = parseEpisodeArgs(["--date", "2026-12-02", "--category", "prefectures", "--racers", "6", "--plan-only"]);
  assert.equal(options.category, "prefectures");
  assert.equal(options.racers, 6);
  assert.equal(options.sound, "softChime");
  assert.equal(options.music, "harmony");
  assert.equal(options.planOnly, true);
  const legacy = parseEpisodeArgs(["--sound", "synth", "--music", "pentatonic", "--plan-only"]);
  assert.equal(legacy.sound, "synth");
  assert.equal(legacy.music, "pentatonic");
  assert.throws(() => parseEpisodeArgs(["--plan-only", "--category", "bad"]), /Unknown category/);
  assert.throws(() => parseEpisodeArgs(["--plan-only", "--racers", "7"]), /2 to 6/);
  assert.throws(() => parseEpisodeArgs(["--plan-only", "--sound", "bad"]), /Unknown sound/);
  assert.throws(() => parseEpisodeArgs(["--plan-only", "--music", "bad"]), /Unknown music/);
  assert.throws(() => parseEpisodeArgs(["--plan-only", "--output-dir", "output"]), /exactly one/);
  assert.throws(() => parseEpisodeArgs(["--plan-only", "--typo"]), /Unknown option/);
  assert.throws(() => parseEpisodeArgs(["--plan-only", "--date"]), /Missing value/);
});

test("posting text is saved separately without overwriting existing files", () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "puyo-metadata-"));
  try {
    const metadata = buildMetadata({ date: "2026-12-02", category: "countries" });
    writeMetadataFiles(output, metadata);
    assert.match(fs.readFileSync(path.join(output, "youtube-main.txt"), "utf8"), /World Flag Race/);
    assert.match(fs.readFileSync(path.join(output, "youtube-short.txt"), "utf8"), /One Race, One Winner/);
    assert.match(fs.readFileSync(path.join(output, "social-caption.txt"), "utf8"), /circle-flags/);
    assert.throws(() => writeMetadataFiles(output, metadata), /EEXIST/);
  } finally {
    fs.rmSync(output, { recursive: true, force: true });
  }
});

test("complete race is reproducible and preserves the result screen", () => {
  const settings = { simSpeed: 2.4, pathLength: 18, widthVariance: 100,
    branchRate: 0, breakWallCount: 0, movingWallDirection: "none" };
  const options = { seed: 26, category: "countries", settings };
  const race = simulateRace(options, 30);
  assert.ok(race?.winner);
  assert.equal(race.durationFrames - race.raceFrames, 5 * fps);
  assert.deepEqual(simulateRace(options, 30), race);
  assert.equal(simulateRace(options, 1), null);
});

test("media validation rejects missing audio, wrong format, and excess duration", () => {
  const media = { streams: [
    { codec_type: "video", codec_name: "h264", width: 720, height: 1280 },
    { codec_type: "audio", codec_name: "aac" }
  ], format: { duration: "42" } };
  const limits = { width: 720, height: 1280, minSeconds: 1, maxSeconds: 180 };
  assert.equal(validateMedia(media, limits), 42);
  assert.throws(() => validateMedia({ ...media, streams: media.streams.slice(0, 1) }, limits), /AAC audio/);
  assert.throws(() => validateMedia(media, { ...limits, width: 1280 }), /dimensions/);
  assert.throws(() => validateMedia({ ...media, format: { duration: "181" } }, limits), /duration/);
});
