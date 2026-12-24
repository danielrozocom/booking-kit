/**
 * Tipos compartidos del kit de agendamiento.
 */
export type DayRange = {
    start: string;
    end: string;
};
export type DayAvailability = {
    day: number;
    ranges: DayRange[];
};
/** Configuración de la agenda: horario semanal, reglas y bloqueos. */
export type AvailabilitySettings = {
    timezone: string;
    title: string;
    duration: number;
    minDuration: number;
    maxDuration: number;
    durationStep: number;
    buffer: number;
    minNoticeHours: number;
    maxDaysAhead: number;
    maxPerDay: number;
    blockedDates: string[];
    blockedAnnual: string[];
    requireEmailVerification: boolean;
    requireApproval: boolean;
    notifyEmail: string;
    days: DayAvailability[];
};
/** Día del mes con sus horarios disponibles en ISO 8601 (UTC). */
export type SlotDay = {
    date: string;
    slots: string[];
};
export type BookingStatus = "pending" | "pending_approval" | "confirmed" | "cancelled" | "rejected";
export type Booking = {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    guests: string[];
    notes: string | null;
    startAt: Date;
    endAt: Date;
    duration: number;
    timezone: string;
    status: BookingStatus;
    meetUrl: string | null;
    manageToken: string;
    verifyToken: string | null;
    emailVerified: boolean;
    createdAt: Date;
    cancelledAt: Date | null;
    rescheduleCount: number;
    lastRescheduledAt: Date | null;
};
export type NewBooking = {
    id: string;
    name: string;
    firstName?: string | null;
    secondName?: string | null;
    firstSurname?: string | null;
    secondSurname?: string | null;
    email: string;
    phone: string | null;
    guests: string[];
    notes: string | null;
    startAt: Date;
    endAt: Date;
    duration: number;
    timezone: string;
    status: BookingStatus;
    meetUrl: string | null;
    manageToken: string;
    verifyToken: string | null;
    emailVerified: boolean;
};
export type BookingEventKind = "create" | "verify_email" | "approve" | "reject" | "cancel" | "cancel_for_reschedule" | "reschedule" | "meet_link";
export type BookingEvent = {
    bookingId: string;
    kind: BookingEventKind | (string & {});
    detail?: unknown;
    createdAt: Date;
};
/** Fila ocupada que usa el motor de disponibilidad. */
export type OccupiedSlot = {
    startAt: Date;
};
/** Datos normalizados y validados de una solicitud de reserva. */
export type BookingRequest = {
    start: Date;
    name: string;
    email: string;
    phone: string | null;
    notes: string | null;
    guests: string[];
    duration: number;
};
//# sourceMappingURL=types.d.ts.map