/**
 * Utilidades de fecha y zona horaria sin dependencias externas.
 * Todo se apoya en Intl, disponible en Node, Bun, navegadores y edge runtimes.
 */
/** Fecha local (YYYY-MM-DD) de un instante en una zona horaria. */
export declare function dateInZone(date: Date, timeZone: string): string;
/** Hora local (HH:mm) de un instante en una zona horaria. */
export declare function timeInZone(date: Date, timeZone: string): string;
/** Desfase en milisegundos de la zona respecto a UTC en un instante dado. */
export declare function zoneOffsetMs(date: Date, timeZone: string): number;
/**
 * Convierte una fecha y hora locales (YYYY-MM-DD, HH:mm) de una zona
 * horaria a un instante UTC. Itera dos veces para resolver el desfase,
 * incluyendo cambios de horario de verano.
 */
export declare function zonedToUtc(date: string, time: string, timeZone: string): Date;
/** Día de la semana ISO (1 = lunes … 7 = domingo) de una fecha YYYY-MM-DD. */
export declare function weekdayOf(date: string): number;
/** Cantidad de días de un mes (month 1-12). */
export declare function daysInMonth(year: number, month: number): number;
/** Fecha YYYY-MM-DD de un año, mes y día numéricos. */
export declare function isoDay(year: number, month: number, day: number): string;
export declare function capitalizeFirst(value: string): string;
/** Etiqueta larga, por ejemplo "Lunes, 10 de diciembre de 2026". */
export declare function formatDateLabel(date: Date, timeZone: string, locale?: string): string;
/** Hora corta, por ejemplo "09:30 a. m.". */
export declare function formatTime(date: Date, timeZone: string, locale?: string): string;
/** Rango legible, por ejemplo "09:30 a. m. – 10:00 a. m.". */
export declare function formatTimeRange(start: Date, end: Date, timeZone: string, locale?: string): string;
/** Etiqueta completa "Fecha · rango" usada en correos y respuestas. */
export declare function formatDateTimeLabel(start: Date, end: Date, timeZone: string, locale?: string): string;
export declare function addMinutes(date: Date, minutes: number): Date;
//# sourceMappingURL=time.d.ts.map