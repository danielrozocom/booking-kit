/**
 * Adaptador de Postgres para el puerto BookingStore.
 */
import type { Booking, BookingEvent, BookingStatus, NewBooking } from "../core/types.js";
import type { BookingStore } from "../core/ports.js";
import type { SqlClient } from "./sql.js";
export declare class PostgresBookingStore implements BookingStore {
    private readonly sql;
    constructor(sql: SqlClient);
    listOccupiedStarts(range: {
        start: Date;
        end: Date;
    }, now: Date): Promise<Date[]>;
    insertBooking(booking: NewBooking): Promise<void>;
    findByManageToken(token: string): Promise<Booking | null>;
    findByVerifyToken(token: string): Promise<Booking | null>;
    markEmailVerified(id: string): Promise<void>;
    updateMeetUrl(id: string, meetUrl: string): Promise<void>;
    updateStatus(id: string, status: BookingStatus): Promise<void>;
    cancelByManageToken(token: string): Promise<Booking | null>;
    hasConflict(startAt: Date, endAt: Date, excludeId?: string): Promise<boolean>;
    reschedule(id: string, startAt: Date, endAt: Date, timezone: string): Promise<void>;
    recordEvent(event: BookingEvent): Promise<void>;
}
//# sourceMappingURL=store.d.ts.map