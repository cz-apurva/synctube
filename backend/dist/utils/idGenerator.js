"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateRoomId = generateRoomId;
exports.generateId = generateId;
const node_crypto_1 = __importDefault(require("node:crypto"));
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/**
 * Generates an unambiguous uppercase room code (default 8 characters).
 */
function generateRoomId(length = 8) {
    let code = '';
    for (let i = 0; i < length; i += 1) {
        const index = node_crypto_1.default.randomInt(0, ROOM_CODE_ALPHABET.length);
        code += ROOM_CODE_ALPHABET[index];
    }
    return code;
}
/**
 * Generates a unique identifier with an optional prefix.
 */
function generateId(prefix) {
    const uuid = node_crypto_1.default.randomUUID();
    return prefix ? `${prefix}_${uuid}` : uuid;
}
//# sourceMappingURL=idGenerator.js.map