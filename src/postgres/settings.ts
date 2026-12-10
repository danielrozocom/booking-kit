/**
 * Lectura de la configuración de la agenda desde una tabla clave-valor
 * (`app_settings`). Compatible con la base que ya usa danielrozo.com.
 */
import { normalizeAvailability } from "../core/availability.js";
import type { SettingsProvider } from "../core/ports.js";
import type { AvailabilitySettings } from "../core/types.js";
import type { SqlClient } from "./sql.js";

export type AppSettingsProviderOptions = {
  /** Clave de la tabla. Por defecto "availability". */
  key?: string;
  /** Valores base del proyecto antes de aplicar lo guardado. */
  base?: AvailabilitySettings;
};

export class AppSettingsProvider implements SettingsProvider {
  constructor(
    private readonly sql: SqlClient,
    private readonly options: AppSettingsProviderOptions = {},
  ) {}

  async getAvailability(): Promise<AvailabilitySettings> {
    const key = this.options.key ?? "availability";
    try {
      const rows = await this.sql.query<{ value: unknown }>(
        `select value from app_settings where key = $1 limit 1`,
        [key],
      );
      return normalizeAvailability(rows[0]?.value ?? null, this.options.base);
    } catch {
      return normalizeAvailability(null, this.options.base);
    }
  }
}
