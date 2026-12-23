const { test } = require("node:test");
const assert = require("node:assert");
const {
  SpaceTimeTwoDimensions,
  TwoDimensionsSpace,
  GravityLaw2D,
  Segment2D,
  Point2D,
  NumberVector2D,
  Ball,
  ImmovableSegment,
  SegmentRebound2D,
  orientedDistanceFromLine,
} = require("../dist/index.js");

function makeBall(x, y, vx, vy) {
  return new Ball("b", { mass: 1, radius: 0.2 }, {
    clock: null,
    position: new NumberVector2D([x, y]),
    velocity: new NumberVector2D([vx, vy]),
    acceleration: new NumberVector2D([0, 0]),
  });
}

function runWorld(segment, ball, ticks = 60) {
  const segObj = new ImmovableSegment(segment, { id: "s", constants: { segment } });
  const world = new SpaceTimeTwoDimensions({
    space: new TwoDimensionsSpace([1000, 500]),
    objects: [ball, segObj],
    laws: [new GravityLaw2D(0), new SegmentRebound2D(segment, [1, 1])],
  });
  world.start(0);
  const positions = [];
  for (let i = 1; i <= ticks; i++) {
    world.tick(i * 50);
    positions.push(world.objects[0].position);
  }
  return positions;
}

// 30-degree diagonal segment through (5,6), 4m long — NOT axis-aligned,
// which is the geometry that used to silently fail the alignment check.
function diagonalSegment() {
  const angle = Math.PI / 6;
  const dir = new NumberVector2D([Math.cos(angle), Math.sin(angle)]);
  const a = new Point2D([5 - 2 * dir.x, 6 - 2 * dir.y]);
  const b = new Point2D([5 + 2 * dir.x, 6 + 2 * dir.y]);
  return new Segment2D(a, b);
}

test("regression: ball bounces off a diagonal (non-axis-aligned) segment", () => {
  const segment = diagonalSegment();
  // Ball fired straight down at x=5 from y=8: crosses the segment line at (5,6),
  // well within the segment span.
  const positions = runWorld(segment, makeBall(5, 8, 0, -2));

  // Every position must stay on the starting side of the line, at least
  // one radius away from it (allowing tiny float slack).
  for (const p of positions) {
    const d = orientedDistanceFromLine(p.asPoint(), segment);
    assert.ok(d > 0, `ball crossed to the other side (d=${d})`);
    assert.ok(d >= 0.2 - 1e-9, `ball penetrated the segment (d=${d})`);
  }
});

test("ball aimed past the segment end is not rebound", () => {
  const segment = diagonalSegment();
  // Same trajectory shape, but offset along the segment direction so the
  // projection falls beyond bound2: the ball must fly past the segment end.
  const angle = Math.PI / 6;
  const offset = 3; // segment half-length is 2
  const startX = 5 + offset * Math.cos(angle);
  const startY = 8 + offset * Math.sin(angle);
  const positions = runWorld(segment, makeBall(startX, startY, 0, -2));

  const final = positions[positions.length - 1];
  assert.ok(final.y < 6, `ball should have fallen past the segment, got y=${final.y}`);
});

test("isInside rejects points off the line and beyond the bounds", () => {
  const segment = diagonalSegment();
  const [a, b] = segment.points;

  // On the line, between the bounds.
  const middle = new Point2D([(a.x + b.x) / 2, (a.y + b.y) / 2]);
  assert.strictEqual(segment.isInside(middle), true);

  // Clearly off the line.
  assert.strictEqual(segment.isInside(new Point2D([5, 6.5])), false);

  // On the line's extension, beyond bound2.
  const dir = segment.direction;
  const beyond = new Point2D([b.x + dir.x, b.y + dir.y]);
  assert.strictEqual(segment.isInside(beyond), false);
});
