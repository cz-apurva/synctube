import { useCallback, useEffect, useState } from 'react';
import { HomePage } from './pages/HomePage';
import { RoomPage } from './pages/RoomPage';
import { Participant, RoomState } from './types';
import { saveRecentRoom } from './utils/youtube';

function parseRoomIdFromLocation(): string | null {
  const match = window.location.pathname.match(/^\/room\/([A-Za-z0-9_-]+)\/?$/);
  return match ? match[1].toUpperCase() : null;
}

export function App() {
  const [routeRoomId, setRouteRoomId] = useState<string | null>(() =>
    parseRoomIdFromLocation(),
  );
  const [initialRoom, setInitialRoom] = useState<RoomState | null>(null);
  const [initialSelf, setInitialSelf] = useState<Participant | null>(null);
  const [initialPendingInfo, setInitialPendingInfo] = useState<{
    roomId: string;
    title: string;
    username: string;
    participantId: string;
  } | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  useEffect(() => {
    const handlePopState = () => {
      setRouteRoomId(parseRoomIdFromLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateToRoom = useCallback((roomId: string) => {
    const targetPath = `/room/${roomId}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    setRouteRoomId(roomId);
  }, []);

  const handleEnteredRoom = useCallback(
    (room: RoomState, self: Participant) => {
      setBannerMessage(null);
      setInitialPendingInfo(null);
      setInitialRoom(room);
      setInitialSelf(self);
      saveRecentRoom(room.roomId, room.title);
      navigateToRoom(room.roomId);
    },
    [navigateToRoom],
  );

  const handleWaitingApproval = useCallback(
    (info: { roomId: string; title: string; username: string; participantId: string }) => {
      setBannerMessage(null);
      setInitialRoom(null);
      setInitialSelf(null);
      setInitialPendingInfo(info);
      navigateToRoom(info.roomId);
    },
    [navigateToRoom],
  );

  const handleExitToHome = useCallback((reason?: string) => {
    setInitialRoom(null);
    setInitialSelf(null);
    setInitialPendingInfo(null);
    setBannerMessage(reason ?? null);
    if (window.location.pathname !== '/') {
      window.history.pushState(null, '', '/');
    }
    setRouteRoomId(null);
  }, []);

  if (routeRoomId) {
    return (
      <RoomPage
        key={routeRoomId}
        roomId={routeRoomId}
        initialRoom={
          initialRoom && initialRoom.roomId === routeRoomId ? initialRoom : null
        }
        initialSelf={
          initialRoom && initialRoom.roomId === routeRoomId ? initialSelf : null
        }
        initialPendingInfo={
          initialPendingInfo && initialPendingInfo.roomId === routeRoomId
            ? initialPendingInfo
            : null
        }
        onExitToHome={handleExitToHome}
      />
    );
  }

  return (
    <HomePage
      onEnteredRoom={handleEnteredRoom}
      onWaitingApproval={handleWaitingApproval}
      bannerMessage={bannerMessage}
    />
  );
}

export default App;
