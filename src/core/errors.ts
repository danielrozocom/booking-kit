/**
 * Errores tipados del kit. Los adaptadores HTTP los traducen a respuestas
 * JSON con el código y el estado correspondiente.
 */

export type BookingErrorCode =
  | "invalid_request"
  | "slot_unavailable"
  | "conflict"
  | "not_found"
  | "already_cancelled"
  | "not_configured"
  | "forbidden";

const STATUS: Record<BookingErrorCode, number> = {
  invalid_request: 400,
  slot_unavailable: 409,
  conflict: 409,
  not_found: 404,
  already_cancelled: 409,
  not_configured: 503,
  forbidden: 403,
};

export class BookingError extends Error {
  readonly code: BookingErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: BookingErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "BookingError";
    this.code = code;
    this.status = STATUS[code];
    this.details = details;
  }
}

export function isBookingError(value: unknown): value is BookingError {
  return value instanceof BookingError;
}
