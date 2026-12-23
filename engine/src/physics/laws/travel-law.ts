import { NumberVector2D } from "../../mathematics/vector";
import { AbstractPhysicalObject, PhysicalObjectType, PhysicalObjectEpidemics } from "../objects/abstract-physical-object";
import { Person } from "../objects/person";
import { AbstractPhysicalContext, AbstractPhysicalLaw, PhysicalLawType, PhysicalObjectFormulas } from "./abstract-physical-law";
import { identity } from "./utils";
import { ZoneGrid, randomOtherZone, randomPointInZone } from "./zones";

export interface TravelLawConfig {
    grid: ZoneGrid;
    /** Per-tick probability that a confined person starts a trip to another zone. */
    travelProbability: number;
    /** Average ticks spent visiting the target zone before returning home. */
    stayIterations: number;
}

/**
 * Metapopulation travel: confined persons occasionally walk to another zone,
 * stay there for a while, then walk back home. While outbound or returning,
 * zone confinement is lifted so the person can cross boundaries; transmission
 * still applies everywhere, so travelers can spark outbreaks in visited zones.
 *
 * Trips walk in a straight line toward a random waypoint inside the target
 * zone (gravity is zero, so velocity is constant). Arrival is detected when
 * the waypoint falls behind the direction of motion, which is robust to
 * per-tick displacement size and to crossing intermediate zones.
 */
export class TravelLaw extends AbstractPhysicalLaw {
    private grid: ZoneGrid;
    private travelProbability: number;
    private stayIterations: number;

    constructor(config: TravelLawConfig) {
        super({ type: PhysicalLawType.Travel });
        this.grid = config.grid;
        this.travelProbability = config.travelProbability;
        this.stayIterations = config.stayIterations;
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

        const phase = epidemics.travelPhase;

        if (phase === "outbound" || phase === "return") {
            return this.handleTraveling(person, object, epidemics, phase);
        }

        if (phase === "staying") {
            return this.handleStaying(person, object, epidemics, context);
        }

        // Confined at home (or visiting): roll for a new trip.
        if (Math.random() >= this.travelProbability) {
            return identity(object);
        }

        const currentZone = epidemics.currentZone ?? epidemics.homeZone;
        const targetZone = randomOtherZone(this.grid, currentZone);
        if (targetZone < 0) {
            return identity(object);
        }

        return this.startTrip(person, object, epidemics, targetZone, "outbound", context);
    }

    private handleTraveling(person: Person, object: AbstractPhysicalObject,
        epidemics: PhysicalObjectEpidemics, phase: "outbound" | "return"): PhysicalObjectFormulas {
        const waypoint = new NumberVector2D([epidemics.travelWaypointX ?? 0, epidemics.travelWaypointY ?? 0]);
        const velocity = object.velocity;

        // Arrived when the waypoint is no longer ahead of the motion (or when
        // there is no motion left to make progress).
        const arrived = velocity.isNull() || waypoint.subtract(object.position).dot(velocity) <= 0;
        if (!arrived) {
            return identity(object);
        }

        if (phase === "outbound") {
            person.epidemics = {
                ...epidemics,
                currentZone: epidemics.travelTargetZone,
                travelPhase: "staying",
                travelTimer: Math.max(1, Math.round(this.stayIterations * (0.5 + Math.random()))),
                travelTargetZone: undefined,
                travelWaypointX: undefined,
                travelWaypointY: undefined
            };
        } else {
            person.epidemics = {
                ...epidemics,
                currentZone: epidemics.homeZone,
                travelPhase: undefined,
                travelTargetZone: undefined,
                travelWaypointX: undefined,
                travelWaypointY: undefined,
                travelTimer: undefined
            };
        }

        return identity(object);
    }

    private handleStaying(person: Person, object: AbstractPhysicalObject,
        epidemics: PhysicalObjectEpidemics, context: AbstractPhysicalContext): PhysicalObjectFormulas {
        const timer = (epidemics.travelTimer ?? 0) - 1;
        if (timer > 0) {
            person.epidemics = { ...epidemics, travelTimer: timer };
            return identity(object);
        }

        // Visit is over: walk back home.
        return this.startTrip(person, object, epidemics, epidemics.homeZone ?? 0, "return", context);
    }

    /**
     * Redirects the person toward a random waypoint inside the target zone,
     * preserving their speed. Pins initialState and resets the clock so
     * GravityLaw2D resumes the analytical trajectory along the new heading.
     */
    private startTrip(person: Person, object: AbstractPhysicalObject, epidemics: PhysicalObjectEpidemics,
        targetZone: number, phase: "outbound" | "return", context: AbstractPhysicalContext): PhysicalObjectFormulas {
        const margin = object.radius * 2;
        const [waypointX, waypointY] = randomPointInZone(this.grid, targetZone, margin);
        const waypoint = new NumberVector2D([waypointX, waypointY]);

        let direction = waypoint.subtract(object.position);
        if (direction.norm() < 1e-9) {
            // Degenerate: already on the waypoint. Nudge toward the zone center.
            direction = new NumberVector2D([1, 0]);
        }

        const speed = object.velocity.norm() || 1;
        const newVelocity = direction.normalize().scale(speed);
        const newPosition = object.position.clone();

        person.epidemics = {
            ...epidemics,
            travelPhase: phase,
            travelTargetZone: targetZone,
            travelWaypointX: waypointX,
            travelWaypointY: waypointY,
            travelTimer: undefined
        };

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
