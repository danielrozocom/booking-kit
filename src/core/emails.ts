/**
 * Correos del flujo de reservas. Los textos están en español y se pueden
 * reemplazar por los de cada proyecto pasando otra implementación de
 * BookingEmailTemplates al servicio.
 */
import type { Booking } from "./types.js";
import type { MailMessage } from "./ports.js";
import { emailShell, type EmailBranding } from "./email.js";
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

const signature = (name: string) => `\n\n${name}`;

const fmtDate = (date: Date, timezone: string) =>
  formatDateLabel(date, timezone || "UTC");

/** Plantillas por defecto, con la marca del proyecto. */
export function defaultBookingEmails(branding: EmailBranding): BookingEmailTemplates {
  const sign = signature(branding.name);

  return {
    verification: ({ booking, dateLabel, verifyUrl }) => ({
      to: booking.email,
      subject: `Confirma tu correo · ${dateLabel}`,
      text: `Hola ${booking.name},\n\nConfirma tu correo para reservar la reunión del ${dateLabel}:\n${verifyUrl}\n\nEl enlace vence en 2 horas.${sign}\n\nEste correo fue enviado a ${booking.email}.`,
      html: emailShell({
        branding,
        title: "Confirma tu correo",
        intro: `Hola ${booking.name}, confirma tu correo para reservar la reunión del ${dateLabel}.`,
        cta: { label: "Confirmar mi correo", href: verifyUrl },
        note: "El enlace vence en 2 horas. Si no solicitaste esta reunión, ignora este correo.",
        recipient: booking.email,
      }),
    }),

    guestConfirmation: ({ booking, dateLabel, meetUrl, manageUrl, approval }) => {
      const recipients = [booking.email, ...booking.guests].join(", ");
      const title = approval ? "Solicitud recibida" : "Reunión confirmada";
      const intro = approval
        ? `Hola ${booking.name}, recibimos tu solicitud para la reunión del ${dateLabel}. Queda pendiente de aprobación y te avisaremos por correo.`
        : `Hola ${booking.name}, tu reunión quedó reservada.`;
      return {
        to: recipients,
        subject: approval ? `Solicitud recibida · ${dateLabel}` : `Reunión confirmada · ${dateLabel}`,
        text: approval
          ? `Hola ${booking.name},\n\nRecibimos tu solicitud para la reunión del ${dateLabel}. Queda pendiente de aprobación y te avisaremos por correo.${sign}`
          : `Hola ${booking.name},\n\nTu reunión quedó confirmada.\n\nFecha: ${dateLabel} (${booking.timezone})\nDuración: ${booking.duration} minutos\n${meetUrl ? `Google Meet: ${meetUrl}\n` : ""}Cancelar o reprogramar: ${manageUrl}${sign}`,
        html: emailShell({
          branding,
          title,
          intro,
          rows: [
            { label: "Fecha", value: dateLabel },
            { label: "Duración", value: `${booking.duration} minutos` },
            { label: "Zona horaria", value: booking.timezone },
          ],
          cta: !approval && meetUrl ? { label: "Entrar a la videollamada", href: meetUrl } : undefined,
          secondaryCta: approval ? undefined : { label: "Cancelar o reprogramar", href: manageUrl },
          note: approval
            ? "Te escribiremos cuando tu solicitud sea aprobada."
            : "Desde ese enlace puedes cancelar o reprogramar tu reunión.",
          recipient: recipients,
        }),
      };
    },

    ownerNewBooking: ({ booking, dateLabel, notifyEmail, approval }) => ({
      to: notifyEmail,
      subject: approval
        ? `Solicitud de reunión: ${booking.name} · ${dateLabel}`
        : `Nueva reunión: ${booking.name} · ${dateLabel}`,
      replyTo: booking.email,
      text: `${approval ? "Nueva solicitud de reunión." : "Nueva reunión agendada."}\n\nNombre: ${booking.name}\nCorreo: ${booking.email}\nTeléfono: ${booking.phone || "-"}\nInvitados: ${booking.guests.join(", ") || "-"}\nNotas: ${booking.notes || "-"}\n\nFecha: ${dateLabel} (${booking.timezone})\nDuración: ${booking.duration} minutos`,
      html: emailShell({
        branding,
        eyebrow: "Agenda",
        title: approval ? "Nueva solicitud de reunión" : "Nueva reunión agendada",
        intro: approval
          ? `${booking.name} solicitó un horario. Apruébalo o recházalo desde el panel.`
          : `${booking.name} reservó un horario.`,
        rows: [
          { label: "Fecha", value: dateLabel },
          { label: "Cliente", value: booking.name },
          { label: "Correo", value: booking.email },
          { label: "Teléfono", value: booking.phone || "-" },
          ...(booking.guests.length
            ? [{ label: "Invitados", value: booking.guests.join(", ") }]
            : []),
          ...(booking.notes ? [{ label: "Notas", value: booking.notes }] : []),
        ],
        recipient: notifyEmail,
      }),
    }),

    guestCancelled: ({ booking, dateLabel, agendaUrl, reschedule }) => {
      const title = reschedule ? "Tu reunión fue reprogramada" : "Reunión cancelada";
      const intro = reschedule
        ? `Hola ${booking.name}, liberamos tu horario del ${dateLabel}. Elige un nuevo horario cuando quieras.`
        : `Hola ${booking.name}, tu reunión del ${dateLabel} fue cancelada.`;
      return {
        to: booking.email,
        subject: `${title} · ${dateLabel}`,
        text: `${intro}\n\n${agendaUrl}${sign}`,
        html: emailShell({
          branding,
          title,
          intro,
          rows: [
            { label: "Fecha", value: dateLabel },
            { label: "Duración", value: `${booking.duration} minutos` },
          ],
          cta: reschedule ? { label: "Elegir nuevo horario", href: agendaUrl } : undefined,
          note: reschedule
            ? "Tu horario anterior ya quedó libre."
            : "Si necesitas otra fecha, puedes agendar de nuevo cuando quieras.",
          recipient: booking.email,
        }),
      };
    },

    ownerCancelled: ({ booking, dateLabel, notifyEmail, note, reschedule }) => {
      const intro = reschedule
        ? `${booking.name} (${booking.email}) va a reprogramar la reunión del ${dateLabel}. El horario quedó libre.`
        : `${booking.name} (${booking.email}) canceló la reunión del ${dateLabel}.${note ? `\nMotivo: ${note}` : ""}`;
      return {
        to: notifyEmail,
        subject: reschedule
          ? `Reprogramación: ${booking.name} · ${dateLabel}`
          : `Reunión cancelada: ${booking.name} · ${dateLabel}`,
        replyTo: booking.email,
        text: intro,
        html: emailShell({
          branding,
          title: reschedule ? "Reprogramación de reunión" : "Reunión cancelada",
          intro,
          rows: [
            { label: "Cliente", value: booking.name },
            { label: "Correo", value: booking.email },
            { label: "Fecha", value: dateLabel },
            ...(note ? [{ label: "Motivo", value: note }] : []),
          ],
          recipient: notifyEmail,
        }),
      };
    },

    guestRescheduled: ({ booking, dateLabel, manageUrl }) => {
      const recipients = [booking.email, ...booking.guests].join(", ");
      return {
        to: recipients,
        subject: `Reunión reprogramada · ${dateLabel}`,
        text: `Hola ${booking.name},\n\nTu reunión quedó para el ${dateLabel}.\n${booking.meetUrl ? `Google Meet: ${booking.meetUrl}\n` : ""}Gestionar: ${manageUrl}${sign}\n\nEste correo fue enviado a ${recipients}.`,
        html: emailShell({
          branding,
          title: "Reunión reprogramada",
          intro: `Hola ${booking.name}, tu reunión quedó para el ${dateLabel}.`,
          cta: booking.meetUrl ? { label: "Entrar a la videollamada", href: booking.meetUrl } : undefined,
          secondaryCta: { label: "Gestionar reunión", href: manageUrl },
          recipient: recipients,
        }),
      };
    },

    ownerRescheduled: ({ booking, notifyEmail, previousStart, newStart }) => ({
      to: notifyEmail,
      subject: `Reprogramación: ${booking.name} · ${fmtDate(newStart, booking.timezone)}`,
      replyTo: booking.email,
      text: `${booking.name} (${booking.email}) reprogramó su reunión.\nAntes: ${previousStart.toISOString()}\nAhora: ${newStart.toISOString()}\nInvitados: ${booking.guests.join(", ") || "-"}`,
      html: emailShell({
        branding,
        title: "Reunión reprogramada",
        intro: `${booking.name} movió su reunión.`,
        rows: [
          { label: "Cliente", value: booking.name },
          { label: "Antes", value: fmtDate(previousStart, booking.timezone) },
          { label: "Ahora", value: fmtDate(newStart, booking.timezone) },
        ],
        recipient: notifyEmail,
      }),
    }),
  };
}

export { formatDateLabel, formatTimeRange };
