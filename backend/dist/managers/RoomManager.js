"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RoomManager = exports.InMemoryRoomRepository = void 0;
const Participant_js_1 = require("../models/Participant.js");
const Room_js_1 = require("../models/Room.js");
const idGenerator_js_1 = require("../utils/idGenerator.js");
class InMemoryRoomRepository {
    store = new Map();
    get(roomId) {
        return this.store.get(roomId);
    }
    set(roomId, room) {
        this.store.set(roomId, room);
    }
    delete(roomId) {
        return this.store.delete(roomId);
    }
    values() {
        return this.store.values();
    }
    size() {
        return this.store.size;
    }
}
exports.InMemoryRoomRepository = InMemoryRoomRepository;
class RoomManager {
    repository;
    constructor(repository = new InMemoryRoomRepository()) {
        this.repository = repository;
    }
    createRoom(params) {
        let roomId = (0, idGenerator_js_1.generateRoomId)();
        while (this.repository.get(roomId)) {
            roomId = (0, idGenerator_js_1.generateRoomId)();
        }
        const room = new Room_js_1.Room({
            roomId,
            videoId: params.videoId,
            title: params.title,
            settings: params.settings,
        });
        const host = new Participant_js_1.Participant({
            id: (0, idGenerator_js_1.generateId)('usr'),
            socketId: params.hostSocketId,
            username: params.hostUsername,
            role: 'host',
        });
        room.addParticipant(host);
        this.repository.set(roomId, room);
        return { room, host };
    }
    getRoom(roomId) {
        return this.repository.get(roomId.trim().toUpperCase());
    }
    joinRoom(params) {
        const room = this.getRoom(params.roomId);
        if (!room) {
            return { ok: false, error: 'Room not found. Please check the room code and try again.' };
        }
        if (params.participantId) {
            const existing = room.getParticipant(params.participantId);
            if (existing) {
                existing.setSocketId(params.socketId);
                existing.username = params.username;
                return { ok: true, status: 'joined', room, participant: existing, reconnected: true };
            }
        }
        if (room.settings.requireJoinApproval && room.participants.size > 0) {
            const participantId = params.participantId || (0, idGenerator_js_1.generateId)('usr');
            const request = {
                id: (0, idGenerator_js_1.generateId)('req'),
                participantId,
                socketId: params.socketId,
                username: params.username,
                type: 'join',
                requestedAt: Date.now(),
            };
            room.addPendingRequest(request);
            return { ok: true, status: 'pending', room, request };
        }
        const assignedRole = room.participants.size === 0 ? 'host' : room.settings.defaultJoinRole;
        const participant = new Participant_js_1.Participant({
            id: (0, idGenerator_js_1.generateId)('usr'),
            socketId: params.socketId,
            username: params.username,
            role: assignedRole,
        });
        room.addParticipant(participant);
        return { ok: true, status: 'joined', room, participant, reconnected: false };
    }
    leaveBySocketId(roomId, socketId) {
        const room = this.getRoom(roomId);
        if (!room) {
            return null;
        }
        const removedPendingRequest = room.removePendingRequestsBySocketId(socketId);
        const removedParticipant = room.removeParticipantBySocketId(socketId);
        let promotedHost = null;
        if (removedParticipant) {
            promotedHost = room.autoPromoteHostIfNeeded();
        }
        let roomDeleted = false;
        if (room.isEmpty()) {
            this.repository.delete(room.roomId);
            roomDeleted = true;
        }
        return {
            room,
            removedParticipant,
            removedPendingRequest,
            promotedHost,
            roomDeleted,
        };
    }
    cleanupEmptyRooms() {
        const toDelete = [];
        for (const room of this.repository.values()) {
            if (room.isEmpty()) {
                toDelete.push(room.roomId);
            }
        }
        for (const roomId of toDelete) {
            this.repository.delete(roomId);
        }
        return toDelete.length;
    }
    listRoomSummaries() {
        const summaries = [];
        for (const room of this.repository.values()) {
            summaries.push(room.toSummaryDTO());
        }
        return summaries;
    }
    getRoomCount() {
        return this.repository.size();
    }
}
exports.RoomManager = RoomManager;
//# sourceMappingURL=RoomManager.js.map