import * as path from "path";
import * as http from "http";
import { Server as IoServer, Socket } from "socket.io";
import { ISpaceTimeEpidemicsRecord, ISpaceTimeRecord } from "@epidemics/engine";
import { interval } from "rxjs";
import { EphemeralStorageService } from "../storage";
import { ComputationEvent, IComputationProgressEvent } from "../simulators/common/computation-event";
import { forkEpidemicsProcess$ } from "../simulators/epidemics/epidemics-precompute";
import { ResourceCreated } from "../storage/common/resource";
import { ClientsService } from "../clients/clients.service";
import { generateGraph } from "../python-connectors";
import { config } from "../config";

const constants = {
    MAX_CONCURRENT_COMPUTATIONS: config.computation.maxConcurrent,
    MAX_PER_CLIENT_COMPUTATIONS: config.computation.maxPerClient,
    MAX_FAILED_ATTEMPTS: config.computation.maxFailedAttempts,
    CLEAR_ATTEMPTS_INTERVAL: config.computation.clearAttemptsIntervalMs,
}

export interface ISocketConfig {
    port: number,
    dependencies: [EphemeralStorageService, ClientsService]
}

export interface FailedAttempts {
    count: number;
    firstAttemptTime: number
}

export interface PerClientComputations {
    onGoing: number;
    failedAttempts: FailedAttempts;
}

export interface Computations {
    total: number;
    perClient: { [client: string]: PerClientComputations};
}

export class SocketService {
    // WebSocket server
    private socketServer: IoServer;
    
    private sockets: Socket[] = [];
    
    private ephemeralStorage: EphemeralStorageService;
    
    private clientsManager: ClientsService;

    private computations: Computations = {
        total: 0,
        perClient: {}
    }

    constructor(private socketConfig: ISocketConfig) {
        this.cleanupClientData();
        const [ephemeralStorage, clientsManager] = socketConfig.dependencies;
        this.ephemeralStorage = ephemeralStorage;
        this.clientsManager = clientsManager;
    }

    init(): void {
        const httpServer = http.createServer();
        this.socketServer = new IoServer(httpServer, {
            cors: {
                origin: true,
                credentials: true,
                allowedHeaders: ['Content-Type', 'Authorization'],
                methods: ["GET", "POST"]
            },
            cookie: true
        });

        this.socketServer.on("connection", this.onClientConnection.bind(this));

        const port = this.socketConfig.port;
        httpServer.listen(port, () => console.log(`[Socket] Server listening at ${port}`));
    }

    onClientConnection(socket: Socket): void {
        const clientIp = socket.handshake.address;
        if (this.clientsManager.isBanned(socket.handshake.address)) {
            console.warn(`[Server] [Connection] Client ${clientIp} attempted to connect but is banned.`);
            socket.emit("connectionEvent", {
                connected: false,
                reason: "You are banned for a while."
            });
            socket.disconnect();
            return;
        }

        console.log(`[Server] [Connection] Client ${clientIp} connected with socket ID ${socket.id}.`);

        socket.on("disconnect", this.onSocketDisconnect.bind(this, socket));
        socket.on("computationRequest", this.onSocketRequestComputation.bind(this, socket));

        this.sockets.push(socket);
    }

    onSocketDisconnect(socket: Socket, reason: string): void {
        console.log(`[Socket] [Disconnection] Client ${socket.id} disconnected: ${reason ? `${reason}.` : "unknown reason."}`);
        this.sockets = this.sockets.filter(sckt => sckt.id !== socket.id);
    }

