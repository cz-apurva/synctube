import { ParticipantDTO, Role } from './types.js';

export class Participant {
  public readonly id: string;
  public socketId: string;
  public username: string;
  public role: Role;
  public readonly joinedAt: number;

  constructor(params: {
    id: string;
    socketId: string;
    username: string;
    role: Role;
    joinedAt?: number;
  }) {
    this.id = params.id;
    this.socketId = params.socketId;
    this.username = params.username;
    this.role = params.role;
    this.joinedAt = params.joinedAt ?? Date.now();
  }

  public setSocketId(socketId: string): void {
    this.socketId = socketId;
  }

  public setRole(role: Role): void {
    this.role = role;
  }

  public isHost(): boolean {
    return this.role === 'host';
  }

  public isModeratorOrHost(): boolean {
    return this.role === 'host' || this.role === 'moderator';
  }

  public canControlPlayback(): boolean {
    return (
      this.role === 'host' ||
      this.role === 'moderator' ||
      this.role === 'participant'
    );
  }

  public canApproveRequests(): boolean {
    return this.role === 'host' || this.role === 'moderator';
  }

  public canManageRoles(): boolean {
    return this.role === 'host';
  }

  public canAssignRole(target: Participant, newRole: Exclude<Role, 'host'>): boolean {
    if (this.id === target.id || target.isHost()) {
      return false;
    }
    if (this.isHost()) {
      return true;
    }
    if (this.role === 'moderator') {
      // Moderators can toggle viewers <-> participants, but cannot promote/demote moderators.
      return (
        target.role !== 'moderator' &&
        (newRole === 'participant' || newRole === 'viewer')
      );
    }
    return false;
  }

  public canKick(target: Participant): boolean {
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

  public toJSON(): ParticipantDTO {
    return {
      id: this.id,
      socketId: this.socketId,
      username: this.username,
      role: this.role,
      joinedAt: this.joinedAt,
    };
  }
}
