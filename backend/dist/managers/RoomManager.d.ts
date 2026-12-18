import { Participant } from '../models/Participant.js';
import { Room } from '../models/Room.js';
import { ApprovalRequestDTO, RoomSettings, RoomSummaryDTO } from '../models/types.js';
/**
 * Repository abstraction so the in-memory Map store can be swapped
 * for Redis/PostgreSQL persistence with minimal changes.
 */
export interface IRoomRepository {
    get(roomId: string): Room | undefined;
    set(roomId: string, room: Room): void;
    delete(roomId: string): boolean;
    values(): IterableIterator<Room>;
    size(): number;
}
export declare class InMemoryRoomRepository implements IRoomRepository {
    private readonly store;
    get(roomId: string): Room | undefined;
    set(roomId: string, room: Room): void;
    delete(roomId: string): boolean;
    values(): IterableIterator<Room>;
    size(): number;
}
export type JoinRoomResult = {
    ok: false;
    error: string;
} | {
    ok: true;
    status: 'joined';
    room: Room;
    participant: Participant;
    reconnected: boolean;
} | {
    ok: true;
    status: 'pending';
    room: Room;
    request: ApprovalRequestDTO;
};
export interface LeaveRoomResult {
    room: Room;
    removedParticipant: Participant | null;
    removedPendingRequest: boolean;
    promotedHost: Participant | null;
    roomDeleted: boolean;
}
export declare class RoomManager {
    private readonly repository;
    constructor(repository?: IRoomRepository);
    createRoom(params: {
        videoId: string;
        hostSocketId: string;
        hostUsername: string;
        title?: string;
        settings?: Partial<RoomSettings>;
    }): {
        room: Room;
        host: Participant;
    };
    getRoom(roomId: string): Room | undefined;
    joinRoom(params: {
        roomId: string;
        socketId: string;
        username: string;
        participantId?: string;
    }): JoinRoomResult;
    leaveBySocketId(roomId: string, socketId: string): LeaveRoomResult | null;
    cleanupEmptyRooms(): number;
    listRoomSummaries(): RoomSummaryDTO[];
    getRoomCount(): number;
}