    async onSocketRequestComputation(socket: Socket, data): Promise<void> {
        const clientIp = socket.handshake.address;
        console.log(`[Socket] [Computation] Client ${clientIp} requested a computation.`);

        if (!this.computations.perClient[clientIp]) {
            this.computations.perClient[clientIp] = {
                onGoing: 0,
                failedAttempts: {
                    count: 0,
                    firstAttemptTime: null
                },
            };
        }

        const perClientComputations = this.computations.perClient[clientIp];
        const failedAttempts = perClientComputations.failedAttempts;
        if (failedAttempts.count >= constants.MAX_FAILED_ATTEMPTS) {
            console.log(`[Socket] [Computation] Client ${clientIp} requested too many computations.`);
            socket.emit("computationRequestEvent", {
                computing: false,
                reason: "You've made too many computation requests. You'll be banned for a while."
            });
            this.clientsManager.banClient(clientIp);
            // Find all sockets that have this client IP and disconnect them
            const targets = this.sockets.filter(socket => socket.handshake.address === clientIp);
            targets.forEach(socket => {
                socket.disconnect();
            });
            return;
        }


        if (this.computations.total >= constants.MAX_CONCURRENT_COMPUTATIONS) {
            console.warn(`[Socket] [Computation] Refused: too many overall computations.`);
            socket.emit("computationProgressEvent", {
                type: ComputationEvent.NotStarted
            });
            if (failedAttempts.count === 0) {
                failedAttempts.firstAttemptTime = Date.now();
            }
            failedAttempts.count += 1;
            socket.emit("computationRequestEvent", {
                computing: false,
                reason: `Too many people are computing at the moment. Please wait (failed attempts: ${failedAttempts.count}/${constants.MAX_FAILED_ATTEMPTS}).`
            });
            return;
        }
        
        if (perClientComputations.onGoing >= constants.MAX_PER_CLIENT_COMPUTATIONS) {
            console.warn(`[Socket] [Computation] Refused: too many computations for ${socket.id}.`);
            perClientComputations.failedAttempts.count += 1;
            socket.emit("computationProgressEvent", {
                type: ComputationEvent.NotStarted
            });
            socket.emit("computationRequestEvent", {
                computing: false,
                reason: `You reached the per-client computation limit (${perClientComputations.onGoing}/${constants.MAX_PER_CLIENT_COMPUTATIONS}). Please wait (failed attempts: ${failedAttempts.count}/${constants.MAX_FAILED_ATTEMPTS}).`
            });
            return;
        }

        this.computations.total += 1;
        socket.emit("computationRequestEvent", {
            computing: true,
            reason: "This may take a while."
        });

        console.log(`[Socket] [Computation] Starting with options: ${JSON.stringify(data)}.`);
        perClientComputations.onGoing += 1;

        let released = false;
        const releaseComputation = () => {
            if (released) return;
            released = true;
            perClientComputations.onGoing -= 1;
            this.computations.total -= 1;
        };

        forkEpidemicsProcess$(data).subscribe({
            next: async (computationEvent: IComputationProgressEvent<ISpaceTimeEpidemicsRecord>) => {
                if (computationEvent.type === ComputationEvent.Progressing) {
                    socket.emit("computationProgressEvent", computationEvent);
                }

                if (computationEvent.type === ComputationEvent.Complete) {
                    const payload = computationEvent.payload;

                    let resource: ResourceCreated;
                    try {
                        resource = await this.ephemeralStorage.createResource(JSON.stringify(payload), "application/json");
                    } catch (err) {
                        console.error(err);
                        releaseComputation();
                        return;
                    }

                    if (!resource.created) {
                        socket.emit("computationProgressEvent", {
                            type: ComputationEvent.Failed
                        });
                        releaseComputation();
                        return;
                    }

                    let graphUuid: string | null = null;
                    try {
                        const graphResource = this.ephemeralStorage.createDelegatedResource("image/png");
                        const graphPath = path.join(this.ephemeralStorage.storageLocation, graphResource.resource.uuid);
                        const isGraphGenerated = await generateGraph(graphPath, computationEvent.payload.epidemics);
                        if (isGraphGenerated) {
                            graphUuid = graphResource.resource.uuid;
                        }
                    } catch (err) {
                        console.error("[Socket] [Computation] Failed to create a graph: ", err);
                    }

                    const resourceComputedEvent: IComputationProgressEvent<ResourceCreated & { graphUuid?: string }> = {
                        type: ComputationEvent.Complete,
                        payload: {
                            ...resource,
                            graphUuid: graphUuid ?? undefined
                        }
                    };

                    socket.emit("computationProgressEvent", resourceComputedEvent);
                    releaseComputation();
                }
            },
            error: (err) => {
                console.error("[Socket] [Computation] Process error:", err);
                socket.emit("computationProgressEvent", {
                    type: ComputationEvent.Failed
                });
                releaseComputation();
            },
            complete: () => {
                // Ensure counters are released even if Complete event was never received
                releaseComputation();
            }
        });
    }

    private cleanupClientData() {
        // Refresh the clients computation attempts periodically
        interval(constants.CLEAR_ATTEMPTS_INTERVAL).subscribe(() => {
            for (const clientId in this.computations.perClient) {
                if (!this.computations.perClient.hasOwnProperty(clientId)) {
                    continue;
                }

                const clientData = this.computations.perClient[clientId];
                if (!clientData.failedAttempts) {
                    continue;
                }

                clientData.failedAttempts = {
                    count: 0,
                    firstAttemptTime: null
                }
            }
        });
    }
}
