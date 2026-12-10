/**
 * Lectura de la configuración de la agenda desde una tabla clave-valor
 * (`app_settings`). Compatible con la base que ya usa danielrozo.com.
 */
import { normalizeAvailability } from "../core/availability.js";
export class AppSettingsProvider {
    sql;
    options;
    constructor(sql, options = {}) {
        this.sql = sql;
        this.options = options;
    }
    async getAvailability() {
        const key = this.options.key ?? "availability";
        try {
            const rows = await this.sql.query(`select value from app_settings where key = $1 limit 1`, [key]);
            return normalizeAvailability(rows[0]?.value ?? null, this.options.base);
        }
        catch {
            return normalizeAvailability(null, this.options.base);
        }
    }
}
//# sourceMappingURL=settings.js.map