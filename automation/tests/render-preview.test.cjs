const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { readOptions, makeWav, createOfflineGame } = require("../render-preview.cjs");

test("preview requires a new MP4 output and validates settings", () => {
  const output = path.join(os.tmpdir(), `puyo-test-${process.pid}.mp4`);
  const options = readOptions(["--output", output, "--seconds", "5", "--seed", "2", "--category", "countries"]);
  assert.equal(options.output, output);
  assert.equal(options.seconds, 5);
  assert.equal(options.seed, 2);
  assert.throws(() => readOptions([]), /output/);
  assert.throws(() => readOptions(["--output", output, "--seconds", "0"]), /seconds/);
  assert.throws(() => readOptions(["--output", output, "--category", "unknown"]), /category/);
  assert.throws(() => readOptions(["--output", __filename]), /\.mp4/);
});

test("preview does not overwrite an existing video", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "puyo-test-"));
  const output = path.join(directory, "existing.mp4");
  try {
    fs.writeFileSync(output, "original");
    assert.throws(() => readOptions(["--output", output]), /already exists/);
    assert.equal(fs.readFileSync(output, "utf8"), "original");
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("collision tones produce a valid non-silent WAV", () => {
  const wav = makeWav([{ at: 0.1, frequency: 440, wave: "sine", overtoneWave: "triangle",
    overtoneRatio: 2, attack: 0.005, decay: 0.2, level: 0.15 }], 1);
  assert.equal(wav.subarray(0, 4).toString(), "RIFF");
  assert.equal(wav.readUInt32LE(24), 44100);
  assert.equal(wav.length, 44 + 44100 * 2);
  assert.ok(wav.subarray(44).some((sample) => sample !== 0));
});

test("same seed renders the same race and collision sounds", () => {
  const first = createOfflineGame({ seed: 42, category: "countries" });
  const second = createOfflineGame({ seed: 42, category: "countries" });
  for (let frame = 0; frame < 120; frame += 1) {
    for (const item of [first, second]) {
      item.clock.milliseconds = frame / 30 * 1000;
      if (item.game.state.running) item.game.updateRace(1 / 30);
    }
  }
  first.game.draw(first.clock.milliseconds);
  second.game.draw(second.clock.milliseconds);
  const hash = (item) => crypto.createHash("sha256").update(item.canvas.data()).digest("hex");
  assert.equal(hash(first), hash(second));
  assert.equal(JSON.stringify(first.tones), JSON.stringify(second.tones));
  assert.ok(first.tones.length > 0);
});

test("cached course drawing matches the original across race frames", () => {
  const original = createOfflineGame({ seed: 42, category: "countries" });
  const cached = createOfflineGame({ seed: 42, category: "countries" });
  cached.game.cacheStaticTrack();
  for (let frame = 0; frame < 90; frame += 1) {
    for (const item of [original, cached]) {
      item.clock.milliseconds = frame / 30 * 1000;
      if (item.game.state.running) item.game.updateRace(1 / 30);
      item.game.draw(item.clock.milliseconds);
    }
    if ([0, 30, 89].includes(frame)) {
      assert.deepEqual(cached.canvas.data(), original.canvas.data(), `frame ${frame}`);
    }
  }
});

test("prefecture racers render without relying on a browser", () => {
  const item = createOfflineGame({ seed: 7, category: "prefectures" });
  item.game.updateRace(1 / 30);
  assert.doesNotThrow(() => item.game.draw(1000 / 30));
  assert.equal(item.game.state.racers[0].entrantGroup, "prefectures");
});

test("episode rendering uses the channel title", () => {
  const item = createOfflineGame({ seed: 42, category: "countries", production: true });
  assert.equal(item.game.state.course.title, "PUYO RACE LAB");
});
