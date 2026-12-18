import type { Server } from 'socket.io';
import { Participant } from './Participant.js';
import {
  ApprovalRequestDTO,
  ApprovalRequestType,
  ChatMessageDTO,
  ClientToServerEvents,
  ParticipantDTO,
  PlayState,
  Role,
  RoomSettings,
  RoomStateDTO,
  RoomSummaryDTO,
  ServerToClientEvents,
  SocketData,
  VideoSyncState,
} from './types.js';

const ROLE_PRIORITY: Record<Role, number> = {
  host: 0,
  moderator: 1,
  participant: 2,
  viewer: 3,
};

const MAX_CHAT_HISTORY = 200;

export class Room {
  public readonly roomId: string;
  public title: string;
  public videoId: string;
  public playState: PlayState;
  public currentTime: number;
  public lastUpdatedAt: number;
  public readonly participants: Map<string, Participant>;
  public pendingRequests: ApprovalRequestDTO[];
  public chatMessages: ChatMessageDTO[];
  public settings: RoomSettings;
  public readonly createdAt: number;

  constructor(params: {
    roomId: string;
    videoId: string;
    title?: string;
    settings?: Partial<RoomSettings>;
    createdAt?: number;
  }) {
    this.roomId = params.roomId;
    this.title = params.title?.trim() || `Watch Party ${params.roomId}`;
    this.videoId = params.videoId;
    this.playState = 'paused';
    this.currentTime = 0;
    this.lastUpdatedAt = Date.now();
    this.participants = new Map<string, Participant>();
    this.pendingRequests = [];
    this.chatMessages = [];
    this.settings = {
      requireJoinApproval: params.settings?.requireJoinApproval ?? false,
      defaultJoinRole: params.settings?.defaultJoinRole ?? 'viewer',
    };
    this.createdAt = params.createdAt ?? Date.now();
  }

  public addParticipant(participant: Participant): void {
    this.participants.set(participant.id, participant);
  }

  public removeParticipant(participantId: string): Participant | null {
    const existing = this.participants.get(participantId) ?? null;
    if (existing) {
      this.participants.delete(participantId);
      this.pendingRequests = this.pendingRequests.filter(
        (req) => req.participantId !== participantId,
      );
    }
    return existing;
  }

  public removeParticipantBySocketId(socketId: string): Participant | null {
    const participant = this.getParticipantBySocketId(socketId);
    if (!participant) {
      return null;
    }
    return this.removeParticipant(participant.id);
  }

  public getParticipant(participantId: string): Participant | undefined {
    return this.participants.get(participantId);
  }

  public getParticipantBySocketId(socketId: string): Participant | undefined {
    for (const participant of this.participants.values()) {
      if (participant.socketId === socketId) {
        return participant;
      }
    }
    return undefined;
  }

  public getHost(): Participant | undefined {
    for (const participant of this.participants.values()) {
      if (participant.isHost()) {
        return participant;
      }
    }
    return undefined;
  }

  public getSortedParticipants(): ParticipantDTO[] {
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

  public isEmpty(): boolean {
    return this.participants.size === 0;
  }

  public assignRole(
    actorId: string,
    targetId: string,
    newRole: Exclude<Role, 'host'>,
  ): { ok: true; target: Participant } | { ok: false; error: string } {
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
      this.pendingRequests = this.pendingRequests.filter(
        (req) => !(req.participantId === target.id && req.type === 'control'),
      );
    }

    return { ok: true, target };
  }

  public transferHost(
    actorId: string,
    targetId: string,
  ): { ok: true; previousHost: Participant; newHost: Participant } | { ok: false; error: string } {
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

    this.pendingRequests = this.pendingRequests.filter(
      (req) => !(req.participantId === target.id && req.type === 'control'),
    );

    return { ok: true, previousHost: actor, newHost: target };
  }

  /**
   * Ensures an active non-empty room always has a host when the previous host disconnects.
   */
  public autoPromoteHostIfNeeded(): Participant | null {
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
    this.pendingRequests = this.pendingRequests.filter(
      (req) => !(req.participantId === nextHost.id && req.type === 'control'),
    );
    return nextHost;
  }

  /**
   * Computes current playback position accounting for elapsed time while playing.
   */
  public getEffectiveTime(now = Date.now()): number {
    if (this.playState === 'playing') {
      const elapsedSeconds = Math.max(0, (now - this.lastUpdatedAt) / 1000);
      return Number((this.currentTime + elapsedSeconds).toFixed(3));
    }
    return Number(this.currentTime.toFixed(3));
  }

  public updateVideoState(params: {
    playState?: PlayState;
    currentTime?: number;
    videoId?: string;
    updatedBy?: string;
  }): VideoSyncState {
    const now = Date.now();

    if (params.videoId !== undefined && params.videoId !== this.videoId) {
      this.videoId = params.videoId;
      this.currentTime = params.currentTime !== undefined ? Math.max(0, params.currentTime) : 0;
      this.playState = params.playState ?? 'paused';
      this.lastUpdatedAt = now;
    } else {
      if (params.currentTime !== undefined && Number.isFinite(params.currentTime)) {
        this.currentTime = Math.max(0, params.currentTime);
      } else {
        this.currentTime = this.getEffectiveTime(now);
      }

      if (params.playState !== undefined) {
        this.playState = params.playState;
      }

      this.lastUpdatedAt = now;
    }

    return this.getSyncState(params.updatedBy, now);
  }

  public getSyncState(updatedBy?: string, now = Date.now()): VideoSyncState {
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

  public addPendingRequest(request: ApprovalRequestDTO): void {
    const exists = this.pendingRequests.some(
      (req) => req.participantId === request.participantId && req.type === request.type,
    );
    if (!exists) {
      this.pendingRequests.push(request);
    }
  }

  public hasPendingRequest(participantId: string, type: ApprovalRequestType): boolean {
    return this.pendingRequests.some(
      (req) => req.participantId === participantId && req.type === type,
    );
  }

  public getPendingRequest(requestId: string): ApprovalRequestDTO | undefined {
    return this.pendingRequests.find((req) => req.id === requestId);
  }

  public removePendingRequest(requestId: string): ApprovalRequestDTO | null {
    const idx = this.pendingRequests.findIndex((req) => req.id === requestId);
    if (idx === -1) {
      return null;
    }
    const [removed] = this.pendingRequests.splice(idx, 1);
    return removed;
  }

  public removePendingRequestsBySocketId(socketId: string): boolean {
    const before = this.pendingRequests.length;
    this.pendingRequests = this.pendingRequests.filter((req) => req.socketId !== socketId);
    return this.pendingRequests.length !== before;
  }

  public addChatMessage(message: ChatMessageDTO): ChatMessageDTO {
    this.chatMessages.push(message);
    if (this.chatMessages.length > MAX_CHAT_HISTORY) {
      this.chatMessages.splice(0, this.chatMessages.length - MAX_CHAT_HISTORY);
    }
    return message;
  }

  public updateSettings(partial: Partial<RoomSettings>): RoomSettings {
    if (typeof partial.requireJoinApproval === 'boolean') {
      this.settings.requireJoinApproval = partial.requireJoinApproval;
    }
    if (partial.defaultJoinRole === 'viewer' || partial.defaultJoinRole === 'participant') {
      this.settings.defaultJoinRole = partial.defaultJoinRole;
    }
    return { ...this.settings };
  }

  public broadcast<E extends keyof ServerToClientEvents>(
    io: Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void {
    io.to(this.roomId).emit(event, ...args);
  }

  public toStateDTO(now = Date.now()): RoomStateDTO {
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

  public toSummaryDTO(): RoomSummaryDTO {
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
