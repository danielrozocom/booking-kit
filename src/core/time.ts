/**
 * Utilidades de fecha y zona horaria sin dependencias externas.
 * Todo se apoya en Intl, disponible en Node, Bun, navegadores y edge runtimes.
 */

const pad = (value: number) => String(value).padStart(2, "0");

/** Fecha local (YYYY-MM-DD) de un instante en una zona horaria. */
export function dateInZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Hora local (HH:mm) de un instante en una zona horaria. */
export function timeInZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("hour")}:${get("minute")}`;
}

/** Desfase en milisegundos de la zona respecto a UTC en un instante dado. */
export function zoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const hour = get("hour");
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    hour === 24 ? 0 : hour,
    get("minute"),
    get("second"),
  );
  return asUtc - date.getTime();
}

/**
 * Convierte una fecha y hora locales (YYYY-MM-DD, HH:mm) de una zona
 * horaria a un instante UTC. Itera dos veces para resolver el desfase,
 * incluyendo cambios de horario de verano.
 */
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const [hour, minute] = time.split(":").map(Number) as [number, number];
  const base = Date.UTC(year, month - 1, day, hour, minute);
  let timestamp = base;
  for (let index = 0; index < 2; index += 1) {
    const offset = zoneOffsetMs(new Date(timestamp), timeZone);
    timestamp = base - offset;
  }
  return new Date(timestamp);
}

/** Día de la semana ISO (1 = lunes … 7 = domingo) de una fecha YYYY-MM-DD. */
export function weekdayOf(date: string): number {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const dayIndex = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return dayIndex === 0 ? 7 : dayIndex;
}

/** Cantidad de días de un mes (month 1-12). */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Fecha YYYY-MM-DD de un año, mes y día numéricos. */
export function isoDay(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function capitalizeFirst(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Etiqueta larga, por ejemplo "Lunes, 10 de diciembre de 2026". */
export function formatDateLabel(date: Date, timeZone: string, locale = "es-CO"): string {
  return capitalizeFirst(
    new Intl.DateTimeFormat(locale, {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone,
    }).format(date),
  );
}

/** Hora corta, por ejemplo "09:30 a. m.". */
export function formatTime(date: Date, timeZone: string, locale = "es-CO"): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone,
  }).format(date);
}

/** Rango legible, por ejemplo "09:30 a. m. – 10:00 a. m.". */
export function formatTimeRange(
  start: Date,
  end: Date,
  timeZone: string,
  locale = "es-CO",
): string {
  return `${formatTime(start, timeZone, locale)} – ${formatTime(end, timeZone, locale)}`;
}

/** Etiqueta completa "Fecha · rango" usada en correos y respuestas. */
export function formatDateTimeLabel(
  start: Date,
  end: Date,
  timeZone: string,
  locale = "es-CO",
): string {
  return `${formatDateLabel(start, timeZone, locale)} · ${formatTimeRange(start, end, timeZone, locale)}`;
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}
