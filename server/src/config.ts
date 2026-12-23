import * as path from "path";
import { config as dotenvConfig } from "dotenv";

dotenvConfig();

const rootDir = __dirname;

export const config = {
    server: {
        socketPort: parseInt(process.env.SOCKET_PORT || "3333", 10),
        apiPort: parseInt(process.env.API_PORT || "3334", 10),
    },
    storage: {
        location: process.env.STORAGE_LOCATION
            ? path.resolve(process.env.STORAGE_LOCATION)
            : path.resolve(rootDir, "../resources/storage"),
        checkCleanIntervalMs: parseInt(process.env.STORAGE_CLEAN_INTERVAL_MS || "5000", 10),
        maxResourceLifespanMs: parseInt(process.env.STORAGE_MAX_LIFESPAN_MS || "120000", 10),
    },
    clients: {
        checkUnbanIntervalMs: parseInt(process.env.CLIENTS_CHECK_UNBAN_INTERVAL_MS || "60000", 10),
        banDurationMs: parseInt(process.env.CLIENTS_BAN_DURATION_MS || "3600000", 10),
    },
    computation: {
        maxConcurrent: parseInt(process.env.MAX_CONCURRENT_COMPUTATIONS || "4", 10),
        maxPerClient: parseInt(process.env.MAX_PER_CLIENT_COMPUTATIONS || "1", 10),
        maxFailedAttempts: parseInt(process.env.MAX_FAILED_ATTEMPTS || "5", 10),
        clearAttemptsIntervalMs: parseInt(process.env.CLEAR_ATTEMPTS_INTERVAL_MS || "60000", 10),
    },
    python: {
        bin: process.env.PYTHON_BIN || "uv",
        binArgs: process.env.PYTHON_BIN_ARGS ? process.env.PYTHON_BIN_ARGS.split(" ") : ["run", "python"],
        scriptsRoot: process.env.PY_SCRIPTS_ROOT
            ? path.resolve(process.env.PY_SCRIPTS_ROOT)
            : path.resolve(rootDir, "../python"),
        timeoutMs: parseInt(process.env.PYTHON_TIMEOUT_MS || "30000", 10),
    },
    resources: {
        root: process.env.RESOURCES_ROOT
            ? path.resolve(process.env.RESOURCES_ROOT)
            : path.resolve(rootDir, "../resources"),
        get scenariosRoot() {
            return path.join(this.root, "scenarios");
        },
    },
} as const;
