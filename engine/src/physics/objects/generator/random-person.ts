import { getRandomNumber } from "../../../mathematics/random";
import { NumberVector2D } from "../../../mathematics/vector";
import { numberToMeters, numberToPixels } from "../../units/conversion";
import { PersonEpidemicsState } from "../abstract-physical-object";
import { Person } from "../person";

interface PersonConfig {
    id: string;
    radius?: number,
    worldSize: {
        width: number,
        height: number
    }
    contagiousRatio?: number;
    /** Explicit contagious decision; overrides the ratio roll. Lands in initialState so clones keep it. */
    contagious?: boolean;
    /** Metapopulation home zone; lands in initialState so clones keep it. */
    homeZone?: number;
    /** Optional placement bounds in meters (e.g. home zone walls); overrides worldSize placement. */
    positionBoundsMeters?: { minX: number; maxX: number; minY: number; maxY: number };
}

export function generateRandomPerson(config: PersonConfig): Person {
    config.radius = config.radius || 0.05;

    let randomPosition: NumberVector2D;
    if (config.positionBoundsMeters) {
        const bounds = config.positionBoundsMeters;
        const margin = config.radius;
        const spanX = Math.max(0.001, (bounds.maxX - bounds.minX) - 2 * margin);
        const spanY = Math.max(0.001, (bounds.maxY - bounds.minY) - 2 * margin);
        randomPosition = new NumberVector2D([
            bounds.minX + margin + Math.random() * spanX,
            bounds.minY + margin + Math.random() * spanY
        ]);
    } else {
        const randomPositionPx = new NumberVector2D([
            getRandomNumber(0, config.worldSize.width),
            getRandomNumber(0, config.worldSize.height)
        ]);
        randomPosition = new NumberVector2D(randomPositionPx.value.map(n => numberToMeters(n)));
    }

    const randomAngle = 2 * Math.random() * Math.PI;
    const randomVelocity = new NumberVector2D([1, 1]).rotate(randomAngle);

    const contagious = config.contagious ?? (Math.random() < (config.contagiousRatio ?? 0.1));

    return new Person({
        id: config.id,
        constants: {
            radius: config.radius
        },
        initialState: {
            clock: null,
            position: randomPosition,
            velocity: randomVelocity,
            acceleration: new NumberVector2D([0, 0]),
            epidemics: {
                epidemicsState: contagious ? PersonEpidemicsState.Contagious : PersonEpidemicsState.Normal,
                previousEpidemicsState: PersonEpidemicsState.Normal,
                timeSinceStateChange: 0,
                ...(config.homeZone !== undefined
                    ? { homeZone: config.homeZone, currentZone: config.homeZone }
                    : {})
            }
        }
    });
}