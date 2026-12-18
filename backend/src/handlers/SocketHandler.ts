import type { Server, Socket } from 'socket.io';
import { RoomManager } from '../managers/RoomManager.js';
import { Participant } from '../models/Participant.js';
import { Room } from '../models/Room.js';
import {
  ActionResponse,
  ApprovalRequestDTO,
  ChatMessageDTO,
  ClientToServerEvents,
  ReactionDTO,
  ServerToClientEvents,
  SocketData,
} from '../models/types.js';
import { generateId } from '../utils/idGenerator.js';
import { extractYouTubeVideoId } from '../utils/youtube.js';

type TypedIO = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const ALLOWED_REACTIONS = new Set(['🔥', '😂', '❤️', '👏', '😮', '🎉', '👍', '🍿']);

export class SocketHandler {
  private readonly io: TypedIO;
  private readonly roomManager: RoomManager;

  constructor(io: TypedIO, roomManager: RoomManager) {
    this.io = io;
    this.roomManager = roomManager;
  }

  public register(): void {
    this.io.on('connection', (socket) => {
      this.bindSocketEvents(socket);
    });
  }

  private bindSocketEvents(socket: TypedSocket): void {
    socket.on('room:create', (payload, callback) => this.handleCreateRoom(socket, payload, callback));
    socket.on('room:join', (payload, callback) => this.handleJoinRoom(socket, payload, callback));
    socket.on('room:leave', (payload) => this.handleLeaveRoom(socket, payload));
    socket.on('room:sync_request', (payload, callback) =>
      this.handleSyncRequest(socket, payload, callback),
    );
    socket.on('room:update_settings', (payload, callback) =>
      this.handleUpdateSettings(socket, payload, callback),
    );

    socket.on('video:play', (payload, callback) =>
      this.handlePlaybackChange(socket, payload, 'playing', callback),
    );
    socket.on('video:pause', (payload, callback) =>
      this.handlePlaybackChange(socket, payload, 'paused', callback),
    );
    socket.on('video:seek', (payload, callback) =>
      this.handleSeek(socket, payload, callback),
    );
    socket.on('video:change', (payload, callback) =>
      this.handleChangeVideo(socket, payload, callback),
    );

    socket.on('chat:send', (payload, callback) => this.handleChatSend(socket, payload, callback));
    socket.on('reaction:send', (payload, callback) =>
      this.handleReactionSend(socket, payload, callback),
    );

    socket.on('role:assign', (payload, callback) => this.handleAssignRole(socket, payload, callback));
    socket.on('role:transfer_host', (payload, callback) =>
      this.handleTransferHost(socket, payload, callback),
    );
    socket.on('participant:kick', (payload, callback) =>
      this.handleKickParticipant(socket, payload, callback),
    );

    socket.on('request:control', (payload, callback) =>
      this.handleRequestControl(socket, payload, callback),
    );
    socket.on('request:resolve', (payload, callback) =>
      this.handleResolveRequest(socket, payload, callback),
    );

    socket.on('disconnect', () => this.handleDisconnect(socket));
  }

  private respond<T>(
    callback: ((res: ActionResponse<T>) => void) | undefined,
    socket: TypedSocket,
    res: ActionResponse<T>,
  ): void {
    if (callback) {
      callback(res);
    } else if (!res.ok && res.error) {
      socket.emit('error:message', { message: res.error });
    }
  }

  private sanitizeUsername(raw: string): string {
    return raw.trim().replace(/\s+/g, ' ').slice(0, 30);
  }

  private createSystemMessage(text: string): ChatMessageDTO {
    return {
      id: generateId('msg'),
      senderId: 'system',
      senderName: 'System',
      senderRole: 'system',
      text,
      timestamp: Date.now(),
      isSystem: true,
    };
  }

  private emitSystemMessage(room: Room, text: string): void {
    const msg = room.addChatMessage(this.createSystemMessage(text));
    room.broadcast(this.io, 'chat:message', msg);
  }

