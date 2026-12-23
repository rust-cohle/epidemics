import { AbstractPhysicalObject, PersonEpidemicsState, PhysicalObjectType } from "../objects/abstract-physical-object";
import { Person } from "../objects/person";
import { NumberVector2D } from "../../mathematics/vector";
import { AbstractPhysicalContext, AbstractPhysicalLaw, PhysicalLawType, PhysicalObjectFormulas } from "./abstract-physical-law";
import { identity } from "./utils";

export interface EpidemicsLawConfig {
    interactionRadius: number;
    transmissionProbability: number;
    incubationIterations: number;
    recoveryIterations: number;
    mortalityProbability: number;
}

const DEFAULT_EPIDEMICS_CONFIG: EpidemicsLawConfig = {
    interactionRadius: 0.1,
    transmissionProbability: 0.2,
    incubationIterations: 50,
    recoveryIterations: 200,
    mortalityProbability: 0.05
}

export class EpidemicsLaw extends AbstractPhysicalLaw {
    private epidemicsConfig: EpidemicsLawConfig;

    constructor(_config: Partial<EpidemicsLawConfig> = {}) {
        super({
            type: PhysicalLawType.Epidemics
        });

        this.epidemicsConfig = { ...DEFAULT_EPIDEMICS_CONFIG, ..._config };
    }

    apply(object: AbstractPhysicalObject, context?: AbstractPhysicalContext): void {
        super.apply(object, context);
    }

    formulas(object: AbstractPhysicalObject, context: AbstractPhysicalContext): PhysicalObjectFormulas {
        if (object.type !== PhysicalObjectType.Person) {
            return identity(object);
        }

        const person = object as Person;

        // Ensure epidemics state exists
        if (!person.epidemics) {
            person.epidemics = {
                epidemicsState: PersonEpidemicsState.Normal,
                previousEpidemicsState: PersonEpidemicsState.Normal,
                timeSinceStateChange: 0
            };
        }

        // Increment time since last state change
        person.epidemics = {
            ...person.epidemics,
            timeSinceStateChange: person.epidemics.timeSinceStateChange + 1
        };

        switch (person.epidemicsState) {
            case PersonEpidemicsState.Dead: {
                // Terminal state: dead persons stop moving entirely. Gravity
                // recomputes position analytically from initialState each tick,
                // so the position captured at death must be pinned here (this
                // law is applied last, overriding movement from other laws).
                const frozen = person.epidemics.deathPosition;
                return {
                    clock: () => person.clock,
                    position: () => frozen ? new NumberVector2D(frozen) : person.position,
                    velocity: () => new NumberVector2D([0, 0]),
                    acceleration: () => new NumberVector2D([0, 0])
                };
            }

            case PersonEpidemicsState.Normal:
                this.handleNormalPerson(person, context);
                return identity(person);

            case PersonEpidemicsState.Infected:
                this.handleInfectedPerson(person);
                return identity(person);

            case PersonEpidemicsState.Contagious:
                this.handleContagiousPerson(person);
                return identity(person);

            case PersonEpidemicsState.Immunized:
                // Terminal state for now (could add waning immunity later)
                return identity(person);

            default:
                return identity(person);
        }
    }

    /**
     * Normal (susceptible) person: check for exposure to contagious persons.
     * On exposure, transitions to Infected (not directly to Contagious).
     */
    private handleNormalPerson(person: Person, context: AbstractPhysicalContext): void {
        const interactingPersons = context.interactingObjects
            .filter(obj => {
                if (obj.type !== PhysicalObjectType.Person) return false;
                const other = obj as Person;
                if (other.isDead) return false;

                const distance = person.position.asPoint().distanceFrom(other.position.asPoint());
                if (distance > this.epidemicsConfig.interactionRadius) return false;

                return other.isContagious;
            });

        const numberOfContagiousInteracting = interactingPersons.length;
        if (numberOfContagiousInteracting === 0) return;

        const transmission = this.epidemicsConfig.transmissionProbability;
        const contaminatedProb = 1 - Math.pow(1 - transmission, numberOfContagiousInteracting);
        const actual = Math.random();

        if (actual > contaminatedProb) return;

        // Transition: Normal → Infected
        this.transitionState(person, PersonEpidemicsState.Infected);
    }

    /**
     * Infected (exposed) person: transitions to Contagious after incubation period.
     */
    private handleInfectedPerson(person: Person): void {
        if (person.epidemics.timeSinceStateChange >= this.epidemicsConfig.incubationIterations) {
            this.transitionState(person, PersonEpidemicsState.Contagious);
        }
    }

    /**
     * Contagious (infectious) person: transitions to Immunized or Dead after recovery period.
     */
    private handleContagiousPerson(person: Person): void {
        if (person.epidemics.timeSinceStateChange < this.epidemicsConfig.recoveryIterations) {
            return;
        }

        // Recovery period elapsed — roll for mortality
        if (Math.random() < this.epidemicsConfig.mortalityProbability) {
            this.transitionState(person, PersonEpidemicsState.Dead);
        } else {
            this.transitionState(person, PersonEpidemicsState.Immunized);
        }
    }

    /**
     * Helper to transition a person's epidemics state, tracking previous state and resetting timer.
     */
    private transitionState(person: Person, newState: PersonEpidemicsState): void {
        // Spread the existing epidemics object so engine-internal fields
        // (deathPosition, zone membership, travel state) survive transitions.
        person.epidemics = {
            ...person.epidemics,
            previousEpidemicsState: person.epidemicsState,
            epidemicsState: newState,
            timeSinceStateChange: 0,
            ...(newState === PersonEpidemicsState.Dead
                ? { deathPosition: [person.position.x, person.position.y] as [number, number] }
                : {})
        };
    }
}
