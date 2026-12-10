/**
 * UUID v7: prefijo ordenable por tiempo (milisegundos) + parte aleatoria.
 * Sirve como id de fila y como token legible en URLs.
 */
export function uuidv7() {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    let timestamp = Date.now();
    for (let index = 5; index >= 0; index -= 1) {
        bytes[index] = timestamp % 256;
        timestamp = Math.floor(timestamp / 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x70;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value) {
    return UUID_PATTERN.test(value);
}
//# sourceMappingURL=uuid.js.map