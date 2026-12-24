/**
 * Adaptador de Postgres para el puerto BookingStore.
 */
import type { Booking, BookingEvent, BookingStatus, NewBooking } from "../core/types.js";
import type { BookingStore } from "../core/ports.js";
import type { SqlClient } from "./sql.js";

const BOOKING_COLUMNS = `id, name, email, phone, guests, notes, start_at, end_at,
  duration, timezone, status, meet_url, manage_token, verify_token, email_verified,
  created_at, cancelled_at, reschedule_count, last_rescheduled_at`;

type BookingRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  guests: string | null;
  notes: string | null;
  start_at: string | Date;
  end_at: string | Date;
  duration: number;
  timezone: string;
  status: string;
  meet_url: string | null;
  manage_token: string;
  verify_token: string | null;
  email_verified: boolean;
  created_at: string | Date;
  cancelled_at: string | Date | null;
  reschedule_count: number | null;
  last_rescheduled_at: string | Date | null;
};

const toDate = (value: string | Date): Date =>
  value instanceof Date ? value : new Date(value);

const splitGuests = (value: string | null): string[] =>
  value
    ? value
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean)
    : [];

function mapBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    guests: splitGuests(row.guests),
    notes: row.notes,
    startAt: toDate(row.start_at),
    endAt: toDate(row.end_at),
    duration: Number(row.duration),
    timezone: row.timezone,
    status: row.status as BookingStatus,
    meetUrl: row.meet_url,
    manageToken: row.manage_token,
    verifyToken: row.verify_token,
    emailVerified: row.email_verified,
    createdAt: toDate(row.created_at),
    cancelledAt: row.cancelled_at ? toDate(row.cancelled_at) : null,
    rescheduleCount: Number(row.reschedule_count ?? 0),
    lastRescheduledAt: row.last_rescheduled_at ? toDate(row.last_rescheduled_at) : null,
  };
}

export class PostgresBookingStore implements BookingStore {
  constructor(private readonly sql: SqlClient) {}

  async listOccupiedStarts(range: { start: Date; end: Date }, now: Date): Promise<Date[]> {
    const rows = await this.sql.query<{ start_at: string | Date }>(
      `select start_at from bookings
       where (status = 'confirmed'
           or (status = 'pending' and created_at > $2::timestamptz - interval '2 hours')
           or (status = 'pending_approval' and created_at > $2::timestamptz - interval '72 hours'))
         and start_at >= $1::timestamptz and start_at < $3::timestamptz`,
      [range.start.toISOString(), now.toISOString(), range.end.toISOString()],
    );
    return rows.map((row) => toDate(row.start_at));
  }

  async insertBooking(booking: NewBooking): Promise<void> {
    await this.sql.query(
      `insert into bookings
        (id, name, first_name, second_name, first_surname, second_surname,
         email, phone, notes, guests, start_at, end_at, duration, timezone,
         status, meet_url, manage_token, verify_token, email_verified)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
      [
        booking.id,
        booking.name,
        booking.firstName ?? null,
        booking.secondName ?? null,
        booking.firstSurname ?? null,
        booking.secondSurname ?? null,
        booking.email,
        booking.phone,
        booking.notes,
        booking.guests.length ? booking.guests.join(", ") : null,
        booking.startAt.toISOString(),
        booking.endAt.toISOString(),
        booking.duration,
        booking.timezone,
        booking.status,
        booking.meetUrl,
        booking.manageToken,
        booking.verifyToken,
        booking.emailVerified,
      ],
    );
  }

  async findByManageToken(token: string): Promise<Booking | null> {
    const rows = await this.sql.query<BookingRow>(
      `select ${BOOKING_COLUMNS} from bookings where manage_token = $1 limit 1`,
      [token],
    );
    return rows[0] ? mapBooking(rows[0]) : null;
  }

  async findByVerifyToken(token: string): Promise<Booking | null> {
    const rows = await this.sql.query<BookingRow>(
      `select ${BOOKING_COLUMNS} from bookings where verify_token = $1 limit 1`,
      [token],
    );
    return rows[0] ? mapBooking(rows[0]) : null;
  }

  async markEmailVerified(id: string): Promise<void> {
    await this.sql.query(
      `update bookings set email_verified = true where id = $1`,
      [id],
    );
  }

  async updateMeetUrl(id: string, meetUrl: string): Promise<void> {
    await this.sql.query(`update bookings set meet_url = $2 where id = $1`, [id, meetUrl]);
  }

  async updateStatus(id: string, status: BookingStatus): Promise<void> {
    await this.sql.query(
      `update bookings
       set status = $2,
           cancelled_at = case when $2 = 'cancelled' then now() else cancelled_at end
       where id = $1`,
      [id, status],
    );
  }

  async cancelByManageToken(token: string): Promise<Booking | null> {
    const rows = await this.sql.query<BookingRow>(
      `update bookings
       set status = 'cancelled', cancelled_at = now()
       where manage_token = $1 and status = 'confirmed'
       returning ${BOOKING_COLUMNS}`,
      [token],
    );
    return rows[0] ? mapBooking(rows[0]) : null;
  }

  async hasConflict(startAt: Date, endAt: Date, excludeId?: string): Promise<boolean> {
    const rows = await this.sql.query(
      `select 1 from bookings
       where status in ('confirmed', 'pending', 'pending_approval')
         and ($3::uuid is null or id <> $3::uuid)
         and tstzrange(start_at, end_at) && tstzrange($1::timestamptz, $2::timestamptz)
       limit 1`,
      [startAt.toISOString(), endAt.toISOString(), excludeId ?? null],
    );
    return rows.length > 0;
  }

  async reschedule(id: string, startAt: Date, endAt: Date, timezone: string): Promise<void> {
    await this.sql.query(
      `update bookings
       set start_at = $2, end_at = $3, timezone = $4,
           reschedule_count = reschedule_count + 1,
           last_rescheduled_at = now()
       where id = $1`,
      [id, startAt.toISOString(), endAt.toISOString(), timezone],
    );
  }

  async recordEvent(event: BookingEvent): Promise<void> {
    await this.sql.query(
      `insert into booking_events (booking_id, kind, detail)
       values ($1, $2, $3::jsonb)`,
      [event.bookingId, event.kind, event.detail === undefined ? null : JSON.stringify(event.detail)],
    );
  }
}
