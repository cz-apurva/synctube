"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Room = void 0;
const ROLE_PRIORITY = {
    host: 0,
    moderator: 1,
    participant: 2,
    viewer: 3,
};
const MAX_CHAT_HISTORY = 200;
class Room {
    roomId;
    title;
    videoId;
    playState;
    currentTime;
    lastUpdatedAt;
    participants;
    pendingRequests;
    chatMessages;
    settings;
    createdAt;
    constructor(params) {
        this.roomId = params.roomId;
        this.title = params.title?.trim() || `Watch Party ${params.roomId}`;
        this.videoId = params.videoId;
        this.playState = 'paused';
        this.currentTime = 0;
        this.lastUpdatedAt = Date.now();
        this.participants = new Map();
        this.pendingRequests = [];
        this.chatMessages = [];
        this.settings = {
            requireJoinApproval: params.settings?.requireJoinApproval ?? false,
            defaultJoinRole: params.settings?.defaultJoinRole ?? 'viewer',
        };
        this.createdAt = params.createdAt ?? Date.now();
    }
    addParticipant(participant) {
        this.participants.set(participant.id, participant);
    }
    removeParticipant(participantId) {
        const existing = this.participants.get(participantId) ?? null;
        if (existing) {
            this.participants.delete(participantId);
            this.pendingRequests = this.pendingRequests.filter((req) => req.participantId !== participantId);
        }
        return existing;
    }
    removeParticipantBySocketId(socketId) {
        const participant = this.getParticipantBySocketId(socketId);
        if (!participant) {
            return null;
        }
        return this.removeParticipant(participant.id);
    }
    getParticipant(participantId) {
        return this.participants.get(participantId);
    }
    getParticipantBySocketId(socketId) {
        for (const participant of this.participants.values()) {
            if (participant.socketId === socketId) {
                return participant;
            }
        }
        return undefined;
    }
    getHost() {
        for (const participant of this.participants.values()) {
            if (participant.isHost()) {
                return participant;
            }
        }
        return undefined;
    }
    getSortedParticipants() {
        return Array.from(this.participants.values())
            .sort((a, b) => {
            const rankDiff = ROLE_PRIORITY[a.role] - ROLE_PRIORITY[b.role];
            if (rankDiff !== 0) {
                return rankDiff;
            }
            return a.joinedAt - b.joinedAt;
        })
            .map((p) => p.toJSON());
    }
    isEmpty() {
        return this.participants.size === 0;
    }
    assignRole(actorId, targetId, newRole) {
        const actor = this.participants.get(actorId);
        const target = this.participants.get(targetId);
        if (!actor || !target) {
            return { ok: false, error: 'Participant not found in room.' };
        }
        if (!actor.canAssignRole(target, newRole)) {
            return { ok: false, error: 'Insufficient permissions to change this participant role.' };
        }
        target.setRole(newRole);
        if (newRole !== 'viewer') {
            // Clear any redundant control upgrade requests when promoted.
            this.pendingRequests = this.pendingRequests.filter((req) => !(req.participantId === target.id && req.type === 'control'));
        }
        return { ok: true, target };
    }
    transferHost(actorId, targetId) {
        const actor = this.participants.get(actorId);
        const target = this.participants.get(targetId);
        if (!actor || !target) {
            return { ok: false, error: 'Participant not found in room.' };
        }
        if (!actor.isHost()) {
            return { ok: false, error: 'Only the host can transfer host ownership.' };
        }
        if (actor.id === target.id) {
            return { ok: false, error: 'You are already the host.' };
        }
        actor.setRole('moderator');
        target.setRole('host');
        this.pendingRequests = this.pendingRequests.filter((req) => !(req.participantId === target.id && req.type === 'control'));
        return { ok: true, previousHost: actor, newHost: target };
    }
    /**
     * Ensures an active non-empty room always has a host when the previous host disconnects.
     */
    autoPromoteHostIfNeeded() {
        if (this.participants.size === 0 || this.getHost()) {
            return null;
        }
        const candidates = Array.from(this.participants.values()).sort((a, b) => {
            const rankDiff = ROLE_PRIORITY[a.role] - ROLE_PRIORITY[b.role];
            if (rankDiff !== 0) {
                return rankDiff;
            }
            return a.joinedAt - b.joinedAt;
        });
        const nextHost = candidates[0];
        if (!nextHost) {
            return null;
        }
        nextHost.setRole('host');
        this.pendingRequests = this.pendingRequests.filter((req) => !(req.participantId === nextHost.id && req.type === 'control'));
        return nextHost;
    }
    /**
     * Computes current playback position accounting for elapsed time while playing.
     */
    getEffectiveTime(now = Date.now()) {
        if (this.playState === 'playing') {
            const elapsedSeconds = Math.max(0, (now - this.lastUpdatedAt) / 1000);
            return Number((this.currentTime + elapsedSeconds).toFixed(3));
        }
        return Number(this.currentTime.toFixed(3));
    }
    updateVideoState(params) {
        const now = Date.now();
        if (params.videoId !== undefined && params.videoId !== this.videoId) {
            this.videoId = params.videoId;
            this.currentTime = params.currentTime !== undefined ? Math.max(0, params.currentTime) : 0;
            this.playState = params.playState ?? 'paused';
            this.lastUpdatedAt = now;
        }
        else {
            if (params.currentTime !== undefined && Number.isFinite(params.currentTime)) {
                this.currentTime = Math.max(0, params.currentTime);
            }
            else {
                this.currentTime = this.getEffectiveTime(now);
            }
            if (params.playState !== undefined) {
                this.playState = params.playState;
            }
            this.lastUpdatedAt = now;
        }
        return this.getSyncState(params.updatedBy, now);
    }
    getSyncState(updatedBy, now = Date.now()) {
        return {
            roomId: this.roomId,
            videoId: this.videoId,
            playState: this.playState,
            currentTime: this.getEffectiveTime(now),
            lastUpdatedAt: this.lastUpdatedAt,
            serverTime: now,
            updatedBy,
        };
    }
    addPendingRequest(request) {
        const exists = this.pendingRequests.some((req) => req.participantId === request.participantId && req.type === request.type);
        if (!exists) {
            this.pendingRequests.push(request);
        }
    }
    hasPendingRequest(participantId, type) {
        return this.pendingRequests.some((req) => req.participantId === participantId && req.type === type);
    }
    getPendingRequest(requestId) {
        return this.pendingRequests.find((req) => req.id === requestId);
    }
    removePendingRequest(requestId) {
        const idx = this.pendingRequests.findIndex((req) => req.id === requestId);
        if (idx === -1) {
            return null;
        }
        const [removed] = this.pendingRequests.splice(idx, 1);
        return removed;
    }
    removePendingRequestsBySocketId(socketId) {
        const before = this.pendingRequests.length;
        this.pendingRequests = this.pendingRequests.filter((req) => req.socketId !== socketId);
        return this.pendingRequests.length !== before;
    }
    addChatMessage(message) {
        this.chatMessages.push(message);
        if (this.chatMessages.length > MAX_CHAT_HISTORY) {
            this.chatMessages.splice(0, this.chatMessages.length - MAX_CHAT_HISTORY);
        }
        return message;
    }
    updateSettings(partial) {
        if (typeof partial.requireJoinApproval === 'boolean') {
            this.settings.requireJoinApproval = partial.requireJoinApproval;
        }
        if (partial.defaultJoinRole === 'viewer' || partial.defaultJoinRole === 'participant') {
            this.settings.defaultJoinRole = partial.defaultJoinRole;
        }
        return { ...this.settings };
    }
    broadcast(io, event, ...args) {
        io.to(this.roomId).emit(event, ...args);
    }
    toStateDTO(now = Date.now()) {
        return {
            roomId: this.roomId,
            title: this.title,
            videoId: this.videoId,
            playState: this.playState,
            currentTime: this.getEffectiveTime(now),
            lastUpdatedAt: this.lastUpdatedAt,
            serverTime: now,
            settings: { ...this.settings },
            participants: this.getSortedParticipants(),
            pendingRequests: [...this.pendingRequests],
            chatMessages: [...this.chatMessages],
        };
    }
    toSummaryDTO() {
        return {
            roomId: this.roomId,
            title: this.title,
            videoId: this.videoId,
            playState: this.playState,
            participantCount: this.participants.size,
            requireJoinApproval: this.settings.requireJoinApproval,
            createdAt: this.createdAt,
        };
    }
}
exports.Room = Room;
//# sourceMappingURL=Room.js.map