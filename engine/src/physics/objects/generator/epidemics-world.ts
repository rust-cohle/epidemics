import { Line2D } from '../../../mathematics/line';
import { Point2D } from '../../../mathematics/point';
import { NumberVector2D } from '../../../mathematics/vector';
import { EpidemicsLaw } from '../../laws/epidemics-law';
import { GravityLaw2D } from '../../laws/gravity-law';
import { LineRebound2D } from '../../laws/line-rebound-law';
import { IEpidemicsSnapshot, SpaceTimeTwoDimensions } from "../../space-time/space-time";
import { TwoDimensionsSpace } from '../../space/two-dimensions-space';
import { numberToMeters } from '../../units/conversion';
import { PersonEpidemicsState } from '../abstract-physical-object';
import { generateRandomPerson } from './random-person';
import { WorldConfig } from './world-config';

export interface EpidemicsWorldConfig extends WorldConfig {
    width: number;
    height: number;
    numberOfPersons: number;
    transmissionProbability?: number;
    interactionRadius?: number;
    initialContagiousRatio?: number;
    incubationIterations?: number;
    recoveryIterations?: number;
    mortalityProbability?: number;
}

export function generateEpidemicsWorld(config: EpidemicsWorldConfig): SpaceTimeTwoDimensions {
    const initialEpidemicsSnapshot: IEpidemicsSnapshot = {
        counts: {
            "N": 0,
            "D": 0,
            "Im": 0,
            "C": 0,
            "In": 0,
        }
    };

    // Deterministic initial contagious count (at least 1 when the ratio is > 0).
    // Independent per-person rolls can yield ZERO contagious persons, which
    // makes the whole simulation flat (nobody ever gets infected). Pick a
    // random subset of exactly round(n * ratio) persons instead. The decision
    // is passed into the generator so it lands in initialState (world objects
    // are cloned from initialState).
    const initialRatio = config.initialContagiousRatio ?? 0.1;
    const contagiousCount = initialRatio > 0
        ? Math.min(config.numberOfPersons, Math.max(1, Math.round(config.numberOfPersons * initialRatio)))
        : 0;
    const shuffled = Array.from({ length: config.numberOfPersons }, (_, i) => i);
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const contagiousIds = new Set(shuffled.slice(0, contagiousCount));

    const persons = new Array(config.numberOfPersons)
        .fill(null)
        .map((obj, i) => {
            const person = generateRandomPerson({
                id: String(i),
                worldSize: {
                    width: config.width,
                    height: config.height,
                },
                contagious: contagiousIds.has(i)
            });

            if (person.epidemicsState === PersonEpidemicsState.Normal) {
                initialEpidemicsSnapshot.counts.N += 1;
            } else if (person.epidemicsState === PersonEpidemicsState.Contagious) {
                initialEpidemicsSnapshot.counts.C += 1;
            }

            return person;
        });

    const world = new SpaceTimeTwoDimensions({
        space: new TwoDimensionsSpace([
            config.width,
            config.height
        ]),
        laws: [
            new GravityLaw2D(0),
            // Bottom
            new LineRebound2D(
                new Line2D(
                    new Point2D([0, 0]),
                    new NumberVector2D([1, 0])
                )
            ),
            // Right
            new LineRebound2D(
                new Line2D(
                    new Point2D([numberToMeters(config.width), 0]),
                    new NumberVector2D([0, 1])
                )
            ),
            // Left
            new LineRebound2D(
                new Line2D(
                    new Point2D([0, 0]),
                    new NumberVector2D([0, -1])
                )
            ),
            // Top
            new LineRebound2D(
                new Line2D(
                    new Point2D([0, numberToMeters(config.height)]),
                    new NumberVector2D([-1, 0])
                )
            ),
            new EpidemicsLaw({
                interactionRadius: config.interactionRadius ?? 0.1,
                transmissionProbability: config.transmissionProbability ?? 0.2,
                incubationIterations: config.incubationIterations ?? 50,
                recoveryIterations: config.recoveryIterations ?? 200,
                mortalityProbability: config.mortalityProbability ?? 0.05
            })
        ],
        objects: [
            ...persons
        ],
    });

    world.epidemicsSnapshot = initialEpidemicsSnapshot;

    return world;
}