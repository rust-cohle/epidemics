import { SpaceTimeTwoDimensions } from "../../space-time/space-time";
import { Line2D } from '../../../mathematics/line';
import { Point2D } from '../../../mathematics/point';
import { NumberVector2D } from '../../../mathematics/vector';
import { GravityLaw2D } from '../../../physics/laws/gravity-law';
import { LineRebound2D } from '../../laws/line-rebound-law';
import { generateRandomCannonBall } from '../../../physics/objects/generator/random-ball';
import { TwoDimensionsSpace } from '../../../physics/space/two-dimensions-space';
import { ImmovableLine } from "../immovable-line";
import { LightLaw2D } from "../../laws/light-law";
import { RadialLightSource } from "../light-source";
import { ImmovableBall } from "../immovable-ball";
import { ImmovableSegment } from "../immovable-segment";
import { Segment2D } from "../../../mathematics/segment";
import { SegmentRebound2D } from "../../laws/segment-rebound-law";
import { WorldConfig } from "./world-config";
import { numberToMeters } from "../../units/conversion";

export interface CannonBallWorldConfig extends WorldConfig {
    gravity?: number;
    elasticity?: [number, number];
    /** Ball radius in pixels (converted to meters internally). */
    ballRadiusPx?: number;
    /** Number of light sources at random positions; 0 or undefined means no lights
     *  (unless the legacy `moon` config is provided). */
    numberOfLights?: number;
    /** Light glow ball radius in pixels. */
    lightRadiusPx?: number;
    /** Per-light intensity magnitude range; each light gets a random value in
     *  [min, max]. Defaults to [1, 1] (uniform intensity). */
    lightIntensityRange?: [number, number];
    /** Block light rays crossing obstacle lines/segments (shadow casting). */
    lightShadows?: boolean;
    /** Number of randomly placed obstacle segments (the random slope is always kept). */
    numberOfObstacles?: number;
    /** Where balls spawn: 'point' (single cannon spot) or 'spread' (random across the top). */
    spawnPattern?: 'point' | 'spread';
    /** Launch speed magnitude in m/s; each ball gets a random fraction of it
     *  in a random upward direction. Undefined keeps the legacy random range. */
    initialSpeed?: number;
    /** Legacy single light at a fixed position. */
    moon?: {position: Point2D}
}