  private getAuthorizedMember(
    socket: TypedSocket,
    roomId: string,
  ): { ok: true; room: Room; participant: Participant } | { ok: false; error: string } {
    const room = this.roomManager.getRoom(roomId);
    if (!room) {
      return { ok: false, error: 'Room does not exist.' };
    }

    const participant = room.getParticipantBySocketId(socket.id);
    if (!participant || socket.data.roomId !== room.roomId) {
      return { ok: false, error: 'You are not an active member of this room.' };
    }

    return { ok: true, room, participant };
  }

  private cleanupExistingMembership(socket: TypedSocket): void {
    const prevRoomId = socket.data.roomId || socket.data.pendingRoomId;
    if (!prevRoomId) {
      return;
    }

    const leaveResult = this.roomManager.leaveBySocketId(prevRoomId, socket.id);
    socket.leave(prevRoomId);
    socket.data.roomId = undefined;
    socket.data.participantId = undefined;
    socket.data.pendingRoomId = undefined;

    if (leaveResult && !leaveResult.roomDeleted) {
      const { room, removedParticipant, removedPendingRequest, promotedHost } = leaveResult;
      if (removedParticipant) {
        room.broadcast(this.io, 'participants:updated', room.getSortedParticipants());
        this.emitSystemMessage(room, `${removedParticipant.username} left the watch party.`);
      }
      if (removedPendingRequest || removedParticipant) {
        room.broadcast(this.io, 'requests:updated', room.pendingRequests);
      }
      if (promotedHost) {
        this.emitSystemMessage(
          room,
          `${promotedHost.username} was automatically promoted to Host.`,
        );
      }
    }
  }

  private handleCreateRoom(
    socket: TypedSocket,
    payload: Parameters<ClientToServerEvents['room:create']>[0],
    callback?: Parameters<ClientToServerEvents['room:create']>[1],
  ): void {
    const username = this.sanitizeUsername(payload?.username ?? '');
    if (username.length < 1) {
      this.respond(callback, socket, { ok: false, error: 'Please enter a valid display name.' });
      return;
    }

    const videoId = extractYouTubeVideoId(payload?.videoUrlOrId ?? '');
    if (!videoId) {
      this.respond(callback, socket, {
        ok: false,
        error: 'Invalid YouTube URL or Video ID. Please provide a valid YouTube link.',
      });
      return;
    }

    this.cleanupExistingMembership(socket);

    const { room, host } = this.roomManager.createRoom({
      videoId,
      hostSocketId: socket.id,
      hostUsername: username,
      title: payload?.title?.trim().slice(0, 80),
      settings: {
        requireJoinApproval: Boolean(payload?.requireJoinApproval),
        defaultJoinRole: payload?.defaultJoinRole === 'participant' ? 'participant' : 'viewer',
      },
    });

    socket.join(room.roomId);
    socket.data.roomId = room.roomId;
    socket.data.participantId = host.id;

    room.addChatMessage(
      this.createSystemMessage(`${host.username} created the watch party.`),
    );

    this.respond(callback, socket, {
      ok: true,
      data: {
        room: room.toStateDTO(),
        self: host.toJSON(),
      },
    });
  }

  private handleJoinRoom(
    socket: TypedSocket,
    payload: Parameters<ClientToServerEvents['room:join']>[0],
    callback?: Parameters<ClientToServerEvents['room:join']>[1],
  ): void {
    const username = this.sanitizeUsername(payload?.username ?? '');
    if (username.length < 1) {
      this.respond(callback, socket, { ok: false, error: 'Please enter a valid display name.' });
      return;
    }

    const roomId = (payload?.roomId ?? '').trim().toUpperCase();
    if (!roomId) {
      this.respond(callback, socket, { ok: false, error: 'Room code is required.' });
      return;
    }

    this.cleanupExistingMembership(socket);

    const result = this.roomManager.joinRoom({
      roomId,
      socketId: socket.id,
      username,
      participantId: payload?.participantId,
    });

    if (!result.ok) {
      this.respond(callback, socket, { ok: false, error: result.error });
      return;
    }

    if (result.status === 'pending') {
      socket.data.pendingRoomId = result.room.roomId;
      result.room.broadcast(this.io, 'requests:updated', result.room.pendingRequests);

      this.respond(callback, socket, {
        ok: true,
        data: {
          status: 'pending',
          roomId: result.room.roomId,
          requestId: result.request.id,
          participantId: result.request.participantId,
          title: result.room.title,
        },
      });
      return;
    }

    const { room, participant, reconnected } = result;
    socket.join(room.roomId);
    socket.data.roomId = room.roomId;
    socket.data.participantId = participant.id;

    room.broadcast(this.io, 'participants:updated', room.getSortedParticipants());
    if (!reconnected) {
      this.emitSystemMessage(room, `${participant.username} joined as ${participant.role}.`);
    }

    this.respond(callback, socket, {
      ok: true,
      data: {
        status: 'joined',
        room: room.toStateDTO(),
        self: participant.toJSON(),
      },
    });
  }

