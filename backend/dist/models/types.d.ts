export type Role = 'host' | 'moderator' | 'participant' | 'viewer';
export type PlayState = 'playing' | 'paused';
export type ApprovalRequestType = 'join' | 'control';
export interface ParticipantDTO {
    id: string;
    socketId: string;
    username: string;
    role: Role;
    joinedAt: number;
}
export interface ApprovalRequestDTO {
    id: string;
    participantId: string;
    socketId: string;
    username: string;
    type: ApprovalRequestType;
    requestedAt: number;
}
export interface ChatMessageDTO {
    id: string;
    senderId: string;
    senderName: string;
    senderRole: Role | 'system';
    text: string;
    timestamp: number;
    isSystem?: boolean;
}
export interface ReactionDTO {
    id: string;
    emoji: string;
    senderId: string;
    senderName: string;
    timestamp: number;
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
export interface RoomStateDTO {
    roomId: string;
    title: string;
    videoId: string;
    playState: PlayState;
    currentTime: number;
    lastUpdatedAt: number;
    serverTime: number;
    settings: RoomSettings;
    participants: ParticipantDTO[];
    pendingRequests: ApprovalRequestDTO[];
    chatMessages: ChatMessageDTO[];
}
export interface RoomSummaryDTO {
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
export interface CreateRoomPayload {
    username: string;
    videoUrlOrId: string;
    title?: string;
    requireJoinApproval?: boolean;
    defaultJoinRole?: 'viewer' | 'participant';
}
export interface JoinRoomPayload {
    roomId: string;
    username: string;
    participantId?: string;
}
export interface PlaybackPayload {
    roomId: string;
    currentTime: number;
}
export interface ChangeVideoPayload {
    roomId: string;
    videoUrlOrId: string;
}
export interface ChatSendPayload {
    roomId: string;
    text: string;
}
export interface ReactionSendPayload {
    roomId: string;
    emoji: string;
}
export interface RoleAssignPayload {
    roomId: string;
    targetParticipantId: string;
    role: Exclude<Role, 'host'>;
}
export interface TransferHostPayload {
    roomId: string;
    targetParticipantId: string;
}
export interface KickParticipantPayload {
    roomId: string;
    targetParticipantId: string;
}
export interface ResolveRequestPayload {
    roomId: string;
    requestId: string;
    approved: boolean;
}
export interface UpdateSettingsPayload {
    roomId: string;
    settings: Partial<RoomSettings>;
}
export interface ClientToServerEvents {
    'room:create': (payload: CreateRoomPayload, callback?: (res: ActionResponse<{
        room: RoomStateDTO;
        self: ParticipantDTO;
    }>) => void) => void;
    'room:join': (payload: JoinRoomPayload, callback?: (res: ActionResponse<{
        status: 'joined';
        room: RoomStateDTO;
        self: ParticipantDTO;
    } | {
        status: 'pending';
        roomId: string;
        requestId: string;
        participantId: string;
        title: string;
    }>) => void) => void;
    'room:leave': (payload: {
        roomId: string;
    }) => void;
    'room:sync_request': (payload: {
        roomId: string;
    }, callback?: (res: ActionResponse<VideoSyncState>) => void) => void;
    'room:update_settings': (payload: UpdateSettingsPayload, callback?: (res: ActionResponse) => void) => void;
    'video:play': (payload: PlaybackPayload, callback?: (res: ActionResponse) => void) => void;
    'video:pause': (payload: PlaybackPayload, callback?: (res: ActionResponse) => void) => void;
    'video:seek': (payload: PlaybackPayload, callback?: (res: ActionResponse) => void) => void;
    'video:change': (payload: ChangeVideoPayload, callback?: (res: ActionResponse) => void) => void;
    'chat:send': (payload: ChatSendPayload, callback?: (res: ActionResponse) => void) => void;
    'reaction:send': (payload: ReactionSendPayload, callback?: (res: ActionResponse) => void) => void;
    'role:assign': (payload: RoleAssignPayload, callback?: (res: ActionResponse) => void) => void;
    'role:transfer_host': (payload: TransferHostPayload, callback?: (res: ActionResponse) => void) => void;
    'participant:kick': (payload: KickParticipantPayload, callback?: (res: ActionResponse) => void) => void;
    'request:control': (payload: {
        roomId: string;
    }, callback?: (res: ActionResponse<{
        requestId: string;
    }>) => void) => void;
    'request:resolve': (payload: ResolveRequestPayload, callback?: (res: ActionResponse) => void) => void;
}
export interface ServerToClientEvents {
    'room:state': (state: RoomStateDTO) => void;
    'room:settings_updated': (settings: RoomSettings) => void;
    'room:kicked': (payload: {
        roomId: string;
        reason: string;
    }) => void;
    'room:join_approved': (payload: {
        room: RoomStateDTO;
        self: ParticipantDTO;
    }) => void;
    'room:join_rejected': (payload: {
        roomId: string;
        reason: string;
    }) => void;
    'video:sync': (syncState: VideoSyncState) => void;
    'participants:updated': (participants: ParticipantDTO[]) => void;
    'requests:updated': (requests: ApprovalRequestDTO[]) => void;
    'chat:message': (message: ChatMessageDTO) => void;
    'reaction:received': (reaction: ReactionDTO) => void;
    'error:message': (payload: {
        message: string;
        code?: string;
    }) => void;
}
export interface SocketData {
    participantId?: string;
    roomId?: string;
    pendingRoomId?: string;
}
