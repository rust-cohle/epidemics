import { IEpidemicsSnapshot } from "@epidemics/engine";

export enum ComputationEvent {
    Start = "Start",
    Progressing = "Progressing",
    Complete = "Complete",
    NotStarted = "NotStarted",
    Failed = "Failed"
}

export interface IComputationProgress {
    frames?: {
        computed: number;
        remaining: number;
        total: number;
    };
    progression?: {
        percent: number;
        etaInMs: number;
    },
    /**
     * Epidemics snapshots produced since the previous progress event (delta).
     * Consumers accumulate them to rebuild the full history.
     */
    epidemics: IEpidemicsSnapshot[]
}

export interface IComputationProgressEvent<T> {
    type: ComputationEvent;
    payload?: T,
    progress?: IComputationProgress
}