  private handleLeaveRoom(socket: TypedSocket, payload: { roomId: string }): void {
    const targetRoomId = payload?.roomId?.trim().toUpperCase() || socket.data.roomId;
    if (!targetRoomId) {
      return;
    }
    this.cleanupExistingMembership(socket);
  }

  private handleSyncRequest(
    socket: TypedSocket,
    payload: { roomId: string },
    callback?: Parameters<ClientToServerEvents['room:sync_request']>[1],
  ): void {
    const auth = this.getAuthorizedMember(socket, payload?.roomId ?? '');
    if (!auth.ok) {
      this.respond(callback, socket, { ok: false, error: auth.error });
      return;
    }

    const syncState = auth.room.getSyncState();
    this.respond(callback, socket, { ok: true, data: syncState });
  }

  private handleUpdateSettings(
    socket: TypedSocket,
    payload: Parameters<ClientToServerEvents['room:update_settings']>[0],
    callback?: Parameters<ClientToServerEvents['room:update_settings']>[1],
  ): void {
    const auth = this.getAuthorizedMember(socket, payload?.roomId ?? '');
    if (!auth.ok) {
      this.respond(callback, socket, { ok: false, error: auth.error });
      return;
    }

    if (!auth.participant.isHost()) {
      this.respond(callback, socket, {
        ok: false,
        error: 'Only the host can update room settings.',
      });
      return;
    }

    const updated = auth.room.updateSettings(payload.settings ?? {});
    auth.room.broadcast(this.io, 'room:settings_updated', updated);
    this.emitSystemMessage(auth.room, `${auth.participant.username} updated room settings.`);
    this.respond(callback, socket, { ok: true });
  }

  private handlePlaybackChange(
    socket: TypedSocket,
    payload: Parameters<ClientToServerEvents['video:play']>[0],
    playState: 'playing' | 'paused',
    callback?: Parameters<ClientToServerEvents['video:play']>[1],
  ): void {
    const auth = this.getAuthorizedMember(socket, payload?.roomId ?? '');
    if (!auth.ok) {
      this.respond(callback, socket, { ok: false, error: auth.error });
      return;
    }

    if (!auth.participant.canControlPlayback()) {
      this.respond(callback, socket, {
        ok: false,
        error: 'Viewers cannot control playback. Request participant access first.',
      });
      return;
    }

    if (typeof payload.currentTime !== 'number' || !Number.isFinite(payload.currentTime)) {
      this.respond(callback, socket, { ok: false, error: 'Invalid playback timestamp.' });
      return;
    }

    const syncState = auth.room.updateVideoState({
      playState,
      currentTime: payload.currentTime,
      updatedBy: auth.participant.username,
    });

    auth.room.broadcast(this.io, 'video:sync', syncState);
    this.respond(callback, socket, { ok: true });
  }

