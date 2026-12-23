import { NumberVector2D } from "../../mathematics/vector";
import { AbstractPhysicalObject, PhysicalObjectType } from "../objects/abstract-physical-object";
import { Person } from "../objects/person";
import { AbstractPhysicalContext, AbstractPhysicalLaw, PhysicalLawType, PhysicalObjectFormulas } from "./abstract-physical-law";
import { identity } from "./utils";
import { ZoneGrid, zoneBounds } from "./zones";

export interface ZoneConfinementLawConfig {
    grid: ZoneGrid;
}

/**
 * Confines persons to the bounds of their current zone, bouncing them off zone
 * walls the same way world walls do. Traveling persons (outbound/return) are
 * exempt so they can cross zone boundaries; dead persons are exempt because
 * the epidemics law pins their position.
 *
 * Follows the rebound contract: on a wall hit, initialState is re-pinned to the
 * clamped position with reflected velocity and the object clock is reset, so
 * GravityLaw2D resumes the analytical trajectory from the bounce point.
 */
export class ZoneConfinementLaw extends AbstractPhysicalLaw {
    private grid: ZoneGrid;

    constructor(config: ZoneConfinementLawConfig) {
        super({ type: PhysicalLawType.ZoneConfinement });
        this.grid = config.grid;
    }

    formulas(object: AbstractPhysicalObject, context: AbstractPhysicalContext): PhysicalObjectFormulas {
        if (object.type !== PhysicalObjectType.Person) {
            return identity(object);
        }

        const person = object as Person;
        const epidemics = person.epidemics;

        if (!epidemics || epidemics.homeZone === undefined || person.isDead) {
            return identity(object);
        }

        // Travelers cross zone boundaries freely.
        if (epidemics.travelPhase === "outbound" || epidemics.travelPhase === "return") {
            return identity(object);
        }

        const bounds = zoneBounds(this.grid, epidemics.currentZone ?? epidemics.homeZone);
        const radius = object.radius;
        const position = object.position;
        const velocity = object.velocity;

        let x = position.x;
        let y = position.y;
        let vx = velocity.x;
        let vy = velocity.y;
        let hit = false;

        if (x - radius < bounds.minX) {
            x = bounds.minX + radius;
            vx = Math.abs(vx);
            hit = true;
        } else if (x + radius > bounds.maxX) {
            x = bounds.maxX - radius;
            vx = -Math.abs(vx);
            hit = true;
        }

        if (y - radius < bounds.minY) {
            y = bounds.minY + radius;
            vy = Math.abs(vy);
            hit = true;
        } else if (y + radius > bounds.maxY) {
            y = bounds.maxY - radius;
            vy = -Math.abs(vy);
            hit = true;
        }

        if (!hit) {
            return identity(object);
        }

        const newPosition = new NumberVector2D([x, y]);
        const newVelocity = new NumberVector2D([vx, vy]);

        object.initialState = {
            ...object.state,
            position: newPosition,
            velocity: newVelocity
        };

        return {
            clock: () => context?.clock?.cloneFresh() ?? object.clock,
            position: () => newPosition,
            velocity: () => newVelocity,
            acceleration: () => object.acceleration
        };
    }
}
