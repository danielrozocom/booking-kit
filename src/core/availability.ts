/**
 * Motor de disponibilidad: calcula los horarios libres de un mes a partir
 * de la configuración de la agenda y de las reservas ocupadas.
 */
import type { AvailabilitySettings, DayAvailability, SlotDay } from "./types.js";
import { dateInZone, daysInMonth, isoDay, weekdayOf, zonedToUtc } from "./time.js";

/** Valores por defecto genéricos; cada proyecto puede partir de los suyos. */
export const DEFAULT_AVAILABILITY: AvailabilitySettings = {
  timezone: "UTC",
  title: "Reunión",
  duration: 30,
  minDuration: 5,
  maxDuration: 60,
  durationStep: 5,
  buffer: 10,
  minNoticeHours: 12,
  maxDaysAhead: 60,
  maxPerDay: 8,
  blockedDates: [],
  blockedAnnual: [],
  requireEmailVerification: false,
  requireApproval: false,
  notifyEmail: "",
  days: [
    { day: 1, ranges: [{ start: "09:00", end: "17:00" }] },
    { day: 2, ranges: [{ start: "09:00", end: "17:00" }] },
    { day: 3, ranges: [{ start: "09:00", end: "17:00" }] },
    { day: 4, ranges: [{ start: "09:00", end: "17:00" }] },
    { day: 5, ranges: [{ start: "09:00", end: "17:00" }] },
  ],
};

const TIME_PATTERN = /^\d{2}:\d{2}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ANNUAL_PATTERN = /^\d{2}-\d{2}$/;

/**
 * Normaliza una configuración parcial (por ejemplo la guardada en base de
 * datos) combinándola con `base` (por defecto, los valores genéricos).
 */
export function normalizeAvailability(
  value: unknown,
  base: AvailabilitySettings = DEFAULT_AVAILABILITY,
): AvailabilitySettings {
  const raw = (value ?? {}) as Partial<AvailabilitySettings>;

  const days: DayAvailability[] = Array.isArray(raw.days)
    ? raw.days
        .map((entry) => ({
          day: Number(entry?.day),
          ranges: Array.isArray(entry?.ranges)
            ? entry.ranges
                .map((range) => ({
                  start: String(range?.start ?? ""),
                  end: String(range?.end ?? ""),
                }))
                .filter(
                  (range) =>
                    TIME_PATTERN.test(range.start) &&
                    TIME_PATTERN.test(range.end) &&
                    range.start < range.end,
                )
            : [],
        }))
        .filter((entry) => entry.day >= 1 && entry.day <= 7 && entry.ranges.length > 0)
    : base.days;

  const duration = Math.max(5, Number(raw.duration ?? base.duration));
  const minDuration = Math.max(5, Number(raw.minDuration ?? base.minDuration));
  const maxDuration = Math.max(minDuration, Number(raw.maxDuration ?? base.maxDuration));

  return {
    timezone: String(raw.timezone || base.timezone),
    title: String(raw.title || base.title),
    duration: Math.min(Math.max(duration, minDuration), maxDuration),
    minDuration,
    maxDuration,
    durationStep: Math.max(5, Number(raw.durationStep ?? base.durationStep)),
    buffer: Math.max(0, Number(raw.buffer ?? base.buffer)),
    minNoticeHours: Math.max(0, Number(raw.minNoticeHours ?? base.minNoticeHours)),
    maxDaysAhead: Math.max(1, Number(raw.maxDaysAhead ?? base.maxDaysAhead)),
    maxPerDay: Math.max(1, Number(raw.maxPerDay ?? base.maxPerDay)),
    blockedDates: Array.isArray(raw.blockedDates)
      ? raw.blockedDates.map(String).filter((date) => DATE_PATTERN.test(date))
      : base.blockedDates,
    blockedAnnual: Array.isArray(raw.blockedAnnual)
      ? raw.blockedAnnual.map(String).filter((date) => ANNUAL_PATTERN.test(date))
      : base.blockedAnnual,
    requireEmailVerification:
      raw.requireEmailVerification !== undefined
        ? Boolean(raw.requireEmailVerification)
        : base.requireEmailVerification,
    requireApproval:
      raw.requireApproval !== undefined ? Boolean(raw.requireApproval) : base.requireApproval,
    notifyEmail: String(raw.notifyEmail ?? base.notifyEmail),
    days,
  };
}

