import type { SettingsProvider } from "../core/ports.js";
import type { AvailabilitySettings } from "../core/types.js";
import type { SqlClient } from "./sql.js";
export type AppSettingsProviderOptions = {
    /** Clave de la tabla. Por defecto "availability". */
    key?: string;
    /** Valores base del proyecto antes de aplicar lo guardado. */
    base?: AvailabilitySettings;
};
export declare class AppSettingsProvider implements SettingsProvider {
    private readonly sql;
    private readonly options;
    constructor(sql: SqlClient, options?: AppSettingsProviderOptions);
    getAvailability(): Promise<AvailabilitySettings>;
}
//# sourceMappingURL=settings.d.ts.map