  private handleSeek(
    socket: TypedSocket,
    payload: Parameters<ClientToServerEvents['video:seek']>[0],
    callback?: Parameters<ClientToServerEvents['video:seek']>[1],
  ): void {
    const auth = this.getAuthorizedMember(socket, payload?.roomId ?? '');
    if (!auth.ok) {
      this.respond(callback, socket, { ok: false, error: auth.error });
      return;
    }

    if (!auth.participant.canControlPlayback()) {
      this.respond(callback, socket, {
        ok: false,
        error: 'Viewers cannot seek playback. Request participant access first.',
      });
      return;
    }

    if (typeof payload.currentTime !== 'number' || !Number.isFinite(payload.currentTime)) {
      this.respond(callback, socket, { ok: false, error: 'Invalid seek timestamp.' });
      return;
    }

    const syncState = auth.room.updateVideoState({
      currentTime: payload.currentTime,
      updatedBy: auth.participant.username,
    });

    auth.room.broadcast(this.io, 'video:sync', syncState);
    this.respond(callback, socket, { ok: true });
  }

  private handleChangeVideo(
    socket: TypedSocket,
    payload: Parameters<ClientToServerEvents['video:change']>[0],
    callback?: Parameters<ClientToServerEvents['video:change']>[1],
  ): void {
    const auth = this.getAuthorizedMember(socket, payload?.roomId ?? '');
    if (!auth.ok) {
      this.respond(callback, socket, { ok: false, error: auth.error });
      return;
    }

    if (!auth.participant.canControlPlayback()) {
      this.respond(callback, socket, {
        ok: false,
        error: 'Viewers cannot change the video. Request participant access first.',
      });
      return;
    }

    const videoId = extractYouTubeVideoId(payload?.videoUrlOrId ?? '');
    if (!videoId) {
      this.respond(callback, socket, {
        ok: false,
        error: 'Invalid YouTube URL or Video ID.',
      });
      return;
    }

    const syncState = auth.room.updateVideoState({
      videoId,
      playState: 'playing',
      currentTime: 0,
      updatedBy: auth.participant.username,
    });

    auth.room.broadcast(this.io, 'video:sync', syncState);
    this.emitSystemMessage(
      auth.room,
      `${auth.participant.username} changed the video (${videoId}).`,
    );
    this.respond(callback, socket, { ok: true });
  }

  private handleChatSend(
    socket: TypedSocket,
    payload: Parameters<ClientToServerEvents['chat:send']>[0],
    callback?: Parameters<ClientToServerEvents['chat:send']>[1],
  ): void {
    const auth = this.getAuthorizedMember(socket, payload?.roomId ?? '');
    if (!auth.ok) {
      this.respond(callback, socket, { ok: false, error: auth.error });
      return;
    }

    const text = (payload?.text ?? '').trim();
    if (!text) {
      this.respond(callback, socket, { ok: false, error: 'Message cannot be empty.' });
      return;
    }
    if (text.length > 500) {
      this.respond(callback, socket, {
        ok: false,
        error: 'Message exceeds maximum length of 500 characters.',
      });
      return;
    }

    const message: ChatMessageDTO = auth.room.addChatMessage({
      id: generateId('msg'),
      senderId: auth.participant.id,
      senderName: auth.participant.username,
      senderRole: auth.participant.role,
      text,
      timestamp: Date.now(),
    });

    auth.room.broadcast(this.io, 'chat:message', message);
    this.respond(callback, socket, { ok: true });
  }

  private handleReactionSend(
    socket: TypedSocket,
    payload: Parameters<ClientToServerEvents['reaction:send']>[0],
    callback?: Parameters<ClientToServerEvents['reaction:send']>[1],
  ): void {
    const auth = this.getAuthorizedMember(socket, payload?.roomId ?? '');
    if (!auth.ok) {
      this.respond(callback, socket, { ok: false, error: auth.error });
      return;
    }

    const emoji = (payload?.emoji ?? '').trim();
    if (!ALLOWED_REACTIONS.has(emoji)) {
      this.respond(callback, socket, { ok: false, error: 'Unsupported reaction emoji.' });
      return;
    }

    const reaction: ReactionDTO = {
      id: generateId('rxn'),
      emoji,
      senderId: auth.participant.id,
      senderName: auth.participant.username,
      timestamp: Date.now(),
    };

    auth.room.broadcast(this.io, 'reaction:received', reaction);
    this.respond(callback, socket, { ok: true });
  }

