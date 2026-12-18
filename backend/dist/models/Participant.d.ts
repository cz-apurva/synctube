import { ParticipantDTO, Role } from './types.js';
export declare class Participant {
    readonly id: string;
    socketId: string;
    username: string;
    role: Role;
    readonly joinedAt: number;
    constructor(params: {
        id: string;
        socketId: string;
        username: string;
        role: Role;
        joinedAt?: number;
    });
    setSocketId(socketId: string): void;
    setRole(role: Role): void;
    isHost(): boolean;
    isModeratorOrHost(): boolean;
    canControlPlayback(): boolean;
    canApproveRequests(): boolean;
    canManageRoles(): boolean;
    canAssignRole(target: Participant, newRole: Exclude<Role, 'host'>): boolean;
    canKick(target: Participant): boolean;
    toJSON(): ParticipantDTO;
}
