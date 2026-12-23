const { test } = require("node:test");
const assert = require("node:assert");
const { generateEpidemicsWorld, numberToMeters, PersonEpidemicsState } = require("../dist/index.js");

const WIDTH_PX = 800;
const HEIGHT_PX = 400; // 16m x 8m
const INTERVAL_MS = 50; // 20 fps

const BASE = {
  width: WIDTH_PX,
  height: HEIGHT_PX,
  numberOfPersons: 20,
  transmissionProbability: 0.05,
  interactionRadius: 0.6,
  initialContagiousRatio: 0.05,
  incubationIterations: 100,
  recoveryIterations: 280,
  mortalityProbability: 0.02,
};

function zoneBounds(grid, idx) {
  const w = grid.widthMeters / grid.cols;
  const h = grid.heightMeters / grid.rows;
  const col = idx % grid.cols;
  const row = Math.floor(idx / grid.cols);
  return { minX: col * w, maxX: (col + 1) * w, minY: row * h, maxY: (row + 1) * h };
}

const GRID_2X2 = {
  cols: 2,
  rows: 2,
  widthMeters: numberToMeters(WIDTH_PX),
  heightMeters: numberToMeters(HEIGHT_PX),
};

function run(world, frames, onTick) {
  world.start(0);
  let time = 0;
  for (let i = 0; i < frames; i++) {
    time += INTERVAL_MS;
    world.tick(time);
    if (onTick) onTick(world);
  }
}

test("initial contagious count is deterministic (at least 1, exact ratio count)", () => {
  for (let i = 0; i < 10; i++) {
    const world = generateEpidemicsWorld({ ...BASE, numberOfPersons: 10, initialContagiousRatio: 0.1 });
    const contagious = world.objects.filter((o) => o.epidemicsState === PersonEpidemicsState.Contagious);
    assert.strictEqual(contagious.length, 1);
  }
});

test("zone confinement: living persons never leave their home zone", () => {
  const world = generateEpidemicsWorld({ ...BASE, zoneCols: 2, zoneRows: 2, travelProbability: 0 });
  let worstEscape = 0;

  run(world, 600, (w) => {
    for (const obj of w.objects) {
      if (obj.isDead) continue;
      const ep = obj.state.epidemics;
      const b = zoneBounds(GRID_2X2, ep.homeZone);
      const r = obj.radius;
      const escape = Math.max(
        b.minX - (obj.position.x - r),
        (obj.position.x + r) - b.maxX,
        b.minY - (obj.position.y - r),
        (obj.position.y + r) - b.maxY,
        0
      );
      worstEscape = Math.max(worstEscape, escape);
    }
  });

  assert.ok(worstEscape < 1e-6, `worst zone escape: ${worstEscape}`);
});

test("travel: persons leave home zone, return, and never leave the world", () => {
  const world = generateEpidemicsWorld({
    ...BASE,
    zoneCols: 2,
    zoneRows: 2,
    travelProbability: 0.02,
    travelStayIterations: 40,
  });
  const everAway = new Set();
  const everReturned = new Set();
  const awayNow = new Set();
  let outOfWorld = 0;

  run(world, 1500, (w) => {
    for (const obj of w.objects) {
      if (obj.isDead) continue;
      const ep = obj.state.epidemics;
      if (obj.position.x < -0.01 || obj.position.x > 16.01 || obj.position.y < -0.01 || obj.position.y > 8.01) {
        outOfWorld++;
      }
      const away = ep.currentZone !== ep.homeZone || ep.travelPhase === "outbound" || ep.travelPhase === "return";
      if (away) {
        everAway.add(obj.id);
        awayNow.add(obj.id);
      } else {
        awayNow.delete(obj.id);
        if (everAway.has(obj.id)) everReturned.add(obj.id);
      }
    }
  });

  assert.ok(everAway.size >= 3, `only ${everAway.size} persons ever traveled`);
  assert.ok(everReturned.size >= 1, "no traveler returned home");
  assert.strictEqual(outOfWorld, 0, "persons left the world bounds");
});

test("backward compat: 1x1 grid mixes across the whole map, no zone fields", () => {
  const world = generateEpidemicsWorld({ ...BASE });
  let minX = Infinity, maxX = -Infinity;

  run(world, 600, (w) => {
    for (const obj of w.objects) {
      if (obj.isDead) continue;
      minX = Math.min(minX, obj.position.x);
      maxX = Math.max(maxX, obj.position.x);
    }
  });

  assert.ok(maxX - minX > 8, `x range ${maxX - minX} too narrow for a well-mixed world`);
  assert.ok(world.objects.every((o) => o.state.epidemics.homeZone === undefined));
});

test("dead persons stay frozen with zones enabled", () => {
  const world = generateEpidemicsWorld({
    ...BASE,
    zoneCols: 2,
    zoneRows: 2,
    travelProbability: 0.01,
    mortalityProbability: 1,
    recoveryIterations: 20,
    incubationIterations: 5,
    transmissionProbability: 0.5,
  });
  const deathPositions = new Map();
  let movedAfterDeath = 0;

  run(world, 400, (w) => {
    for (const obj of w.objects) {
      if (!obj.isDead) continue;
      const prev = deathPositions.get(obj.id);
      if (prev) {
        const d = Math.hypot(obj.position.x - prev[0], obj.position.y - prev[1]);
        if (d > 1e-9) movedAfterDeath++;
      } else {
        deathPositions.set(obj.id, [obj.position.x, obj.position.y]);
      }
    }
  });

  assert.ok(deathPositions.size > 0, "expected some deaths");
  assert.strictEqual(movedAfterDeath, 0, "dead persons moved after death");
});
