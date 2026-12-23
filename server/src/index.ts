import { ClientsService } from "./clients/clients.service";
import { config } from "./config";
import { ApiService } from "./io/api.service";
import { SocketService } from "./io/io.service";
import { EphemeralStorageService } from "./storage";

const ephemeralStorage = new EphemeralStorageService({
    constants: {
        CHECK_CLEAN_RESOURCES: config.storage.checkCleanIntervalMs,
        MAX_RESOURCE_LIFESPAN: config.storage.maxResourceLifespanMs,
    },
    location: config.storage.location,
});

const clients = new ClientsService({
    constants: {
        CHECK_UNBAN_USERS_INTERVAL: config.clients.checkUnbanIntervalMs,
        BAN_DURATION: config.clients.banDurationMs,
    },
});

const socketService = new SocketService({
    port: config.server.socketPort,
    dependencies: [ephemeralStorage, clients],
});
socketService.init();

const apiService = new ApiService({
    port: config.server.apiPort,
    dependencies: [ephemeralStorage, clients],
});
apiService.init();
