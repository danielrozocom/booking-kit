/**
 * Motor de disponibilidad: calcula los horarios libres de un mes a partir
 * de la configuración de la agenda y de las reservas ocupadas.
 */
import type { AvailabilitySettings, SlotDay } from "./types.js";
/** Valores por defecto genéricos; cada proyecto puede partir de los suyos. */
export declare const DEFAULT_AVAILABILITY: AvailabilitySettings;
/**
 * Normaliza una configuración parcial (por ejemplo la guardada en base de
 * datos) combinándola con `base` (por defecto, los valores genéricos).
 */
export declare function normalizeAvailability(value: unknown, base?: AvailabilitySettings): AvailabilitySettings;
/** Duraciones ofrecidas al cliente (mínimo, paso y un valor fuera de la grilla). */
export declare function durationOptions(settings: AvailabilitySettings): number[];
/** Primer y último instante de un mes en la zona de la agenda. */
export declare function monthRange(year: number, month: number, timeZone: string): {
    start: Date;
    end: Date;
};
export type BookedSets = {
    booked: Set<string>;
    bookedPerDay: Map<string, number>;
};
/** Convierte inicios de reservas ocupadas en los conjuntos que usa el motor. */
export declare function bookedSetsFromStarts(starts: readonly (Date | string)[], timeZone: string): BookedSets;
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
export declare function buildAvailability(settings: AvailabilitySettings, options: BuildAvailabilityOptions): SlotDay[];
/** Indica si un instante exacto aparece entre los horarios disponibles. */
export declare function isSlotAvailable(days: readonly SlotDay[], iso: string): boolean;
//# sourceMappingURL=availability.d.ts.map