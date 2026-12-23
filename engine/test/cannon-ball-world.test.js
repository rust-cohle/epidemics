const { test } = require("node:test");
const assert = require("node:assert");
const {
  generateCannonBallWorld,
  Point2D,
  NumberVector2D,
  Line2D,
  Segment2D,
  Ball,
  ImmovableLine,
  ImmovableSegment,
  LightLaw2D,
  RadialLightSource,
} = require("../dist/index.js");

const BASE = {
  width: 1000,
  height: 500,
  numberOfPersons: 50,
  gravity: 9.8,
  elasticity: [0.75, 0.75],
};

const balls = (world) => world.objects.filter((o) => o.type === "Ball");
const lights = (world) => world.objects.filter((o) => o.isLightSource);
const segments = (world) => world.objects.filter((o) => o.type === "ImmovableSegment");

test("legacy moon config: one fixed light, 3 default segments, point spawn", () => {
  const world = generateCannonBallWorld({ ...BASE, moon: { position: new Point2D([5, 7]) } });

  assert.strictEqual(lights(world).length, 1);
  assert.strictEqual(lights(world)[0].id, "moon");
  assert.strictEqual(segments(world).length, 3);
  assert.ok(balls(world).every((b) => b.initialState.position.x === 2 && b.initialState.position.y === 2));
});

test("regression: config without moon and without numberOfLights must not throw", () => {
  // The legacy code spread an uninitialized `moonLaw` into the laws array,
  // throwing "moonLaw is not iterable" for any config without a moon.
  const world = generateCannonBallWorld({ ...BASE });

  assert.strictEqual(lights(world).length, 0);
  assert.strictEqual(balls(world).length, 50);
});

test("new params: ball count, radius, lights, obstacles", () => {
  const world = generateCannonBallWorld({
    ...BASE,
    numberOfPersons: 30,
    ballRadiusPx: 8,
    numberOfLights: 4,
    lightRadiusPx: 6,
    numberOfObstacles: 5,
  });

  assert.strictEqual(balls(world).length, 30);
  assert.strictEqual(lights(world).length, 4);
  assert.strictEqual(segments(world).length, 5);
  assert.ok(Math.abs(balls(world)[0].radius - 8 / 50) < 1e-9);
  assert.ok(Math.abs(lights(world)[0].radius - 6 / 50) < 1e-9);
  // Light positions stay inside the world (20m x 10m)
  for (const light of lights(world)) {
    const [x, y] = light.initialState.position.value;
    assert.ok(x >= 0 && x <= 20 && y >= 0 && y <= 10, `light at ${x},${y} outside world`);
  }
});

test("zero lights and zero obstacles", () => {
  const world = generateCannonBallWorld({ ...BASE, numberOfLights: 0, numberOfObstacles: 0 });

  assert.strictEqual(lights(world).length, 0);
  assert.strictEqual(segments(world).length, 0);
});

test("spread spawn: balls start across the top band with varied positions", () => {
  const world = generateCannonBallWorld({ ...BASE, spawnPattern: "spread" });
  const positions = balls(world).map((b) => b.initialState.position);

  const distinctX = new Set(positions.map((p) => p.x.toFixed(2)));
  assert.ok(distinctX.size > 40, `expected varied spawn x, got ${distinctX.size} distinct`);
  for (const p of positions) {
    assert.ok(p.y >= 7 && p.y <= 9, `spawn y ${p.y} outside top band`);
  }
});

test("initial speed: velocity norms within 50-100% of the configured magnitude", () => {
  const world = generateCannonBallWorld({ ...BASE, initialSpeed: 15 });

  for (const ball of balls(world)) {
    const norm = ball.initialState.velocity.norm();
    assert.ok(norm >= 7.5 - 1e-9 && norm <= 15 + 1e-9, `speed ${norm} outside [7.5, 15]`);
    assert.ok(ball.initialState.velocity.y > 0, "launch should be upward");
  }
});

test("regression: spread spawn launches downward, not up into the ceiling", () => {
  const world = generateCannonBallWorld({ ...BASE, spawnPattern: "spread", initialSpeed: 12 });

  for (const ball of balls(world)) {
    const v = ball.initialState.velocity;
    assert.ok(v.y < 0, `spread launch should be downward, got vy=${v.y}`);
    const norm = v.norm();
    assert.ok(norm >= 6 - 1e-9 && norm <= 12 + 1e-9, `speed ${norm} outside [6, 12]`);
  }
});

test("spread spawn without initial speed drops under gravity (zero velocity)", () => {
  const world = generateCannonBallWorld({ ...BASE, spawnPattern: "spread" });

  for (const ball of balls(world)) {
    assert.deepStrictEqual(ball.initialState.velocity.value, [0, 0]);
  }
});

test("light intensity: magnitude scales the field linearly", () => {
  const center = new Point2D([0, 0]);
  const query = new Point2D([3, 4]);
  const unit = new RadialLightSource(center, 1).lightField.getAt(query).norm();
  const doubled = new RadialLightSource(center, 2).lightField.getAt(query).norm();

  assert.ok(Math.abs(doubled / unit - 2) < 1e-9, `expected 2x intensity, got ${doubled / unit}`);
});

function makeBall(x, y) {
  return new Ball("test-ball", { mass: 1, radius: 0.2 }, {
    clock: null,
    position: new NumberVector2D([x, y]),
    velocity: new NumberVector2D([0, 0]),
    acceleration: new NumberVector2D([0, 0]),
  });
}

