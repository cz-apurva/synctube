import { Participant } from '../models/Participant.js';
import { Room } from '../models/Room.js';
import { ApprovalRequestDTO, RoomSettings, RoomSummaryDTO } from '../models/types.js';
import { generateId, generateRoomId } from '../utils/idGenerator.js';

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

export class InMemoryRoomRepository implements IRoomRepository {
  private readonly store = new Map<string, Room>();

  public get(roomId: string): Room | undefined {
    return this.store.get(roomId);
  }

  public set(roomId: string, room: Room): void {
    this.store.set(roomId, room);
  }

  public delete(roomId: string): boolean {
    return this.store.delete(roomId);
  }

  public values(): IterableIterator<Room> {
    return this.store.values();
  }

  public size(): number {
    return this.store.size;
  }
}

export type JoinRoomResult =
  | { ok: false; error: string }
  | { ok: true; status: 'joined'; room: Room; participant: Participant; reconnected: boolean }
  | { ok: true; status: 'pending'; room: Room; request: ApprovalRequestDTO };

export interface LeaveRoomResult {
  room: Room;
  removedParticipant: Participant | null;
  removedPendingRequest: boolean;
  promotedHost: Participant | null;
  roomDeleted: boolean;
}

export class RoomManager {
  private readonly repository: IRoomRepository;

  constructor(repository: IRoomRepository = new InMemoryRoomRepository()) {
    this.repository = repository;
  }

  public createRoom(params: {
    videoId: string;
    hostSocketId: string;
    hostUsername: string;
    title?: string;
    settings?: Partial<RoomSettings>;
  }): { room: Room; host: Participant } {
    let roomId = generateRoomId();
    while (this.repository.get(roomId)) {
      roomId = generateRoomId();
    }

    const room = new Room({
      roomId,
      videoId: params.videoId,
      title: params.title,
      settings: params.settings,
    });

    const host = new Participant({
      id: generateId('usr'),
      socketId: params.hostSocketId,
      username: params.hostUsername,
      role: 'host',
    });

    room.addParticipant(host);
    this.repository.set(roomId, room);

    return { room, host };
  }

  public getRoom(roomId: string): Room | undefined {
    return this.repository.get(roomId.trim().toUpperCase());
  }

  public joinRoom(params: {
    roomId: string;
    socketId: string;
    username: string;
    participantId?: string;
  }): JoinRoomResult {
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
      const participantId = params.participantId || generateId('usr');
      const request: ApprovalRequestDTO = {
        id: generateId('req'),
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
    const participant = new Participant({
      id: generateId('usr'),
      socketId: params.socketId,
      username: params.username,
      role: assignedRole,
    });

    room.addParticipant(participant);
    return { ok: true, status: 'joined', room, participant, reconnected: false };
  }

  public leaveBySocketId(roomId: string, socketId: string): LeaveRoomResult | null {
    const room = this.getRoom(roomId);
    if (!room) {
      return null;
    }

    const removedPendingRequest = room.removePendingRequestsBySocketId(socketId);
    const removedParticipant = room.removeParticipantBySocketId(socketId);

    let promotedHost: Participant | null = null;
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

  public cleanupEmptyRooms(): number {
    const toDelete: string[] = [];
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

  public listRoomSummaries(): RoomSummaryDTO[] {
    const summaries: RoomSummaryDTO[] = [];
    for (const room of this.repository.values()) {
      summaries.push(room.toSummaryDTO());
    }
    return summaries;
  }

  public getRoomCount(): number {
    return this.repository.size();
  }
}
