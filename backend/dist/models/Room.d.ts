import type { Server } from 'socket.io';
import { Participant } from './Participant.js';
import { ApprovalRequestDTO, ApprovalRequestType, ChatMessageDTO, ClientToServerEvents, ParticipantDTO, PlayState, Role, RoomSettings, RoomStateDTO, RoomSummaryDTO, ServerToClientEvents, SocketData, VideoSyncState } from './types.js';
export declare class Room {
    readonly roomId: string;
    title: string;
    videoId: string;
    playState: PlayState;
    currentTime: number;
    lastUpdatedAt: number;
    readonly participants: Map<string, Participant>;
    pendingRequests: ApprovalRequestDTO[];
    chatMessages: ChatMessageDTO[];
    settings: RoomSettings;
    readonly createdAt: number;
    constructor(params: {
        roomId: string;
        videoId: string;
        title?: string;
        settings?: Partial<RoomSettings>;
        createdAt?: number;
    });
    addParticipant(participant: Participant): void;
    removeParticipant(participantId: string): Participant | null;
    removeParticipantBySocketId(socketId: string): Participant | null;
    getParticipant(participantId: string): Participant | undefined;
    getParticipantBySocketId(socketId: string): Participant | undefined;
    getHost(): Participant | undefined;
    getSortedParticipants(): ParticipantDTO[];
    isEmpty(): boolean;
    assignRole(actorId: string, targetId: string, newRole: Exclude<Role, 'host'>): {
        ok: true;
        target: Participant;
    } | {
        ok: false;
        error: string;
    };
    transferHost(actorId: string, targetId: string): {
        ok: true;
        previousHost: Participant;
        newHost: Participant;
    } | {
        ok: false;
        error: string;
    };
    /**
     * Ensures an active non-empty room always has a host when the previous host disconnects.
     */
    autoPromoteHostIfNeeded(): Participant | null;
    /**
     * Computes current playback position accounting for elapsed time while playing.
     */
    getEffectiveTime(now?: number): number;
    updateVideoState(params: {
        playState?: PlayState;
        currentTime?: number;
        videoId?: string;
        updatedBy?: string;
    }): VideoSyncState;
    getSyncState(updatedBy?: string, now?: number): VideoSyncState;
    addPendingRequest(request: ApprovalRequestDTO): void;
    hasPendingRequest(participantId: string, type: ApprovalRequestType): boolean;
    getPendingRequest(requestId: string): ApprovalRequestDTO | undefined;
    removePendingRequest(requestId: string): ApprovalRequestDTO | null;
    removePendingRequestsBySocketId(socketId: string): boolean;
    addChatMessage(message: ChatMessageDTO): ChatMessageDTO;
    updateSettings(partial: Partial<RoomSettings>): RoomSettings;
    broadcast<E extends keyof ServerToClientEvents>(io: Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>, event: E, ...args: Parameters<ServerToClientEvents[E]>): void;
    toStateDTO(now?: number): RoomStateDTO;
    toSummaryDTO(): RoomSummaryDTO;
}
