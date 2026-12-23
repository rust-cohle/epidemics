import { ISpaceTimeEpidemicsRecord } from "@epidemics/engine";
import * as child_process from "child_process";
import * as path from "path";
import { Observable } from "rxjs";
import { IPrecomputeConfig } from "../../common/precompute-config";
import { IComputationProgressEvent } from "../common/computation-event";

export function forkEpidemicsProcess$(config: IPrecomputeConfig): Observable<IComputationProgressEvent<ISpaceTimeEpidemicsRecord>> {
    return new Observable((observer) => {
        const processPath = path.resolve(__dirname, "epidemics-process.js");
        const computeProcess = child_process.fork(processPath);

        computeProcess.send({ config });

        computeProcess.on("message", (message) => {
            observer.next(message as IComputationProgressEvent<ISpaceTimeEpidemicsRecord>);
        });

        computeProcess.on("error", (err) => {
            observer.error(err);
        });

        computeProcess.on("exit", (code) => {
            if (code !== 0 && code !== null) {
                observer.error(new Error(`Computation process exited with code ${code}`));
            } else {
                observer.complete();
            }
        });

        // Teardown: kill the child process if the subscriber unsubscribes
        return () => {
            if (!computeProcess.killed) {
                computeProcess.kill();
            }
        };
    });
}