  private handleAssignRole(
    socket: TypedSocket,
    payload: Parameters<ClientToServerEvents['role:assign']>[0],
    callback?: Parameters<ClientToServerEvents['role:assign']>[1],
  ): void {
    const auth = this.getAuthorizedMember(socket, payload?.roomId ?? '');
    if (!auth.ok) {
      this.respond(callback, socket, { ok: false, error: auth.error });
      return;
    }

    const allowedRoles = new Set(['moderator', 'participant', 'viewer']);
    if (!allowedRoles.has(payload?.role)) {
      this.respond(callback, socket, { ok: false, error: 'Invalid role specified.' });
      return;
    }

    const result = auth.room.assignRole(
      auth.participant.id,
      payload.targetParticipantId,
      payload.role,
    );

    if (!result.ok) {
      this.respond(callback, socket, { ok: false, error: result.error });
      return;
    }

    auth.room.broadcast(this.io, 'participants:updated', auth.room.getSortedParticipants());
    auth.room.broadcast(this.io, 'requests:updated', auth.room.pendingRequests);
    this.emitSystemMessage(
      auth.room,
      `${auth.participant.username} set ${result.target.username}'s role to ${result.target.role}.`,
    );
    this.respond(callback, socket, { ok: true });
  }

  private handleTransferHost(
    socket: TypedSocket,
    payload: Parameters<ClientToServerEvents['role:transfer_host']>[0],
    callback?: Parameters<ClientToServerEvents['role:transfer_host']>[1],
  ): void {
    const auth = this.getAuthorizedMember(socket, payload?.roomId ?? '');
    if (!auth.ok) {
      this.respond(callback, socket, { ok: false, error: auth.error });
      return;
    }

    const result = auth.room.transferHost(auth.participant.id, payload.targetParticipantId);
    if (!result.ok) {
      this.respond(callback, socket, { ok: false, error: result.error });
      return;
    }

    auth.room.broadcast(this.io, 'participants:updated', auth.room.getSortedParticipants());
    auth.room.broadcast(this.io, 'requests:updated', auth.room.pendingRequests);
    this.emitSystemMessage(
      auth.room,
      `${result.previousHost.username} transferred Host ownership to ${result.newHost.username}.`,
    );
    this.respond(callback, socket, { ok: true });
  }

  private handleKickParticipant(
    socket: TypedSocket,
    payload: Parameters<ClientToServerEvents['participant:kick']>[0],
    callback?: Parameters<ClientToServerEvents['participant:kick']>[1],
  ): void {
    const auth = this.getAuthorizedMember(socket, payload?.roomId ?? '');
    if (!auth.ok) {
      this.respond(callback, socket, { ok: false, error: auth.error });
      return;
    }

    const target = auth.room.getParticipant(payload?.targetParticipantId ?? '');
    if (!target) {
      this.respond(callback, socket, { ok: false, error: 'Target participant not found.' });
      return;
    }

    if (!auth.participant.canKick(target)) {
      this.respond(callback, socket, {
        ok: false,
        error: 'Insufficient permissions to remove this participant.',
      });
      return;
    }

    auth.room.removeParticipant(target.id);
    const targetSocket = this.io.sockets.sockets.get(target.socketId);
    if (targetSocket) {
      targetSocket.emit('room:kicked', {
        roomId: auth.room.roomId,
        reason: `You were removed from the room by ${auth.participant.username}.`,
      });
      targetSocket.leave(auth.room.roomId);
      targetSocket.data.roomId = undefined;
      targetSocket.data.participantId = undefined;
    }

    auth.room.broadcast(this.io, 'participants:updated', auth.room.getSortedParticipants());
    auth.room.broadcast(this.io, 'requests:updated', auth.room.pendingRequests);
    this.emitSystemMessage(
      auth.room,
      `${target.username} was removed by ${auth.participant.username}.`,
    );
    this.respond(callback, socket, { ok: true });
  }

