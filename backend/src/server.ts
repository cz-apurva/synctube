import http from 'node:http';
import cors from 'cors';
import express, { Request, Response } from 'express';
import { Server } from 'socket.io';
import { SocketHandler } from './handlers/SocketHandler.js';
import { RoomManager } from './managers/RoomManager.js';
import {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
} from './models/types.js';

export interface WatchPartyServer {
  app: express.Express;
  httpServer: http.Server;
  io: Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
  roomManager: RoomManager;
}

export function createWatchPartyServer(allowedOrigin?: string | string[]): WatchPartyServer {
  const app = express();
  const corsOrigin =
    allowedOrigin ?? (process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*');

  app.use(
    cors({
      origin: corsOrigin,
      methods: ['GET', 'POST'],
    }),
  );
  app.use(express.json());

  const roomManager = new RoomManager();

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      uptimeSeconds: Math.floor(process.uptime()),
      activeRooms: roomManager.getRoomCount(),
      timestamp: Date.now(),
    });
  });

  app.get('/api/rooms/:roomId', (req: Request, res: Response) => {
    const room = roomManager.getRoom(req.params.roomId);
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    res.json(room.toSummaryDTO());
  });

  const httpServer = http.createServer(app);
  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
  >(httpServer, {
    cors: {
      origin: corsOrigin,
      methods: ['GET', 'POST'],
    },
  });

  const socketHandler = new SocketHandler(io, roomManager);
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
