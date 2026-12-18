"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createWatchPartyServer = createWatchPartyServer;
const node_http_1 = __importDefault(require("node:http"));
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const socket_io_1 = require("socket.io");
const SocketHandler_js_1 = require("./handlers/SocketHandler.js");
const RoomManager_js_1 = require("./managers/RoomManager.js");
function createWatchPartyServer(allowedOrigin) {
    const app = (0, express_1.default)();
    const corsOrigin = allowedOrigin ?? (process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*');
    app.use((0, cors_1.default)({
        origin: corsOrigin,
        methods: ['GET', 'POST'],
    }));
    app.use(express_1.default.json());
    const roomManager = new RoomManager_js_1.RoomManager();
    app.get('/api/health', (_req, res) => {
        res.json({
            status: 'ok',
            uptimeSeconds: Math.floor(process.uptime()),
            activeRooms: roomManager.getRoomCount(),
            timestamp: Date.now(),
        });
    });
    app.get('/api/rooms/:roomId', (req, res) => {
        const room = roomManager.getRoom(req.params.roomId);
        if (!room) {
            res.status(404).json({ error: 'Room not found' });
            return;
        }
        res.json(room.toSummaryDTO());
    });
    const httpServer = node_http_1.default.createServer(app);
    const io = new socket_io_1.Server(httpServer, {
        cors: {
            origin: corsOrigin,
            methods: ['GET', 'POST'],
        },
    });
    const socketHandler = new SocketHandler_js_1.SocketHandler(io, roomManager);
    socketHandler.register();
    return { app, httpServer, io, roomManager };
}
if (require.main === module) {
    const port = Number(process.env.PORT) || 4000;
    const { httpServer } = createWatchPartyServer();
    httpServer.listen(port, () => {
        console.log(`[WatchParty Backend] Listening on http://localhost:${port}`);
    });
}
//# sourceMappingURL=server.js.map