const { test } = require("node:test");
const assert = require("node:assert");
const {
  RadialLightSource,
  Point2D,
  generateCannonBallWorld,
} = require("../dist/index.js");

test("regression: radial field norm follows true inverse-square falloff", () => {
  // Scaling the raw displacement vector made the norm distance * intensity(d)
  // (1/d for INVERSE_SQUARE) instead of intensity(d) itself (1/d^2), so
  // lighting barely varied with distance.
  const source = new RadialLightSource(new Point2D([0, 0]), 2);
  for (const d of [1, 2, 4]) {
    const v = source.lightField.getAt(new Point2D([d, 0]));
    assert.ok(
      Math.abs(v.norm() - 2 / (d * d)) < 1e-12,
      `d=${d}: expected norm ${2 / (d * d)}, got ${v.norm()}`
    );
  }
});

test("radial field vector points away from the source", () => {
  const source = new RadialLightSource(new Point2D([1, 1]), 1);
  const v = source.lightField.getAt(new Point2D([4, 1]));
  assert.ok(v.x > 0, `expected +x direction, got ${v.value}`);
  assert.ok(Math.abs(v.y) < 1e-12, `expected no y component, got ${v.value}`);
});

test("radial field at the source center yields a zero vector, not NaN", () => {
  const source = new RadialLightSource(new Point2D([1, 1]), 1);
  const v = source.lightField.getAt(new Point2D([1, 1]));
  assert.deepStrictEqual(v.value, [0, 0]);
});

test("snapshot carries each light source's magnitude for glow rendering", () => {
  const world = generateCannonBallWorld({
    width: 1000,
    height: 500,
    numberOfPersons: 5,
    gravity: 9.8,
    elasticity: [0.75, 0.75],
    numberOfLights: 3,
    lightIntensityRange: [0.5, 0.5],
  });

  const lights = world.snapshot.objects.filter((o) => o.isLightSource);
  assert.strictEqual(lights.length, 3);
  for (const light of lights) {
    assert.ok(
      Math.abs(light.lightMagnitude - 0.5) < 1e-12,
      `expected magnitude 0.5, got ${light.lightMagnitude}`
    );
  }
});
