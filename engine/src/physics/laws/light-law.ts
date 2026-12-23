import { orientedDistanceFromLine } from "../../mathematics/distance";
import { Line2D } from "../../mathematics/line";
import { Point2D } from "../../mathematics/point";
import { NumberVector2D } from "../../mathematics/vector";
import { AbstractPhysicalObject, PhysicalObjectType } from "../objects/abstract-physical-object";
import { ImmovableLine } from "../objects/immovable-line";
import { ImmovableSegment } from "../objects/immovable-segment";
import { ILightSource, RadialLightSource, StaticLightSource } from "../objects/light-source";
import { isImmovable } from "../objects/utils";

import { AbstractPhysicalContext, AbstractPhysicalLaw, PhysicalLawType, PhysicalObjectFormulas } from "./abstract-physical-law";
import { identity } from "./utils";

export interface LightLaw2DConfig {
    /** Block light rays that cross obstacle lines/segments (shadow casting). */
    shadows?: boolean;
}

interface Obstacles {
    lines: Line2D[];
    segments: [Point2D, Point2D][];
}

export class LightLaw2D extends AbstractPhysicalLaw {
    constructor(private staticLightSources: ILightSource[] = [], private options: LightLaw2DConfig = {}) {
        super({
            type: PhysicalLawType.Light
        });
    }

    formulas(object: AbstractPhysicalObject, context: AbstractPhysicalContext): PhysicalObjectFormulas {
        const dynamicLightSources: ILightSource[] = (context.interactingObjects as any[])
            .filter((obj) => !!(obj as ILightSource).lightField);

        const lightSources: ILightSource[] = [...this.staticLightSources, ...dynamicLightSources];
        const obstacles = this.options.shadows ? this.collectObstacles(context) : null;

        object.enlightedPoints = [];
        for(const lightSource of lightSources) {
            if(isImmovable(object.type)) {
                continue;
            }

            const position = object.position.asPoint();

            // Shadow casting: skip this source when an obstacle blocks the ray.
            // Only radial sources have a known center to cast from.
            const sourcePosition = lightSource instanceof RadialLightSource ? lightSource.position : undefined;
            if (obstacles && sourcePosition && this.isShadowed(sourcePosition, position, obstacles)) {
                continue;
            }

            const lightVector = lightSource.lightField.getAt(position);
            const incidencePoint = position.translate(lightVector.scale(-1).resize(object.radius));

            object.addEnlightedPoint({
                point: incidencePoint,
                intensity: lightVector.norm(),
                lightDirection: lightVector
            });
        }

        return identity(object);
    }

    /** Obstacle geometry from the world objects (immovable lines and segments). */
    private collectObstacles(context: AbstractPhysicalContext): Obstacles {
        const obstacles: Obstacles = { lines: [], segments: [] };

        for (const obj of context.interactingObjects ?? []) {
            if (obj.type === PhysicalObjectType.ImmovableLine) {
                obstacles.lines.push((obj as ImmovableLine).line);
            } else if (obj.type === PhysicalObjectType.ImmovableSegment) {
                obstacles.segments.push((obj as ImmovableSegment).bounds);
            }
        }

        return obstacles;
    }

    /** True when the ray from the light to the target crosses an obstacle. */
    private isShadowed(light: Point2D, target: Point2D, obstacles: Obstacles): boolean {
        for (const line of obstacles.lines) {
            // The ray crosses the infinite line when its endpoints sit on opposite sides
            if (orientedDistanceFromLine(light, line) * orientedDistanceFromLine(target, line) < 0) {
                return true;
            }
        }

        for (const [a, b] of obstacles.segments) {
            if (segmentsCross(light, target, a, b)) {
                return true;
            }
        }

        return false;
    }
}

/**
 * Proper intersection between the ray p1->p2 and the segment p3->p4.
 * Strict parameter bounds: endpoint touches (a ball resting against an
 * obstacle) do not count as crossings.
 */
function segmentsCross(p1: Point2D, p2: Point2D, p3: Point2D, p4: Point2D): boolean {
    const r = NumberVector2D.fromPoints(p1, p2);
    const s = NumberVector2D.fromPoints(p3, p4);
    const denominator = r.cross(s);

    if (denominator === 0) {
        return false; // parallel
    }

    const qp = NumberVector2D.fromPoints(p1, p3);
    const t = qp.cross(s) / denominator; // along the ray
    const u = qp.cross(r) / denominator; // along the segment

    return t > 0 && t < 1 && u > 0 && u < 1;
}
