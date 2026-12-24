import { type BookingEmailTemplates } from "./emails.js";
import type { EmailBranding } from "./email.js";
import type { AvailabilitySettings, Booking, SlotDay } from "./types.js";
import type { BookingStore, Logger, Mailer, MeetingProvider, SettingsProvider } from "./ports.js";
export type SettingsSource = SettingsProvider | (() => Promise<AvailabilitySettings>);
export type BookingPaths = {
    /** Ruta de la página de agenda. Por defecto "/agenda". */
    agenda?: string;
    /** Ruta de gestión de una reserva a partir de su token. */
    manage?: (token: string) => string;
    /** Ruta de confirmación de correo a partir de su token. */
    verify?: (token: string) => string;
};
export type BookingServiceOptions = {
    store: BookingStore;
    settings: SettingsSource;
    /** Origen público del sitio, sin barra final: "https://mi-sitio.com". */
    baseUrl: string;
    mailer?: Mailer;
    meeting?: MeetingProvider;
    branding?: EmailBranding;
    emails?: BookingEmailTemplates;
    locale?: string;
    paths?: BookingPaths;
    logger?: Logger;
    /** Reloj inyectable para pruebas. */
    clock?: () => Date;
};
export type AvailabilityResult = {
    timezone: string;
    title: string;
    duration: number;
    durations: number[];
    requireApproval: boolean;
    month: string;
    days: SlotDay[];
};
export type CreateBookingInput = {
    start?: unknown;
    name?: unknown;
    firstName?: unknown;
    secondName?: unknown;
    firstSurname?: unknown;
    secondSurname?: unknown;
    email?: unknown;
    phone?: unknown;
    notes?: unknown;
    guests?: unknown;
    duration?: unknown;
};
export type CreateBookingResult = {
    booking: Booking;
    mailSent: boolean;
    /** La reserva espera confirmación de correo. */
    pending: boolean;
    /** La reserva espera aprobación del dueño. */
    approval: boolean;
    dateLabel: string;
    manageUrl: string;
    meetUrl: string | null;
};
export type CancelBookingInput = {
    token?: unknown;
    reason?: unknown;
    note?: unknown;
};
export type CancelBookingResult = {
    booking: Booking;
    dateLabel: string;
    rescheduled: boolean;
};
export type RescheduleBookingInput = {
    token?: unknown;
    start?: unknown;
};
export type RescheduleBookingResult = {
    booking: Booking;
    dateLabel: string;
    range: string;
};
export type VerifyBookingInput = {
    token?: unknown;
};
export type VerifyBookingResult = {
    booking: Booking;
    /** El enlace ya se había usado antes. */
    alreadyVerified: boolean;
    /** La confirmación dejó la reserva pendiente de aprobación. */
    approvalPending: boolean;
    /** La confirmación dejó la reserva confirmada. */
    confirmedNow: boolean;
    mailSent: boolean;
};
export declare class BookingService {
    private readonly store;
    private readonly getSettingsSource;
    private readonly baseUrl;
    private readonly mailer?;
    private readonly meeting?;
    private readonly emails;
    private readonly locale;
    private readonly paths;
    private readonly logger;
    private readonly clock;
    constructor(options: BookingServiceOptions);
    private getSettings;
    private manageUrl;
    private verifyUrl;
    private agendaUrl;
    private sendMail;
    private recordEvent;
    private dateLabelFor;
    /** Horarios disponibles del mes pedido (YYYY-MM) para una duración dada. */
    getAvailability(input?: {
        month?: string;
        duration?: number;
    }): Promise<AvailabilityResult>;
    /** Crea una reserva validando cupo, duración y reglas de la agenda. */
    create(input: CreateBookingInput): Promise<CreateBookingResult>;
    /** Confirma el correo de una reserva pendiente y avisa al cliente y al dueño. */
    verify(input: VerifyBookingInput): Promise<VerifyBookingResult>;
    /** Cancela (o libera para reprogramar) una reserva desde su enlace de gestión. */
    cancel(input: CancelBookingInput): Promise<CancelBookingResult>;
    /** Mueve una reserva a otro horario validando anticipación y conflictos. */
    reschedule(input: RescheduleBookingInput): Promise<RescheduleBookingResult>;
}
//# sourceMappingURL=service.d.ts.map