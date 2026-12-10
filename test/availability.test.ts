import { describe, expect, test } from "bun:test";
import {
  DEFAULT_AVAILABILITY,
  bookedSetsFromStarts,
  buildAvailability,
  durationOptions,
  isSlotAvailable,
  monthRange,
  normalizeAvailability,
  zonedToUtc,
  dateInZone,
} from "../src/index.js";

const NOW = new Date("2026-12-10T00:00:00Z");

const base = {
  ...DEFAULT_AVAILABILITY,
  timezone: "America/Bogota",
  minNoticeHours: 0,
  maxDaysAhead: 365,
  buffer: 0,
  duration: 30,
  days: [
    { day: 1, ranges: [{ start: "09:00", end: "11:00" }] },
    { day: 2, ranges: [{ start: "09:00", end: "11:00" }] },
    { day: 3, ranges: [{ start: "09:00", end: "11:00" }] },
    { day: 4, ranges: [{ start: "09:00", end: "11:00" }] },
    { day: 5, ranges: [{ start: "09:00", end: "11:00" }] },
  ],
};

describe("zonas horarias", () => {
  test("convierte hora local de Bogotá a UTC", () => {
    expect(zonedToUtc("2026-01-15", "09:00", "America/Bogota").toISOString()).toBe(
      "2026-01-15T14:00:00.000Z",
    );
  });

  test("respeta el horario de verano de Nueva York", () => {
    // 2026-03-08: cambio a EDT (UTC-4).
    expect(zonedToUtc("2026-03-09", "09:00", "America/New_York").toISOString()).toBe(
      "2026-03-09T13:00:00.000Z",
    );
    // 2026-11-01: vuelve a EST (UTC-5).
    expect(zonedToUtc("2026-11-10", "09:00", "America/New_York").toISOString()).toBe(
      "2026-11-10T14:00:00.000Z",
    );
  });

  test("obtiene la fecha local de un instante", () => {
    expect(dateInZone(new Date("2026-01-15T03:00:00Z"), "America/Bogota")).toBe("2026-01-14");
  });
});

describe("normalizeAvailability", () => {
  test("completa valores faltantes con la base", () => {
    const settings = normalizeAvailability({ duration: 45 }, base);
    expect(settings.duration).toBe(45);
    expect(settings.timezone).toBe("America/Bogota");
    expect(settings.days).toHaveLength(5);
  });

  test("descarta rangos inválidos y días fuera de rango", () => {
    const settings = normalizeAvailability(
      {
        days: [
          { day: 1, ranges: [{ start: "09:00", end: "08:00" }, { start: "10:00", end: "12:00" }] },
          { day: 9, ranges: [{ start: "09:00", end: "12:00" }] },
        ],
      },
      base,
    );
    expect(settings.days).toHaveLength(1);
    expect(settings.days[0]?.ranges).toEqual([{ start: "10:00", end: "12:00" }]);
  });
});

describe("durationOptions", () => {
  test("genera la grilla y conserva la duración configurada", () => {
    const options = durationOptions({
      ...base,
      minDuration: 15,
      maxDuration: 60,
      durationStep: 15,
      duration: 50,
    });
    expect(options).toEqual([15, 30, 45, 50, 60]);
  });
});

describe("buildAvailability", () => {
  const month = 12;
  const year = 2026;

  test("genera slots de un día laborable", () => {
    // 2026-12-14 es lunes.
    const days = buildAvailability(base, {
      year,
      month,
      booked: new Set(),
      bookedPerDay: new Map(),
      now: NOW,
    });
    const monday = days.find((day) => day.date === "2026-12-14");
    expect(monday?.slots).toHaveLength(4);
    expect(monday?.slots[0]).toBe("2026-12-14T14:00:00.000Z");
  });

  test("excluye fechas bloqueadas, anuales y días sin cupo", () => {
    const days = buildAvailability(
      { ...base, blockedDates: ["2026-12-14"], blockedAnnual: ["12-15"], maxPerDay: 1 },
      {
        year,
        month,
        booked: new Set(),
        bookedPerDay: new Map([["2026-12-16", 1]]),
        now: NOW,
      },
    );
    expect(days.some((day) => day.date === "2026-12-14")).toBe(false);
    expect(days.some((day) => day.date === "2026-12-15")).toBe(false);
    expect(days.some((day) => day.date === "2026-12-16")).toBe(false);
  });

  test("excluye horarios ocupados", () => {
    const { booked, bookedPerDay } = bookedSetsFromStarts(
      [new Date("2026-12-14T14:00:00Z")],
      base.timezone,
    );
    const days = buildAvailability(base, {
      year,
      month,
      booked,
      bookedPerDay,
      now: NOW,
    });
    const monday = days.find((day) => day.date === "2026-12-14");
    expect(monday?.slots).not.toContain("2026-12-14T14:00:00.000Z");
    expect(isSlotAvailable(days, "2026-12-14T15:00:00.000Z")).toBe(true);
  });

  test("respeta la anticipación mínima", () => {
    const days = buildAvailability(
      { ...base, minNoticeHours: 24 * 10 },
      { year, month, booked: new Set(), bookedPerDay: new Map(), now: NOW },
    );
    // 10 días después del 10 de diciembre.
    expect(days.every((day) => day.date >= "2026-12-20")).toBe(true);
  });
});

describe("monthRange", () => {
  test("cubre el mes completo en la zona horaria", () => {
    const range = monthRange(2026, 12, "America/Bogota");
    expect(range.start.toISOString()).toBe("2026-12-01T05:00:00.000Z");
    expect(range.end.toISOString()).toBe("2027-01-01T05:00:00.000Z");
  });
});
