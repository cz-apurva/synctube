"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isValidYouTubeVideoId = isValidYouTubeVideoId;
exports.extractYouTubeVideoId = extractYouTubeVideoId;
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
/**
 * Validates whether a string is a valid 11-character YouTube video ID.
 */
function isValidYouTubeVideoId(id) {
    return VIDEO_ID_REGEX.test(id.trim());
}
/**
 * Parses a YouTube URL or raw video ID into a canonical 11-character YouTube video ID.
 * Supports watch?v=, youtu.be/, embed/, shorts/, live/, and v/ URLs.
 */
function extractYouTubeVideoId(input) {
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
    let parsed;
    try {
        parsed = new URL(normalized);
    }
    catch {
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
//# sourceMappingURL=youtube.js.map