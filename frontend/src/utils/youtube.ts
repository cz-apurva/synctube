const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
  'www.youtu.be',
]);

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  if (VIDEO_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return null;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(hostname)) {
    return null;
  }

  if (hostname === 'youtu.be' || hostname === 'www.youtu.be') {
    const candidate = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    return VIDEO_ID_REGEX.test(candidate) ? candidate : null;
  }

  const vParam = parsed.searchParams.get('v');
  if (vParam && VIDEO_ID_REGEX.test(vParam)) {
    return vParam;
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length >= 2) {
    const [prefix, candidate] = segments;
    if (['embed', 'shorts', 'live', 'v'].includes(prefix) && VIDEO_ID_REGEX.test(candidate)) {
      return candidate;
    }
  }

  return null;
}

export function extractRoomCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    return '';
  }

  try {
    if (trimmed.includes('/room/')) {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
      const parts = url.pathname.split('/').filter(Boolean);
      const roomIndex = parts.indexOf('room');
      if (roomIndex !== -1 && parts[roomIndex + 1]) {
        return parts[roomIndex + 1].trim().toUpperCase();
      }
    }
  } catch {
    // Fall through to raw code parsing
  }

  return trimmed.toUpperCase();
}

export function formatTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return '00:00';
  }
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export interface RecentRoom {
  roomId: string;
  title: string;
  visitedAt: number;
}

const RECENT_ROOMS_KEY = 'synctube_recent_rooms';

export function getRecentRooms(): RecentRoom[] {
  try {
    const raw = window.localStorage.getItem(RECENT_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentRoom =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as RecentRoom).roomId === 'string' &&
          typeof (item as RecentRoom).title === 'string',
      )
      .slice(0, 3);
  } catch {
    return [];
  }
}

export function saveRecentRoom(roomId: string, title: string): void {
  try {
    const existing = getRecentRooms().filter((r) => r.roomId !== roomId);
    const updated: RecentRoom[] = [{ roomId, title, visitedAt: Date.now() }, ...existing].slice(
      0,
      3,
    );
    window.localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore localStorage quota/availability errors
  }
}
