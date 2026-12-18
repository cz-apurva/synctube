export type Role = 'host' | 'moderator' | 'participant' | 'viewer';

export type PlayState = 'playing' | 'paused';

export type ApprovalRequestType = 'join' | 'control';

export interface Participant {
  id: string;
  socketId: string;
  username: string;
  role: Role;
  joinedAt: number;
}

export interface ApprovalRequest {
  id: string;
  participantId: string;
  socketId: string;
  username: string;
  type: ApprovalRequestType;
  requestedAt: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: Role | 'system';
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface Reaction {
  id: string;
  emoji: string;
  senderId: string;
  senderName: string;
  timestamp: number;
  offsetX?: number;
}

export interface RoomSettings {
  requireJoinApproval: boolean;
  defaultJoinRole: 'viewer' | 'participant';
}

export interface VideoSyncState {
  roomId: string;
  videoId: string;
  playState: PlayState;
  currentTime: number;
  lastUpdatedAt: number;
  serverTime: number;
  updatedBy?: string;
}

export interface RoomState {
  roomId: string;
  title: string;
  videoId: string;
  playState: PlayState;
  currentTime: number;
  lastUpdatedAt: number;
  serverTime: number;
  settings: RoomSettings;
  participants: Participant[];
  pendingRequests: ApprovalRequest[];
  chatMessages: ChatMessage[];
}

export interface RoomSummary {
  roomId: string;
  title: string;
  videoId: string;
  playState: PlayState;
  participantCount: number;
  requireJoinApproval: boolean;
  createdAt: number;
}

export interface ActionResponse<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';
