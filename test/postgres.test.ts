import { describe, expect, test } from "bun:test";
import {
  AppSettingsProvider,
  PostgresBookingStore,
  fromPostgresJs,
  type SqlClient,
} from "../src/postgres/index.js";
import { DEFAULT_AVAILABILITY } from "../src/index.js";

class FakeSql implements SqlClient {
  calls: { text: string; params: readonly unknown[] }[] = [];
  results: unknown[][] = [];

  async query<Row>(text: string, params: readonly unknown[] = []): Promise<Row[]> {
    this.calls.push({ text, params });
    return (this.results.shift() ?? []) as Row[];
  }
}

const bookingRow = {
  id: "019b0000-0000-7000-8000-000000000001",
  name: "Ana",
  email: "ana@example.com",
  phone: null,
  guests: "uno@example.com, dos@example.com",
  notes: null,
  start_at: "2026-12-14T14:00:00.000Z",
  end_at: "2026-12-14T14:30:00.000Z",
  duration: 30,
  timezone: "America/Bogota",
  status: "confirmed",
  meet_url: null,
  manage_token: "019b0000-0000-7000-8000-000000000002",
  verify_token: null,
  email_verified: true,
  created_at: "2026-12-10T08:00:00.000Z",
  cancelled_at: null,
  reschedule_count: 0,
  last_rescheduled_at: null,
};

describe("PostgresBookingStore", () => {
  test("inserta la reserva con invitados separados por coma", async () => {
    const sql = new FakeSql();
    const store = new PostgresBookingStore(sql);
    await store.insertBooking({
      id: bookingRow.id,
      name: "Ana",
      email: "ana@example.com",
      phone: null,
      guests: ["uno@example.com", "dos@example.com"],
      notes: null,
      startAt: new Date(bookingRow.start_at),
      endAt: new Date(bookingRow.end_at),
      duration: 30,
      timezone: "America/Bogota",
      status: "confirmed",
      meetUrl: null,
      manageToken: bookingRow.manage_token,
      verifyToken: null,
      emailVerified: true,
    });

    expect(sql.calls).toHaveLength(1);
    expect(sql.calls[0]?.params[5]).toBe("uno@example.com, dos@example.com");
    expect(sql.calls[0]?.params[6]).toBe(bookingRow.start_at);
  });

  test("mapea la fila a un Booking del dominio", async () => {
    const sql = new FakeSql();
    sql.results.push([bookingRow]);
    const store = new PostgresBookingStore(sql);
    const booking = await store.findByManageToken(bookingRow.manage_token);

    expect(booking?.guests).toEqual(["uno@example.com", "dos@example.com"]);
    expect(booking?.startAt.toISOString()).toBe(bookingRow.start_at);
    expect(booking?.status).toBe("confirmed");
  });

  test("convierte inicios ocupados a Date", async () => {
    const sql = new FakeSql();
    sql.results.push([{ start_at: bookingRow.start_at }]);
    const store = new PostgresBookingStore(sql);
    const starts = await store.listOccupiedStarts(
      { start: new Date("2026-12-01"), end: new Date("2027-01-01") },
      new Date("2026-12-10"),
    );
    expect(starts[0]?.toISOString()).toBe(bookingRow.start_at);
  });

  test("detecta conflictos por solapamiento", async () => {
    const sql = new FakeSql();
    sql.results.push([{ "?column?": 1 }]);
    const store = new PostgresBookingStore(sql);
    const conflict = await store.hasConflict(new Date(), new Date(Date.now() + 60_000));
    expect(conflict).toBe(true);
    expect(sql.calls[0]?.text).toContain("tstzrange");
  });
});

describe("AppSettingsProvider", () => {
  test("normaliza la configuración guardada sobre la base del proyecto", async () => {
    const sql = new FakeSql();
    sql.results.push([{ value: { duration: 45, timezone: "America/Bogota" } }]);
    const provider = new AppSettingsProvider(sql, { base: DEFAULT_AVAILABILITY });
    const settings = await provider.getAvailability();
    expect(settings.duration).toBe(45);
    expect(settings.timezone).toBe("America/Bogota");
  });

  test("usa la base si la consulta falla", async () => {
    const sql: SqlClient = {
      async query() {
        throw new Error("sin tabla");
      },
    };
    const provider = new AppSettingsProvider(sql, { base: DEFAULT_AVAILABILITY });
    const settings = await provider.getAvailability();
    expect(settings.timezone).toBe(DEFAULT_AVAILABILITY.timezone);
  });
});

describe("fromPostgresJs", () => {
  test("adapta el cliente de postgres.js", async () => {
    const calls: unknown[][] = [];
    const client = {
      unsafe: async (text: string, params?: unknown[]) => {
        calls.push([text, params]);
        return [{ ok: 1 }];
      },
    };
    const sql = fromPostgresJs(client);
    const rows = await sql.query("select 1", ["a"]);
    expect(rows).toEqual([{ ok: 1 }]);
    expect(calls[0]).toEqual(["select 1", ["a"]]);
  });
});
