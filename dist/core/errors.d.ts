/**
 * Errores tipados del kit. Los adaptadores HTTP los traducen a respuestas
 * JSON con el código y el estado correspondiente.
 */
export type BookingErrorCode = "invalid_request" | "slot_unavailable" | "conflict" | "not_found" | "already_cancelled" | "not_configured" | "forbidden";
export declare class BookingError extends Error {
    readonly code: BookingErrorCode;
    readonly status: number;
    readonly details?: unknown;
    constructor(code: BookingErrorCode, message: string, details?: unknown);
}
export declare function isBookingError(value: unknown): value is BookingError;
//# sourceMappingURL=errors.d.ts.map