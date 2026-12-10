/**
 * Adaptador de Google Calendar para crear eventos con conferencia Meet.
 * Usa fetch, así que funciona en Node 18+, Bun y edge runtimes.
 */
import type { MeetingProvider } from "../core/ports.js";
export type GoogleMeetCredentials = {
    clientId: string;
    clientSecret: string;
    refreshToken: string;
    /** Id del calendario. Por defecto "primary". */
    calendarId?: string;
};
/**
 * Devuelve un MeetingProvider que crea el evento con Google Meet y retorna
 * el enlace de la videollamada, o null si no hay credenciales o falla.
 */
export declare function createGoogleMeetProvider(credentials: GoogleMeetCredentials): MeetingProvider;
//# sourceMappingURL=index.d.ts.map