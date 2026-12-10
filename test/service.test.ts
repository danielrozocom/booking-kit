import { describe, expect, test } from "bun:test";
import {
  BookingError,
  BookingService,
  DEFAULT_AVAILABILITY,
  type AvailabilitySettings,
  type Booking,
  type BookingEvent,
  type BookingStore,
  type MailMessage,
  type Mailer,
  type MeetingProvider,
  type MeetingRequest,
  type NewBooking,
} from "../src/index.js";

const NOW = new Date("2026-12-10T08:00:00Z"); // jueves
const MONDAY_9 = new Date("2026-12-14T09:00:00Z");
const MONDAY_10 = new Date("2026-12-14T10:00:00Z");

const baseSettings: AvailabilitySettings = {
  ...DEFAULT_AVAILABILITY,
  timezone: "UTC",
  title: "Llamada de prueba",
  duration: 30,
  minDuration: 30,
  maxDuration: 30,
  durationStep: 30,
  buffer: 0,
  minNoticeHours: 0,
  maxDaysAhead: 365,
  maxPerDay: 100,
  requireEmailVerification: false,
  requireApproval: false,
  notifyEmail: "duena@example.com",
  days: [1, 2, 3, 4, 5, 6, 7].map((day) => ({
    day,
    ranges: [{ start: "09:00", end: "17:00" }],
  })),
};

class MemoryStore implements BookingStore {
  bookings = new Map<string, Booking>();
  events: BookingEvent[] = [];

  private isActive(booking: Booking, now: Date): boolean {
    if (booking.status === "confirmed") return true;
    if (booking.status === "pending") {
      return now.getTime() - booking.createdAt.getTime() < 2 * 3_600_000;
    }
    if (booking.status === "pending_approval") {
      return now.getTime() - booking.createdAt.getTime() < 72 * 3_600_000;
    }
    return false;
  }

  async listOccupiedStarts(range: { start: Date; end: Date }, now: Date): Promise<Date[]> {
    return [...this.bookings.values()]
      .filter(
        (booking) =>
          this.isActive(booking, now) &&
          booking.startAt >= range.start &&
          booking.startAt < range.end,
      )
      .map((booking) => booking.startAt);
  }

  async insertBooking(input: NewBooking): Promise<void> {
    const clash = [...this.bookings.values()].some(
      (booking) => booking.startAt.getTime() === input.startAt.getTime(),
    );
    if (clash) throw new Error("duplicate key");
    this.bookings.set(input.id, {
      ...input,
      createdAt: NOW,
      cancelledAt: null,
      rescheduleCount: 0,
      lastRescheduledAt: null,
    });
  }

  async findByManageToken(token: string): Promise<Booking | null> {
    return (
      [...this.bookings.values()].find((booking) => booking.manageToken === token) ?? null
    );
  }

  async findByVerifyToken(token: string): Promise<Booking | null> {
    return (
      [...this.bookings.values()].find((booking) => booking.verifyToken === token) ?? null
    );
  }

  async markEmailVerified(id: string): Promise<void> {
    const booking = this.bookings.get(id);
    if (booking) booking.emailVerified = true;
  }

  async updateMeetUrl(id: string, meetUrl: string): Promise<void> {
    const booking = this.bookings.get(id);
    if (booking) booking.meetUrl = meetUrl;
  }

  async updateStatus(id: string, status: Booking["status"]): Promise<void> {
    const booking = this.bookings.get(id);
    if (booking) booking.status = status;
  }

  async cancelByManageToken(token: string): Promise<Booking | null> {
    const booking = await this.findByManageToken(token);
    if (!booking || booking.status !== "confirmed") return null;
    booking.status = "cancelled";
    booking.cancelledAt = NOW;
    return booking;
  }

  async hasConflict(startAt: Date, endAt: Date, excludeId?: string): Promise<boolean> {
    return [...this.bookings.values()].some(
      (booking) =>
        booking.id !== excludeId &&
        ["confirmed", "pending", "pending_approval"].includes(booking.status) &&
        booking.startAt < endAt &&
        booking.endAt > startAt,
    );
  }

  async reschedule(id: string, startAt: Date, endAt: Date, timezone: string): Promise<void> {
    const booking = this.bookings.get(id);
    if (!booking) return;
    booking.startAt = startAt;
    booking.endAt = endAt;
    booking.timezone = timezone;
    booking.rescheduleCount += 1;
    booking.lastRescheduledAt = NOW;
  }

  async recordEvent(event: BookingEvent): Promise<void> {
    this.events.push(event);
  }
}

class MemoryMailer implements Mailer {
  messages: MailMessage[] = [];
  async send(message: MailMessage): Promise<boolean> {
    this.messages.push(message);
    return true;
  }
}

class MemoryMeeting implements MeetingProvider {
  requests: MeetingRequest[] = [];
  async createMeeting(request: MeetingRequest): Promise<string | null> {
    this.requests.push(request);
    return "https://meet.example/abc";
  }
}

