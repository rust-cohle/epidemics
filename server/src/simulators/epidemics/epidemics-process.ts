import { EpidemicsWorldConfig, generateEpidemicsWorld, IEpidemicsSnapshot, ISpaceTimeRecord, ISpaceTimeEpidemicsRecord, ISpaceTimeSnapshot } from "@epidemics/engine";
import { Observable } from "rxjs";
import { IPrecomputeConfig } from "../../common/precompute-config";
import { ComputationEvent, IComputationProgressEvent } from "../common/computation-event";

process.on("message", (message: { config: IPrecomputeConfig & EpidemicsWorldConfig }) => {
    epidemicsComputation$(message.config)
        .subscribe((computationEvent: IComputationProgressEvent<ISpaceTimeRecord>) => {
            process.send(computationEvent, () => {
                if ([ComputationEvent.Complete].includes(computationEvent.type)) {
                    process.exit();
                }
            });
        });
});

export function epidemicsComputation$(config: IPrecomputeConfig & EpidemicsWorldConfig): Observable<IComputationProgressEvent<ISpaceTimeRecord>> {
    return new Observable((observer) => {
        const world = generateEpidemicsWorld({
            width: config.width || 1000,
            height: config.height || 1000,
            numberOfPersons: config.numberOfPersons || 100,
            transmissionProbability: config.transmissionProbability,
            interactionRadius: config.interactionRadius,
            initialContagiousRatio: config.initialContagiousRatio,
            incubationIterations: config.incubationIterations,
            recoveryIterations: config.recoveryIterations,
            mortalityProbability: config.mortalityProbability,
            zoneCols: config.zoneCols,
            zoneRows: config.zoneRows,
            travelProbability: config.travelProbability,
            travelStayIterations: config.travelStayIterations,
        });

        observer.next({
            type: ComputationEvent.Start
        });

        const unitInMs = config.unitInMs || 1000;
        const durationInMillis = config.duration * unitInMs;
        const duration = config.duration;
        const fps = config.fps;
        const fpms = fps / 1000;
        const numberOfFrames = fpms * durationInMillis;
        const interval = durationInMillis / numberOfFrames;

        const snapshots: ISpaceTimeSnapshot[] = [];
        let time = 0;
        world.start(time);

        const computationStart = Date.now();
        let computationTime = computationStart;

        const EMIT_PROGRESS_EVERY_FRAMES = 10;
        const epidemicsSnapshots: IEpidemicsSnapshot[] = [];
        let emittedEpidemicsCount = 0;

        // Capture initial snapshot
        world.updateEpidemicsSnapshot();
        epidemicsSnapshots.push({ counts: { ...world.epidemicsSnapshot.counts } });

        for (let i = 0; i < numberOfFrames; i++) {
            time += interval;
            world.tick(time);
            snapshots.push(world.snapshot);

            // Update epidemics snapshot every frame
            world.updateEpidemicsSnapshot();
            epidemicsSnapshots.push({ counts: { ...world.epidemicsSnapshot.counts } });

            // Emit progress periodically
            if (i > 0 && i % EMIT_PROGRESS_EVERY_FRAMES === 0) {
                computationTime = Date.now();

                const elapsed = computationTime - computationStart;

                // Send only the snapshots produced since the last emit (delta),
                // so progress traffic stays O(n) instead of O(n^2) on long runs.
                const newEpidemics = epidemicsSnapshots.slice(emittedEpidemicsCount);
                emittedEpidemicsCount = epidemicsSnapshots.length;

                observer.next({
                    type: ComputationEvent.Progressing,
                    progress: {
                        frames: {
                            computed: i,
                            remaining: numberOfFrames - i,
                            total: numberOfFrames
                        },
                        progression: {
                            percent: Math.round((i / numberOfFrames) * 100),
                            etaInMs: ((numberOfFrames - i) * elapsed) / i
                        },
                        epidemics: newEpidemics.map(s => ({ counts: { ...s.counts } }))
                    }
                });
            }
        }

        const record: ISpaceTimeEpidemicsRecord = {
            metadata: {
                fps,
                fpms,
                duration,
                unitInMs
            },
            snapshots,
            epidemics: epidemicsSnapshots
        };

        observer.next({
            type: ComputationEvent.Complete,
            payload: record
        });
        observer.complete();
    });
}