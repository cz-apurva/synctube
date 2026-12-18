"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Participant = void 0;
class Participant {
    id;
    socketId;
    username;
    role;
    joinedAt;
    constructor(params) {
        this.id = params.id;
        this.socketId = params.socketId;
        this.username = params.username;
        this.role = params.role;
        this.joinedAt = params.joinedAt ?? Date.now();
    }
    setSocketId(socketId) {
        this.socketId = socketId;
    }
    setRole(role) {
        this.role = role;
    }
    isHost() {
        return this.role === 'host';
    }
    isModeratorOrHost() {
        return this.role === 'host' || this.role === 'moderator';
    }
    canControlPlayback() {
        return (this.role === 'host' ||
            this.role === 'moderator' ||
            this.role === 'participant');
    }
    canApproveRequests() {
        return this.role === 'host' || this.role === 'moderator';
    }
    canManageRoles() {
        return this.role === 'host';
    }
    canAssignRole(target, newRole) {
        if (this.id === target.id || target.isHost()) {
            return false;
        }
        if (this.isHost()) {
            return true;
        }
        if (this.role === 'moderator') {
            // Moderators can toggle viewers <-> participants, but cannot promote/demote moderators.
            return (target.role !== 'moderator' &&
                (newRole === 'participant' || newRole === 'viewer'));
        }
        return false;
    }
    canKick(target) {
        if (this.id === target.id || target.isHost()) {
            return false;
        }
        if (this.isHost()) {
            return true;
        }
        if (this.role === 'moderator') {
            return target.role === 'participant' || target.role === 'viewer';
        }
        return false;
    }
    toJSON() {
        return {
            id: this.id,
            socketId: this.socketId,
            username: this.username,
            role: this.role,
            joinedAt: this.joinedAt,
        };
    }
}
exports.Participant = Participant;
//# sourceMappingURL=Participant.js.map