function setup(overrides: Partial<AvailabilitySettings> = {}) {
  const store = new MemoryStore();
  const mailer = new MemoryMailer();
  const meeting = new MemoryMeeting();
  const settings: AvailabilitySettings = { ...baseSettings, ...overrides };
  const service = new BookingService({
    store,
    mailer,
    meeting,
    settings: async () => settings,
    baseUrl: "https://example.com",
    branding: { name: "Ejemplo" },
    clock: () => NOW,
    paths: {
      agenda: "/agenda",
      manage: (token) => `/agenda/${token}`,
      verify: (token) => `/agenda/confirmar/${token}`,
    },
  });
  return { service, store, mailer, meeting, settings };
}

const validInput = {
  start: MONDAY_9.toISOString(),
  name: "Ana Pérez",
  email: "ana@example.com",
  duration: 30,
};

describe("BookingService.create", () => {
  test("crea una reserva confirmada y envía correos", async () => {
    const { service, store, mailer, meeting } = setup();
    const result = await service.create(validInput);

    expect(result.booking.status).toBe("confirmed");
    expect(result.pending).toBe(false);
    expect(result.meetUrl).toBe("https://meet.example/abc");
    expect(result.manageUrl).toContain(result.booking.manageToken);
    expect(mailer.messages).toHaveLength(2);
    expect(meeting.requests).toHaveLength(1);
    expect(store.bookings.size).toBe(1);
    expect(store.events.map((event) => event.kind)).toContain("create");
  });

  test("rechaza correos inválidos", async () => {
    const { service } = setup();
    await expect(service.create({ ...validInput, email: "nope" })).rejects.toMatchObject({
      code: "invalid_request",
    });
  });

  test("rechaza un horario ya ocupado", async () => {
    const { service } = setup();
    await service.create(validInput);
    await expect(service.create(validInput)).rejects.toBeInstanceOf(BookingError);
  });

  test("con verificación de correo deja la reserva pendiente", async () => {
    const { service, mailer } = setup({ requireEmailVerification: true });
    const result = await service.create(validInput);

    expect(result.booking.status).toBe("pending");
    expect(result.pending).toBe(true);
    expect(result.manageUrl).toBe("");
    expect(mailer.messages).toHaveLength(1);
    expect(mailer.messages[0]?.subject).toContain("Confirma tu correo");
  });
});

describe("BookingService.verify", () => {
  test("confirma la reserva tras validar el correo", async () => {
    const { service, mailer } = setup({ requireEmailVerification: true });
    const created = await service.create(validInput);
    const token = created.booking.verifyToken!;

    const result = await service.verify({ token });
    expect(result.confirmedNow).toBe(true);
    expect(result.booking.status).toBe("confirmed");
    expect(mailer.messages).toHaveLength(3);
  });

  test("pasa a aprobación cuando la agenda lo exige", async () => {
    const { service } = setup({ requireEmailVerification: true, requireApproval: true });
    const created = await service.create(validInput);
    const result = await service.verify({ token: created.booking.verifyToken! });
    expect(result.approvalPending).toBe(true);
    expect(result.booking.status).toBe("pending_approval");
  });

  test("el mismo enlace no se puede usar dos veces", async () => {
    const { service } = setup({ requireEmailVerification: true });
    const created = await service.create(validInput);
    await service.verify({ token: created.booking.verifyToken! });
    const second = await service.verify({ token: created.booking.verifyToken! });
    expect(second.alreadyVerified).toBe(true);
  });
});

describe("BookingService.cancel", () => {
  test("cancela desde el enlace de gestión", async () => {
    const { service, mailer } = setup();
    const created = await service.create(validInput);
    const result = await service.cancel({ token: created.booking.manageToken });

    expect(result.booking.status).toBe("cancelled");
    expect(result.rescheduled).toBe(false);
    expect(mailer.messages).toHaveLength(4);
  });

  test("falla con un token inexistente", async () => {
    const { service } = setup();
    await expect(
      service.cancel({ token: "00000000-0000-7000-8000-000000000000" }),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("BookingService.reschedule", () => {
  test("mueve la reserva y avisa", async () => {
    const { service, store } = setup();
    const created = await service.create(validInput);
    const result = await service.reschedule({
      token: created.booking.manageToken,
      start: MONDAY_10.toISOString(),
    });

    expect(result.booking.startAt.toISOString()).toBe(MONDAY_10.toISOString());
    expect(store.events.map((event) => event.kind)).toContain("reschedule");
  });

  test("rechaza un horario que se cruza con otra reserva", async () => {
    const { service } = setup();
    await service.create(validInput);
    const second = await service.create({ ...validInput, start: MONDAY_10.toISOString() });

    await expect(
      service.reschedule({
        token: second.booking.manageToken,
        start: MONDAY_9.toISOString(),
      }),
    ).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("BookingService.getAvailability", () => {
  test("devuelve los horarios del mes", async () => {
    const { service } = setup();
    const result = await service.getAvailability({ month: "2026-12" });
    expect(result.month).toBe("2026-12");
    expect(result.days.some((day) => day.date === MONDAY_9.toISOString().slice(0, 10))).toBe(true);
  });

  test("rechaza un mes inválido", async () => {
    const { service } = setup();
    await expect(service.getAvailability({ month: "2026-13" })).rejects.toMatchObject({
      code: "invalid_request",
    });
  });
});
