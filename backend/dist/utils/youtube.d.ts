/**
 * Validates whether a string is a valid 11-character YouTube video ID.
 */
export declare function isValidYouTubeVideoId(id: string): boolean;
/**
 * Parses a YouTube URL or raw video ID into a canonical 11-character YouTube video ID.
 * Supports watch?v=, youtu.be/, embed/, shorts/, live/, and v/ URLs.
 */
export declare function extractYouTubeVideoId(input: string): string | null;
