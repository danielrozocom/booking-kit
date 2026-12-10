/**
 * Correos del flujo de reservas. Los textos están en español y se pueden
 * reemplazar por los de cada proyecto pasando otra implementación de
 * BookingEmailTemplates al servicio.
 */
import type { Booking } from "./types.js";
import type { MailMessage } from "./ports.js";
import { type EmailBranding } from "./email.js";
import { formatDateLabel, formatTimeRange } from "./time.js";
export type BookingEmailTemplates = {
    verification: (input: VerificationEmailInput) => MailMessage;
    guestConfirmation: (input: GuestConfirmationEmailInput) => MailMessage;
    ownerNewBooking: (input: OwnerNewBookingEmailInput) => MailMessage;
    guestCancelled: (input: GuestCancelledEmailInput) => MailMessage;
    ownerCancelled: (input: OwnerCancelledEmailInput) => MailMessage;
    guestRescheduled: (input: GuestRescheduledEmailInput) => MailMessage;
    ownerRescheduled: (input: OwnerRescheduledEmailInput) => MailMessage;
};
export type VerificationEmailInput = {
    booking: Booking;
    dateLabel: string;
    verifyUrl: string;
};
export type GuestConfirmationEmailInput = {
    booking: Booking;
    dateLabel: string;
    meetUrl: string | null;
    manageUrl: string;
    approval: boolean;
};
export type OwnerNewBookingEmailInput = {
    booking: Booking;
    dateLabel: string;
    notifyEmail: string;
    approval: boolean;
};
export type GuestCancelledEmailInput = {
    booking: Booking;
    dateLabel: string;
    agendaUrl: string;
    reschedule: boolean;
};
export type OwnerCancelledEmailInput = {
    booking: Booking;
    dateLabel: string;
    notifyEmail: string;
    note: string;
    reschedule: boolean;
};
export type GuestRescheduledEmailInput = {
    booking: Booking;
    dateLabel: string;
    manageUrl: string;
};
export type OwnerRescheduledEmailInput = {
    booking: Booking;
    notifyEmail: string;
    previousStart: Date;
    newStart: Date;
};
/** Plantillas por defecto, con la marca del proyecto. */
export declare function defaultBookingEmails(branding: EmailBranding): BookingEmailTemplates;
export { formatDateLabel, formatTimeRange };
//# sourceMappingURL=emails.d.ts.map