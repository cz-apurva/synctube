import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { ConnectionStatus } from '../types';

const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined)?.trim() || '';

let sharedSocket: Socket | null = null;

export function getSocket(): Socket {
  if (!sharedSocket) {
    sharedSocket = io(API_BASE_URL || undefined, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 5000,
      transports: ['websocket', 'polling'],
    });
  }
  return sharedSocket;
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export function useSocket(): { socket: Socket; status: ConnectionStatus } {
  const [socket] = useState<Socket>(() => getSocket());
  const [status, setStatus] = useState<ConnectionStatus>(() =>
    socket.connected ? 'connected' : 'connecting',
  );

  useEffect(() => {
    const handleConnect = () => setStatus('connected');
    const handleDisconnect = () => setStatus('disconnected');
    const handleConnecting = () => setStatus('connecting');

    if (socket.connected) {
      setStatus('connected');
    }

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.io.on('reconnect_attempt', handleConnecting);
    socket.io.on('reconnect', handleConnect);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.io.off('reconnect_attempt', handleConnecting);
      socket.io.off('reconnect', handleConnect);
    };
  }, [socket]);

  return { socket, status };
}
