/**
 * Puertos del kit: interfaces que cada proyecto implementa para conectar
 * su base de datos, su correo y su proveedor de reuniones.
 */
import type { AvailabilitySettings, Booking, BookingEvent, NewBooking } from "./types.js";
/** Persistencia de reservas. El adaptador de Postgres ya implementa este puerto. */
export interface BookingStore {
    /** Inicios de las reservas que ocupan cupo en un rango de fechas. */
    listOccupiedStarts(range: {
        start: Date;
        end: Date;
    }, now: Date): Promise<Date[]>;
    /** Inserta una reserva; debe rechazar duplicados con un error si el cupo se ocupó. */
    insertBooking(booking: NewBooking): Promise<void>;
    findByManageToken(token: string): Promise<Booking | null>;
    findByVerifyToken(token: string): Promise<Booking | null>;
    markEmailVerified(id: string): Promise<void>;
    updateMeetUrl(id: string, meetUrl: string): Promise<void>;
    updateStatus(id: string, status: Booking["status"]): Promise<void>;
    /** Marca la reserva como cancelada y la devuelve, o null si no existe. */
    cancelByManageToken(token: string): Promise<Booking | null>;
    /** Verdadero si otra reserva activa se cruza con el rango. */
    hasConflict(startAt: Date, endAt: Date, excludeId?: string): Promise<boolean>;
    reschedule(id: string, startAt: Date, endAt: Date, timezone: string): Promise<void>;
    recordEvent(event: BookingEvent): Promise<void>;
}
/** Lectura de la configuración de la agenda (base de datos, archivo, env…). */
export interface SettingsProvider {
    getAvailability(): Promise<AvailabilitySettings>;
}
export type MailMessage = {
    to: string;
    subject: string;
    text: string;
    html?: string;
    replyTo?: string;
};
/** Envío de correo. El kit no impone proveedor. */
export interface Mailer {
    send(message: MailMessage): Promise<boolean>;
}
export type MeetingRequest = {
    title: string;
    description?: string;
    start: Date;
    end: Date;
    timeZone: string;
};
/** Creación de la reunión (Google Meet, Zoom, Jitsi…). */
export interface MeetingProvider {
    createMeeting(request: MeetingRequest): Promise<string | null>;
}
/** Registro de eventos; por defecto escribe en consola. */
export interface Logger {
    info(message: string, details?: unknown): void;
    warn(message: string, details?: unknown): void;
    error(message: string, details?: unknown): void;
}
//# sourceMappingURL=ports.d.ts.map