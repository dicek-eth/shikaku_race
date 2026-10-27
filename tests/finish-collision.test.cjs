const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadGame() {
  const values = {
    pathLength: 48,
    widthVariance: 35,
    branchRate: 35,
    breakWallCount: 4,
    movingWallDirection: "up",
    movingWallSpeed: 180,
    racerCount: 4,
    simSpeed: 1
  };
  const elements = new Map();
  const document = {
    getElementById(id) {
      if (!elements.has(id)) {
        elements.set(id, {
          value: values[id] ?? "",
          width: 720,
          height: 1280,
          getContext: () => ({}),
          style: {},
          checked: false
        });
      }
      return elements.get(id);
    }
  };
  let source = fs.readFileSync(path.join(__dirname, "..", "game.js"), "utf8")
    .replace(/^import .*;\n/gm, "")
    .replaceAll("import.meta.url", '"http://localhost/game.js"');
  const startup = source.lastIndexOf('\nsetEntrantGroup("colors");');
  assert.notEqual(startup, -1, "game startup marker must exist");
  source = source.slice(0, startup) + `
    renderPodium = () => {};
    finishRace = (reason, winner) => { state.running = false; state.winningRacer = winner; };
    setCanvasPreset = () => {};
    setEntrantGroup = () => {};
    applyCourseTheme = () => {};
    updateWidthVarianceLabel = () => {};
    updateBranchRateLabel = () => {};
    updateBreakWallLabel = () => {};
    updateMovingWallSpeedLabel = () => {};
    clearCourseEditStatus = () => {};
    updateCourseMeta = () => {};
    syncCourseJson = () => {};
    resetRace = () => {};
    globalThis.game = {
      buildBreakWalls, buildCourse, buildRandomCourseCandidate, applyLoadedCourse,
      isRacerInFinishZone, updateRace, state
    };
  `;
  const context = {
    document,
    window: { location: { origin: "http://localhost" } },
    ENTRANT_GROUPS: { colors: { entries: [] } },
    COURSE_THEMES: {},
    PREFECTURE_SHAPES: {},
    performance: { now: () => 0 },
    console
  };
  vm.runInNewContext(source, context, { filename: "game.js" });
  return context.game;
}

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x &&
    a.y < b.y + b.height && a.y + a.height > b.y;
}

function raceIntoFinish(game, course) {
  const finish = course.finishRect;
  const size = Math.min(28, Math.max(16, course.cellSize * 0.72));
  const sideOffset = Math.min(5, (finish.width - size) / 4);
  const centerX = finish.x + (finish.width - size) / 2 + sideOffset;
  const centerY = finish.y + (finish.height - size) / 2 + sideOffset;
  const start = {
    left: { x: finish.x - size - 1, y: centerY, vx: 170, vy: 0 },
    right: { x: finish.x + finish.width + 1, y: centerY, vx: -170, vy: 0 },
    up: { x: centerX, y: finish.y - size - 1, vx: 0, vy: 170 },
    down: { x: centerX, y: finish.y + finish.height + 1, vx: 0, vy: -170 }
  }[course.finishEntrance];
  const racer = {
    ...start, id: 1, label: "Test", color: "#ff7a45", size, speed: 170,
    lastSafeX: start.x, lastSafeY: start.y, squishX: 1, squishY: 1,
    trail: [], finished: false, eliminated: false
  };
  course.movingWalls = [];
  game.state.course = course;
  game.state.racers = [racer];
  game.state.running = true;
  game.state.elapsed = 0;
  game.state.simElapsed = 0;
  game.state.finishedOrder = [];
  game.state.winningRacer = null;
  game.updateRace(1 / 60);
  return racer;
}

test("a barrier overlapping the finish is replaced with a complete barrier", () => {
  const game = loadGame();
  const grid = Array.from({ length: 20 }, () => Array(15).fill(false));
  for (let x = 1; x <= 13; x += 1) {
    for (let y = 9; y <= 11; y += 1) grid[y][x] = true;
  }
  const path = Array.from({ length: 13 }, (_, index) => ({ x: index + 1, y: 10 }));
  const finish = { x: 8, y: 9, width: 1, height: 1 };
  const walls = game.buildBreakWalls(grid, path, 1, 10, 0, 0, finish);
  assert.equal(walls.length, 3);
  assert.equal(new Set(walls.map((wall) => wall.cellX)).size, 1);
  assert.ok(walls.every((wall) => wall.cellX !== finish.x));
});

test("seed 2 does not put a breakable wall on the finish", () => {
  const game = loadGame();
  const course = game.buildCourse(2);
  assert.ok(course.breakWalls.length > 0);
  assert.ok(course.breakWalls.every((wall) => !overlaps(wall, course.finishRect)));
});

test("generated barriers avoid the finish across course variations", () => {
  const game = loadGame();
  for (let seed = 1; seed <= 100; seed += 1) {
    const width = [0, 35, 100][seed % 3];
    const course = game.buildRandomCourseCandidate(seed, 0, 48, width, 35, 12, "none", 1, 4);
    assert.ok(course.breakWalls.every((wall) => !overlaps(wall, course.finishRect)), `seed ${seed}`);
  }
});

test("saved courses remove only breakable walls that overlap the finish", () => {
  const game = loadGame();
  const course = game.buildCourse(2);
  const finish = course.finishRect;
  const onFinish = { ...finish, broken: false };
  const partialOverlap = { x: finish.x - 1, y: finish.y, width: 2, height: 2, broken: false };
  const adjacent = { x: finish.x - finish.width, y: finish.y, width: finish.width, height: finish.height, broken: false };
  game.applyLoadedCourse({ ...course, breakWalls: [onFinish, partialOverlap, adjacent] });
  assert.equal(game.state.course.breakWalls.length, 1);
  assert.equal(game.state.course.breakWalls[0], adjacent);
  adjacent.broken = true;
  assert.equal(raceIntoFinish(game, game.state.course).finished, true);
});

test("racers entering from each direction finish on their first contact", () => {
  const game = loadGame();
  const directions = new Set();
  for (let seed = 1; seed <= 100 && directions.size < 4; seed += 1) {
    const course = game.buildRandomCourseCandidate(seed, 0, 48, 35, 35, 4, "none", 1, 4);
    if (directions.has(course.finishEntrance)) continue;
    assert.ok(course.breakWalls.every((wall) => !overlaps(wall, course.finishRect)));
    // Approach barriers must already be broken before a racer can reach the finish.
    course.breakWalls.forEach((wall) => { wall.broken = true; });
    const racer = raceIntoFinish(game, course);
    assert.equal(racer.finished, true, `${course.finishEntrance} entrance, seed ${seed}`);
    assert.equal(game.state.winningRacer, racer);
    directions.add(course.finishEntrance);
  }
  assert.equal(directions.size, 4);
});

test("finish collision remains a circle inside the square marker", () => {
  const game = loadGame();
  const course = { finishRect: { x: 100, y: 100, width: 40, height: 40 } };
  assert.equal(game.isRacerInFinishZone({ x: 85, y: 85, size: 20 }, course), false);
  assert.equal(game.isRacerInFinishZone({ x: 80, y: 110, size: 20 }, course), true);
});