/** Duraciones ofrecidas al cliente (mínimo, paso y un valor fuera de la grilla). */
export function durationOptions(settings: AvailabilitySettings): number[] {
  const min = Math.max(5, Math.round(settings.minDuration));
  const max = Math.max(min, Math.round(settings.maxDuration));
  const step = Math.max(5, Math.round(settings.durationStep));
  const options: number[] = [];
  for (let value = min; value <= max; value += step) options.push(value);
  if (!options.includes(settings.duration) && settings.duration >= min && settings.duration <= max) {
    options.push(settings.duration);
    options.sort((a, b) => a - b);
  }
  return options;
}

/** Primer y último instante de un mes en la zona de la agenda. */
export function monthRange(
  year: number,
  month: number,
  timeZone: string,
): { start: Date; end: Date } {
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return {
    start: zonedToUtc(isoDay(year, month, 1), "00:00", timeZone),
    end: zonedToUtc(isoDay(nextYear, nextMonth, 1), "00:00", timeZone),
  };
}

export type BookedSets = { booked: Set<string>; bookedPerDay: Map<string, number> };

/** Convierte inicios de reservas ocupadas en los conjuntos que usa el motor. */
export function bookedSetsFromStarts(starts: readonly (Date | string)[], timeZone: string): BookedSets {
  const booked = new Set<string>();
  const bookedPerDay = new Map<string, number>();
  for (const value of starts) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) continue;
    booked.add(date.toISOString());
    const key = dateInZone(date, timeZone);
    bookedPerDay.set(key, (bookedPerDay.get(key) ?? 0) + 1);
  }
  return { booked, bookedPerDay };
}

export type BuildAvailabilityOptions = {
  year: number;
  month: number;
  booked: ReadonlySet<string>;
  bookedPerDay: ReadonlyMap<string, number>;
  /** Instante de referencia; inyectable para pruebas. */
  now?: Date;
};

/**
 * Horarios disponibles del mes. Cada horario es un ISO 8601 UTC.
 * Respeta días laborables, rangos, duración, margen entre reuniones,
 * anticipación mínima, ventana máxima, cupo diario y bloqueos.
 */
export function buildAvailability(
  settings: AvailabilitySettings,
  options: BuildAvailabilityOptions,
): SlotDay[] {
  const now = options.now ?? new Date();
  const total = daysInMonth(options.year, options.month);
  const minTime = now.getTime() + settings.minNoticeHours * 3_600_000;
  const maxTime = now.getTime() + settings.maxDaysAhead * 86_400_000;
  const result: SlotDay[] = [];

  for (let day = 1; day <= total; day += 1) {
    const date = isoDay(options.year, options.month, day);
    if (settings.blockedDates.includes(date)) continue;
    if (settings.blockedAnnual.includes(date.slice(5))) continue;

    const availability = settings.days.find((entry) => entry.day === weekdayOf(date));
    if (!availability) continue;
    if ((options.bookedPerDay.get(date) ?? 0) >= settings.maxPerDay) continue;

    const slots: string[] = [];
    for (const range of availability.ranges) {
      const [startHour, startMinute] = range.start.split(":").map(Number) as [number, number];
      const [endHour, endMinute] = range.end.split(":").map(Number) as [number, number];
      let cursor = startHour * 60 + startMinute;
      const limit = endHour * 60 + endMinute;
      const step = Math.max(10, settings.duration + settings.buffer);

      while (cursor + settings.duration <= limit) {
        const time = `${String(Math.floor(cursor / 60)).padStart(2, "0")}:${String(cursor % 60).padStart(2, "0")}`;
        const start = zonedToUtc(date, time, settings.timezone);
        const timestamp = start.getTime();
        const iso = start.toISOString();

        if (timestamp >= minTime && timestamp <= maxTime && !options.booked.has(iso)) {
          slots.push(iso);
        }
        cursor += step;
      }
    }

    if (slots.length) result.push({ date, slots: slots.sort() });
  }

  return result;
}

/** Indica si un instante exacto aparece entre los horarios disponibles. */
export function isSlotAvailable(days: readonly SlotDay[], iso: string): boolean {
  return days.some((day) => day.slots.includes(iso));
}
