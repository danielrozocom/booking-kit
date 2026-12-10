/**
 * Esquema SQL del agendamiento. Las sentencias son idempotentes, así que se
 * pueden ejecutar en cada arranque para crear o actualizar las tablas.
 *
 * Compatible con bases existentes: no renombra ni elimina datos.
 */
export declare const BOOKING_SCHEMA_STATEMENTS: readonly string[];
/** Tabla de clave-valor donde el sitio guarda la configuración de la agenda. */
export declare const SETTINGS_SCHEMA_STATEMENTS: readonly string[];
//# sourceMappingURL=schema.d.ts.map