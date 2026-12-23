import * as child_process from "child_process";
import * as path from "path";
import { IEpidemicsSnapshot } from "@epidemics/engine";
import { PY_SCRIPTS_ROOT, PYTHON_TIMEOUT_MS, PYTHON_BIN, PYTHON_BIN_ARGS } from "./python-scripts-root";

const GENERATE_GRAPH_PY = path.join(PY_SCRIPTS_ROOT, "main.py");

export function generateGraph(resourcePath: string, data: IEpidemicsSnapshot[]): Promise<boolean> {
    return new Promise((resolve) => {
        const pyProcess = child_process.spawn(PYTHON_BIN, [...PYTHON_BIN_ARGS, GENERATE_GRAPH_PY, resourcePath], {
            cwd: PY_SCRIPTS_ROOT,
            stdio: ["pipe", "pipe", "pipe"],
        });

        const timeout = setTimeout(() => {
            pyProcess.kill("SIGTERM");
            console.error("[Python] Graph generation timed out.");
            resolve(false);
        }, PYTHON_TIMEOUT_MS);

        let stderrOutput = "";

        pyProcess.stdout.on("data", (data: Buffer) => {
            console.log("[Python]", data.toString().trim());
        });

        pyProcess.stderr.on("data", (data: Buffer) => {
            stderrOutput += data.toString();
        });

        pyProcess.on("error", (err) => {
            clearTimeout(timeout);
            console.error("[Python] Failed to spawn process:", err);
            resolve(false);
        });

        pyProcess.on("close", (code) => {
            clearTimeout(timeout);
            if (code === 0) {
                resolve(true);
            } else {
                console.error(`[Python] Process exited with code ${code}. stderr: ${stderrOutput}`);
                resolve(false);
            }
        });

        // Write JSON data to stdin
        pyProcess.stdin.write(JSON.stringify(data));
        pyProcess.stdin.end();
    });
}