function makeSegmentWall() {
  const segment = new Segment2D(new Point2D([3, 6]), new Point2D([7, 6]));
  return new ImmovableSegment(segment, { id: "wall", constants: { segment } });
}

test("shadows: segment between light and ball blocks the light", () => {
  const light = new RadialLightSource(new Point2D([5, 5]));
  const wall = makeSegmentWall();

  // Ball behind the wall (light at y=5, wall at y=6, ball at y=7)
  const shadowed = makeBall(5, 7);
  new LightLaw2D([light], { shadows: true }).apply(shadowed, { interactingObjects: [wall] });
  assert.strictEqual(shadowed.enlightedPoints.length, 0, "ball behind wall should be shadowed");

  // Same geometry without shadows: light passes through
  const unshadowed = makeBall(5, 7);
  new LightLaw2D([light], { shadows: false }).apply(unshadowed, { interactingObjects: [wall] });
  assert.strictEqual(unshadowed.enlightedPoints.length, 1);

  // Ball on the same side as the light: not shadowed
  const sameSide = makeBall(5, 3);
  new LightLaw2D([light], { shadows: true }).apply(sameSide, { interactingObjects: [wall] });
  assert.strictEqual(sameSide.enlightedPoints.length, 1, "ball on light side should be lit");
});

test("shadows: infinite line between light and ball blocks the light", () => {
  const line = new Line2D(new Point2D([5, 0]), new NumberVector2D([0, 1])); // vertical x=5
  const wall = new ImmovableLine(line, { id: "wall", constants: { line } });
  const light = new RadialLightSource(new Point2D([3, 5]));

  const shadowed = makeBall(7, 5);
  new LightLaw2D([light], { shadows: true }).apply(shadowed, { interactingObjects: [wall] });
  assert.strictEqual(shadowed.enlightedPoints.length, 0, "ball across the line should be shadowed");

  const sameSide = makeBall(4, 5);
  new LightLaw2D([light], { shadows: true }).apply(sameSide, { interactingObjects: [wall] });
  assert.strictEqual(sameSide.enlightedPoints.length, 1, "ball on light side should be lit");
});

test("world with shadows and intensity range ticks without error", () => {
  const world = generateCannonBallWorld({
    ...BASE,
    numberOfLights: 3,
    lightIntensityRange: [0.5, 1.5],
    lightShadows: true,
    numberOfObstacles: 4,
  });
  world.start(0);
  for (let t = 16; t <= 160; t += 16) {
    world.tick(t);
  }
  assert.strictEqual(lights(world).length, 3);
});

test("rebound: balls bounce off segments and lines (no tunneling)", () => {
  const { SpaceTimeTwoDimensions, TwoDimensionsSpace, GravityLaw2D, LineRebound2D, SegmentRebound2D, ImmovableLine, ImmovableSegment, Line2D, Segment2D } = require("../dist/index.js");

  function makeBall(x, y, vx, vy) {
    return new Ball("b", { mass: 1, radius: 0.2 }, {
      clock: null,
      position: new NumberVector2D([x, y]),
      velocity: new NumberVector2D([vx, vy]),
      acceleration: new NumberVector2D([0, 0]),
    });
  }

  function runWorld(laws, objects) {
    const world = new SpaceTimeTwoDimensions({
      space: new TwoDimensionsSpace([1000, 500]),
      objects,
      laws,
    });
    world.start(0);
    const ys = [];
    for (let i = 1; i <= 60; i++) {
      world.tick(i * 50);
      ys.push(world.objects[0].position.y);
    }
    return ys;
  }

  // Ball fired down from y=8 at 2 m/s toward an obstacle at y=6.
  // Without rebound it would reach y=2; bouncing keeps it at y >= 6.2 (obstacle + radius).
  const segment = new Segment2D(new Point2D([3, 6]), new Point2D([7, 6]));
  const segObj = new ImmovableSegment(segment, { id: "s", constants: { segment } });
  const segYs = runWorld(
    [new GravityLaw2D(0), new SegmentRebound2D(segment, [1, 1])],
    [makeBall(5, 8, 0, -2), segObj]
  );
  assert.ok(Math.min(...segYs) >= 6.2 - 1e-9, `segment tunneling: min y ${Math.min(...segYs)}`);
  assert.ok(segYs[segYs.length - 1] > 6.2, "ball should bounce back up");

  const line = new Line2D(new Point2D([0, 6]), new NumberVector2D([1, 0]));
  const lineObj = new ImmovableLine(line, { id: "l", constants: { line } });
  const lineYs = runWorld(
    [new GravityLaw2D(0), new LineRebound2D(line, [1, 1])],
    [makeBall(5, 8, 0, -2), lineObj]
  );
  assert.ok(Math.min(...lineYs) >= 6.2 - 1e-9, `line tunneling: min y ${Math.min(...lineYs)}`);
});

test("world ticks and snapshots without error", () => {
  const world = generateCannonBallWorld({ ...BASE, numberOfLights: 2, spawnPattern: "spread" });
  world.start(0);
  for (let t = 16; t <= 160; t += 16) {
    world.tick(t);
  }

  const snapshot = world.snapshot;
  assert.strictEqual(snapshot.objects.length, world.objects.length);
  // Lines/segments carry no position in snapshots; check balls and light balls
  for (const obj of snapshot.objects.filter((o) => o.position)) {
    assert.ok(Number.isFinite(obj.position[0]) && Number.isFinite(obj.position[1]), "non-finite position");
  }
});
