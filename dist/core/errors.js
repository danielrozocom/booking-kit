/**
 * Errores tipados del kit. Los adaptadores HTTP los traducen a respuestas
 * JSON con el código y el estado correspondiente.
 */
const STATUS = {
    invalid_request: 400,
    slot_unavailable: 409,
    conflict: 409,
    not_found: 404,
    already_cancelled: 409,
    not_configured: 503,
    forbidden: 403,
};
export class BookingError extends Error {
    code;
    status;
    details;
    constructor(code, message, details) {
        super(message);
        this.name = "BookingError";
        this.code = code;
        this.status = STATUS[code];
        this.details = details;
    }
}
export function isBookingError(value) {
    return value instanceof BookingError;
}
//# sourceMappingURL=errors.js.map