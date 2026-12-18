import http from 'node:http';
import express from 'express';
import { Server } from 'socket.io';
import { RoomManager } from './managers/RoomManager';
import { ClientToServerEvents, ServerToClientEvents, SocketData } from './models/types';
export interface WatchPartyServer {
    app: express.Express;
    httpServer: http.Server;
    io: Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
    roomManager: RoomManager;
}
export declare function createWatchPartyServer(allowedOrigin?: string | string[]): WatchPartyServer;