export function generateCannonBallWorld(config: CannonBallWorldConfig): SpaceTimeTwoDimensions {
    const elasticity: [number, number] = config.elasticity;
    const gravity: number = -config.gravity;

    const widthMeters = numberToMeters(config.width);
    const heightMeters = numberToMeters(config.height);
    const ballRadius = numberToMeters(config.ballRadiusPx ?? 10);

    const balls = new Array(config.numberOfPersons)
        .fill(null)
        .map((obj, i) => generateRandomCannonBall(String(i), ballRadius, buildSpawn(config, ballRadius, widthMeters, heightMeters)));

    const slope = new Line2D(
        new Point2D([config.width / (1.1 + 2.5*Math.random()), 0]),
        new NumberVector2D([1, Math.random()])
    );
    const slopeMeters = new Line2D(
        new Point2D([numberToMeters(slope.point.x), numberToMeters(slope.point.y)]),
        slope.direction
    );

    // Lights: N random sources when configured, else the legacy fixed moon.
    const lightLawConfig = { shadows: config.lightShadows ?? false };
    const [intensityMin, intensityMax] = config.lightIntensityRange ?? [1, 1];
    let lightLaw: LightLaw2D[] = [];
    let lightObjects: ImmovableBall[] = [];
    if (config.numberOfLights > 0) {
        const sources: RadialLightSource[] = [];
        for (let i = 0; i < config.numberOfLights; i++) {
            const position = new Point2D([
                1 + Math.random() * Math.max(0.1, widthMeters - 2),
                1 + Math.random() * Math.max(0.1, heightMeters - 2)
            ]);
            const magnitude = intensityMin + Math.random() * (intensityMax - intensityMin);
            sources.push(new RadialLightSource(position, magnitude));
            lightObjects.push(new ImmovableBall({
                id: `light-${i}`,
                position: position,
                radius: numberToMeters(config.lightRadiusPx ?? 5),
                isLightSource: true,
                lightMagnitude: magnitude
            }));
        }
        lightLaw = [new LightLaw2D(sources, lightLawConfig)];
    } else if (config.moon) {
        lightLaw = [new LightLaw2D([
            new RadialLightSource(config.moon.position)
        ], lightLawConfig)];
        lightObjects = [new ImmovableBall({
            id: "moon",
            position: config.moon.position,
            radius: numberToMeters(5),
            isLightSource: true
        })];
    }

    // Obstacles: the random slope plus N random segments (3 by default,
    // matching the legacy fixed segments count).
    const numberOfObstacles = config.numberOfObstacles ?? 3;
    const segments: Segment2D[] = [];
    for (let i = 0; i < numberOfObstacles; i++) {
        segments.push(randomSegment(widthMeters, heightMeters));
    }

    return new SpaceTimeTwoDimensions({
        space: new TwoDimensionsSpace([
            config.width,
            config.height
        ]),
        laws: [
            new GravityLaw2D(gravity),
            // Bottom
            new LineRebound2D(
                new Line2D(
                    new Point2D([0, 0]),
                    new NumberVector2D([1, 0])
                ),
                elasticity
            ),
            // Right
            new LineRebound2D(
                new Line2D(
                    new Point2D([numberToMeters(config.width), 0]),
                    new NumberVector2D([0, 1])
                ),
                elasticity
            ),
            // Left
            new LineRebound2D(
                new Line2D(
                    new Point2D([0, 0]),
                    new NumberVector2D([0, -1])
                ),
                elasticity
            ),
            // Top
            new LineRebound2D(
                new Line2D(
                    new Point2D([0, numberToMeters(config.height)]),
                    new NumberVector2D([-1, 0])
                ),
                elasticity
            ),
            // Slope
            new LineRebound2D(
                slopeMeters,
                elasticity
            ),
            ...segments.map(segment => new SegmentRebound2D(segment, elasticity)),
            ...lightLaw
        ],
        objects: [
            ...balls,
            new ImmovableLine(slope, {
                id: "slope",
                constants: {
                    line: slope
                }
            }),
            ...segments.map((segment, i) => new ImmovableSegment(segment, {
                id: `obstacle-${i}`,
                constants: {
                    segment: segment
                }
            })),
            ...lightObjects
        ],
    });
}

/** Spawn position/velocity for one ball, from the world config. */
function buildSpawn(config: CannonBallWorldConfig, ballRadius: number,
    widthMeters: number, heightMeters: number) {
    const spawn: { position?: NumberVector2D; velocity?: NumberVector2D } = {};
    const spread = config.spawnPattern === 'spread';

    if (spread) {
        spawn.position = new NumberVector2D([
            ballRadius + 0.5 + Math.random() * Math.max(0.1, widthMeters - 2 * ballRadius - 1),
            heightMeters - 1 - Math.random() * 2
        ]);
    }

    if (config.initialSpeed !== undefined) {
        const magnitude = config.initialSpeed * (0.5 + 0.5 * Math.random());
        // Same 140-degree cone for both patterns, but oriented into the
        // world: the point spawn is a cannon at the bottom firing upward
        // (20-160 deg), the spread spawn rains down from the top (200-340
        // deg). An upward cone at the top would fire balls into the ceiling.
        const angleDegrees = spread
            ? 200 + 140 * Math.random()
            : 20 + 140 * Math.random();
        const angle = angleDegrees * Math.PI / 180;
        spawn.velocity = new NumberVector2D([
            magnitude * Math.cos(angle),
            magnitude * Math.sin(angle)
        ]);
    } else if (spread) {
        // No configured speed: spread balls drop under gravity instead of
        // inheriting the legacy upward cannon velocity.
        spawn.velocity = new NumberVector2D([0, 0]);
    }

    return spawn;
}

/** Random segment fully inside the world, random orientation and length. */
function randomSegment(widthMeters: number, heightMeters: number): Segment2D {
    const halfLength = 0.5 + Math.random();
    const centerX = 2 + Math.random() * Math.max(0.1, widthMeters - 4);
    const centerY = 1.5 + Math.random() * Math.max(0.1, heightMeters - 3);
    const angle = Math.random() * Math.PI;

    const dx = halfLength * Math.cos(angle);
    const dy = halfLength * Math.sin(angle);

    return new Segment2D(
        new Point2D([centerX - dx, centerY - dy]),
        new Point2D([centerX + dx, centerY + dy])
    );
}