  private handleRequestControl(
    socket: TypedSocket,
    payload: { roomId: string },
    callback?: Parameters<ClientToServerEvents['request:control']>[1],
  ): void {
    const auth = this.getAuthorizedMember(socket, payload?.roomId ?? '');
    if (!auth.ok) {
      this.respond(callback, socket, { ok: false, error: auth.error });
      return;
    }

    if (auth.participant.canControlPlayback()) {
      this.respond(callback, socket, {
        ok: false,
        error: 'You already have playback control permissions.',
      });
      return;
    }

    if (auth.room.hasPendingRequest(auth.participant.id, 'control')) {
      this.respond(callback, socket, {
        ok: false,
        error: 'Your playback control request is already pending approval.',
      });
      return;
    }

    const request: ApprovalRequestDTO = {
      id: generateId('req'),
      participantId: auth.participant.id,
      socketId: auth.participant.socketId,
      username: auth.participant.username,
      type: 'control',
      requestedAt: Date.now(),
    };

    auth.room.addPendingRequest(request);
    auth.room.broadcast(this.io, 'requests:updated', auth.room.pendingRequests);
    this.emitSystemMessage(
      auth.room,
      `${auth.participant.username} requested playback control.`,
    );

    this.respond(callback, socket, {
      ok: true,
      data: { requestId: request.id },
    });
  }

  private handleResolveRequest(
    socket: TypedSocket,
    payload: Parameters<ClientToServerEvents['request:resolve']>[0],
    callback?: Parameters<ClientToServerEvents['request:resolve']>[1],
  ): void {
    const auth = this.getAuthorizedMember(socket, payload?.roomId ?? '');
    if (!auth.ok) {
      this.respond(callback, socket, { ok: false, error: auth.error });
      return;
    }

    if (!auth.participant.canApproveRequests()) {
      this.respond(callback, socket, {
        ok: false,
        error: 'Only the host or moderators can approve or reject requests.',
      });
      return;
    }

    const request = auth.room.removePendingRequest(payload?.requestId ?? '');
    if (!request) {
      this.respond(callback, socket, { ok: false, error: 'Request no longer exists.' });
      return;
    }

    if (request.type === 'join') {
      const requesterSocket = this.io.sockets.sockets.get(request.socketId);
      if (payload.approved && requesterSocket) {
        const joinedParticipant = new Participant({
          id: request.participantId,
          socketId: request.socketId,
          username: request.username,
          role: auth.room.settings.defaultJoinRole,
        });
        auth.room.addParticipant(joinedParticipant);
        requesterSocket.join(auth.room.roomId);
        requesterSocket.data.pendingRoomId = undefined;
        requesterSocket.data.roomId = auth.room.roomId;
        requesterSocket.data.participantId = joinedParticipant.id;

        requesterSocket.emit('room:join_approved', {
          room: auth.room.toStateDTO(),
          self: joinedParticipant.toJSON(),
        });
        auth.room.broadcast(this.io, 'participants:updated', auth.room.getSortedParticipants());
        this.emitSystemMessage(
          auth.room,
          `${joinedParticipant.username} was admitted by ${auth.participant.username}.`,
        );
      } else if (requesterSocket) {
        requesterSocket.data.pendingRoomId = undefined;
        requesterSocket.emit('room:join_rejected', {
          roomId: auth.room.roomId,
          reason: `Your join request was declined by ${auth.participant.username}.`,
        });
      }
    } else if (request.type === 'control') {
      const target = auth.room.getParticipant(request.participantId);
      if (target && payload.approved) {
        target.setRole('participant');
        auth.room.broadcast(this.io, 'participants:updated', auth.room.getSortedParticipants());
        this.emitSystemMessage(
          auth.room,
          `${target.username} was granted playback control by ${auth.participant.username}.`,
        );
      } else if (target && !payload.approved) {
        const targetSocket = this.io.sockets.sockets.get(target.socketId);
        targetSocket?.emit('error:message', {
          message: `Your playback control request was declined by ${auth.participant.username}.`,
        });
      }
    }

    auth.room.broadcast(this.io, 'requests:updated', auth.room.pendingRequests);
    this.respond(callback, socket, { ok: true });
  }

  private handleDisconnect(socket: TypedSocket): void {
    this.cleanupExistingMembership(socket);
  }
}
