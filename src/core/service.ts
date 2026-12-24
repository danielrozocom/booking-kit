/**
 * Servicio de agendamiento: orquesta disponibilidad, persistencia, correos
 * y creación de la reunión. No depende de ningún framework.
 */
import {
  bookedSetsFromStarts,
  buildAvailability,
  durationOptions,
  isSlotAvailable,
  monthRange,
} from "./availability.js";
import {
  addMinutes,
  dateInZone,
  formatDateTimeLabel,
  formatTimeRange,
} from "./time.js";
import { defaultBookingEmails, type BookingEmailTemplates } from "./emails.js";
import type { EmailBranding } from "./email.js";
import { BookingError } from "./errors.js";
import { isUuid, uuidv7 } from "./uuid.js";
import type {
  AvailabilitySettings,
  Booking,
  BookingStatus,
  SlotDay,
} from "./types.js";
import type {
  BookingStore,
  Logger,
  MailMessage,
  Mailer,
  MeetingProvider,
  SettingsProvider,
} from "./ports.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

const defaultLogger: Logger = {
  info: (message) => console.info(message),
  warn: (message, details) => console.warn(message, details ?? ""),
  error: (message, details) => console.error(message, details ?? ""),
};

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

export type VerifyBookingInput = { token?: unknown };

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

export class BookingService {
  private readonly store: BookingStore;
  private readonly getSettingsSource: () => Promise<AvailabilitySettings>;
  private readonly baseUrl: string;
  private readonly mailer?: Mailer;
  private readonly meeting?: MeetingProvider;
  private readonly emails: BookingEmailTemplates;
  private readonly locale: string;
  private readonly paths: Required<BookingPaths>;
  private readonly logger: Logger;
  private readonly clock: () => Date;

  constructor(options: BookingServiceOptions) {
    this.store = options.store;
    const settingsSource = options.settings;
    this.getSettingsSource =
      typeof settingsSource === "function"
        ? settingsSource
        : () => settingsSource.getAvailability();
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.mailer = options.mailer;
    this.meeting = options.meeting;
    this.emails =
      options.emails ??
      defaultBookingEmails(options.branding ?? { name: "Agenda" });
    this.locale = options.locale ?? "es-CO";
    this.paths = {
      agenda: options.paths?.agenda ?? "/agenda",
      manage: options.paths?.manage ?? ((token) => `/agenda/${token}`),
      verify: options.paths?.verify ?? ((token) => `/agenda/confirmar/${token}`),
    };
    this.logger = options.logger ?? defaultLogger;
    this.clock = options.clock ?? (() => new Date());
  }

  private getSettings(): Promise<AvailabilitySettings> {
    return this.getSettingsSource();
  }

  private manageUrl(token: string): string {
    return `${this.baseUrl}${this.paths.manage(token)}`;
  }

  private verifyUrl(token: string): string {
    return `${this.baseUrl}${this.paths.verify(token)}`;
  }

  private agendaUrl(): string {
    return `${this.baseUrl}${this.paths.agenda}`;
  }

  private async sendMail(message: MailMessage | null | undefined): Promise<boolean> {
    if (!message) return false;
    if (!this.mailer) {
      this.logger.warn(`Sin mailer configurado; correo omitido: ${message.subject}`);
      return false;
    }
    try {
      return await this.mailer.send(message);
    } catch (error) {
      this.logger.error(`Error enviando correo: ${message.subject}`, error);
      return false;
    }
  }

  private async recordEvent(
    bookingId: string,
    kind: string,
    detail?: unknown,
  ): Promise<void> {
    try {
      await this.store.recordEvent({ bookingId, kind, detail, createdAt: this.clock() });
    } catch (error) {
      this.logger.warn(`No se pudo registrar el evento ${kind}`, error);
    }
  }

  private dateLabelFor(start: Date, end: Date, timezone: string): string {
    return formatDateTimeLabel(start, end, timezone, this.locale);
  }

  /** Horarios disponibles del mes pedido (YYYY-MM) para una duración dada. */
  async getAvailability(input: { month?: string; duration?: number } = {}): Promise<AvailabilityResult> {
    const settings = await this.getSettings();
    const now = this.clock();
    const fallback = dateInZone(now, settings.timezone).slice(0, 7);
    const requested = input.month ?? fallback;
    const match = requested.match(MONTH_PATTERN);
    if (!match) throw new BookingError("invalid_request", "Mes inválido.");

    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) throw new BookingError("invalid_request", "Mes inválido.");

    const durations = durationOptions(settings);
    const requestedDuration = Number(input.duration ?? settings.duration);
    const duration = durations.includes(requestedDuration)
      ? requestedDuration
      : settings.duration;

    const range = monthRange(year, month, settings.timezone);
    const starts = await this.store.listOccupiedStarts(range, now);
    const { booked, bookedPerDay } = bookedSetsFromStarts(starts, settings.timezone);
    const days = buildAvailability(
      { ...settings, duration },
      { year, month, booked, bookedPerDay, now },
    );

    return {
      timezone: settings.timezone,
      title: settings.title,
      duration,
      durations,
      requireApproval: settings.requireApproval,
      month: `${year}-${String(month).padStart(2, "0")}`,
      days,
    };
  }

  /** Crea una reserva validando cupo, duración y reglas de la agenda. */
  async create(input: CreateBookingInput): Promise<CreateBookingResult> {
    const now = this.clock();
    const settings = await this.getSettings();

    const hasNameParts =
      input.firstName !== undefined ||
      input.secondName !== undefined ||
      input.firstSurname !== undefined ||
      input.secondSurname !== undefined;
    const firstName = hasNameParts ? String(input.firstName ?? "").trim() : "";
    const secondName = hasNameParts ? String(input.secondName ?? "").trim() : "";
    const firstSurname = hasNameParts ? String(input.firstSurname ?? "").trim() : "";
    const secondSurname = hasNameParts ? String(input.secondSurname ?? "").trim() : "";
    const name = hasNameParts
      ? [firstName, secondName, firstSurname, secondSurname].filter(Boolean).join(" ")
      : String(input.name ?? "").trim();
    const email = String(input.email ?? "").trim().toLowerCase();
    const phone = String(input.phone ?? "").trim();
    const notes = String(input.notes ?? "").trim();
    const guests = String(input.guests ?? "")
      .split(/[,;\s]+/)
      .map((value) => value.trim().toLowerCase())
      .filter((value) => EMAIL_PATTERN.test(value) && value !== email)
      .slice(0, 10);
    const start = input.start instanceof Date ? input.start : new Date(String(input.start ?? ""));

    if (hasNameParts && (!firstName || !firstSurname)) {
      throw new BookingError("invalid_request", "Escribe el primer nombre y el primer apellido.");
    }
    if (!name || name.length < 2) throw new BookingError("invalid_request", "Escribe tu nombre.");
    if (!EMAIL_PATTERN.test(email)) {
      throw new BookingError("invalid_request", "Escribe un correo válido.");
    }
    if (Number.isNaN(start.getTime())) {
      throw new BookingError("invalid_request", "Horario inválido.");
    }

    const durations = durationOptions(settings);
    const requestedDuration = Number(input.duration ?? settings.duration);
    const duration = durations.includes(requestedDuration)
      ? requestedDuration
      : settings.duration;

    const year = Number(dateInZone(start, settings.timezone).slice(0, 4));
    const month = Number(dateInZone(start, settings.timezone).slice(5, 7));
    const range = monthRange(year, month, settings.timezone);
    const starts = await this.store.listOccupiedStarts(range, now);
    const { booked, bookedPerDay } = bookedSetsFromStarts(starts, settings.timezone);
    const days = buildAvailability(
      { ...settings, duration },
      { year, month, booked, bookedPerDay, now },
    );
    if (!isSlotAvailable(days, start.toISOString())) {
      throw new BookingError("slot_unavailable", "Ese horario ya no está disponible. Elige otro.");
    }

    const end = addMinutes(start, duration);
    const id = uuidv7();
    const manageToken = uuidv7();
    const verifyToken = uuidv7();
    const requiresVerification = settings.requireEmailVerification;
    const requiresApproval = settings.requireApproval;
    const status: BookingStatus = requiresVerification
      ? "pending"
      : requiresApproval
        ? "pending_approval"
        : "confirmed";

    let booking: Booking = {
      id,
      name,
      email,
      phone: phone || null,
      guests,
      notes: notes || null,
      startAt: start,
      endAt: end,
      duration,
      timezone: settings.timezone,
      status,
      meetUrl: null,
      manageToken,
      verifyToken,
      emailVerified: !requiresVerification,
      createdAt: now,
      cancelledAt: null,
      rescheduleCount: 0,
      lastRescheduledAt: null,
    };

    try {
      await this.store.insertBooking({
        id,
        name,
        firstName: hasNameParts ? firstName || null : undefined,
        secondName: hasNameParts ? secondName || null : undefined,
        firstSurname: hasNameParts ? firstSurname || null : undefined,
        secondSurname: hasNameParts ? secondSurname || null : undefined,
        email,
        phone: booking.phone,
        guests,
        notes: booking.notes,
        startAt: start,
        endAt: end,
        duration,
        timezone: settings.timezone,
        status,
        meetUrl: null,
        manageToken,
        verifyToken,
        emailVerified: booking.emailVerified,
      });
    } catch (error) {
      this.logger.error("No se pudo insertar la reserva", error);
      throw new BookingError("conflict", "Ese horario acaba de ocuparse. Elige otro.", error);
    }

    await this.recordEvent(id, "create", { name, email, duration, status });

    let meetUrl: string | null = null;
    if (this.meeting) {
      try {
        meetUrl = await this.meeting.createMeeting({
          title: `${name} · ${this.dateLabelFor(start, end, settings.timezone)}`,
          description: notes || undefined,
          start,
          end,
          timeZone: settings.timezone,
        });
      } catch (error) {
        this.logger.warn("No se pudo crear la reunión", error);
      }
      if (meetUrl) {
        booking = { ...booking, meetUrl };
        try {
          await this.store.updateMeetUrl(id, meetUrl);
          await this.recordEvent(id, "meet_link", { meetUrl });
        } catch (error) {
          this.logger.warn("No se pudo guardar el enlace de la reunión", error);
        }
      }
    }

    const dateLabel = this.dateLabelFor(start, end, settings.timezone);
    const manageUrl = this.manageUrl(manageToken);

    if (requiresVerification) {
      const mailSent = await this.sendMail(
        this.emails.verification({
          booking,
          dateLabel,
          verifyUrl: this.verifyUrl(verifyToken),
        }),
      );
      return {
        booking,
        mailSent,
        pending: true,
        approval: false,
        dateLabel,
        manageUrl: "",
        meetUrl: null,
      };
    }

    const [guestMail, ownerMail] = await Promise.all([
      this.sendMail(
        this.emails.guestConfirmation({
          booking,
          dateLabel,
          meetUrl,
          manageUrl,
          approval: requiresApproval,
        }),
      ),
      settings.notifyEmail
        ? this.sendMail(
            this.emails.ownerNewBooking({
              booking,
              dateLabel,
              notifyEmail: settings.notifyEmail,
              approval: requiresApproval,
            }),
          )
        : Promise.resolve(false),
    ]);

    return {
      booking,
      mailSent: guestMail || ownerMail,
      pending: requiresApproval,
      approval: requiresApproval,
      dateLabel,
      manageUrl: requiresApproval ? "" : manageUrl,
      meetUrl: requiresApproval ? null : meetUrl,
    };
  }

  /** Confirma el correo de una reserva pendiente y avisa al cliente y al dueño. */
  async verify(input: VerifyBookingInput): Promise<VerifyBookingResult> {
    const token = String(input.token ?? "");
    if (!isUuid(token)) {
      throw new BookingError("invalid_request", "Enlace de confirmación inválido.");
    }

    const booking = await this.store.findByVerifyToken(token);
    if (!booking || booking.status === "cancelled") {
      throw new BookingError("not_found", "Este enlace de confirmación no existe o ya fue usado.");
    }

    if (booking.emailVerified || booking.status !== "pending") {
      return {
        booking,
        alreadyVerified: true,
        approvalPending: booking.status === "pending_approval",
        confirmedNow: booking.status === "confirmed",
        mailSent: false,
      };
    }

    const settings = await this.getSettings();
    const approval = settings.requireApproval;
    const status: BookingStatus = approval ? "pending_approval" : "confirmed";

    await this.store.markEmailVerified(booking.id);
    await this.store.updateStatus(booking.id, status);
    await this.recordEvent(booking.id, "verify_email", { status });

    const updated: Booking = { ...booking, emailVerified: true, status };
    const dateLabel = this.dateLabelFor(updated.startAt, updated.endAt, updated.timezone || settings.timezone);
    const manageUrl = this.manageUrl(updated.manageToken);

    const [guestMail, ownerMail] = await Promise.all([
      this.sendMail(
        this.emails.guestConfirmation({
          booking: updated,
          dateLabel,
          meetUrl: updated.meetUrl,
          manageUrl,
          approval,
        }),
      ),
      settings.notifyEmail
        ? this.sendMail(
            this.emails.ownerNewBooking({
              booking: updated,
              dateLabel,
              notifyEmail: settings.notifyEmail,
              approval,
            }),
          )
        : Promise.resolve(false),
    ]);

    return {
      booking: updated,
      alreadyVerified: false,
      approvalPending: approval,
      confirmedNow: !approval,
      mailSent: guestMail || ownerMail,
    };
  }

  /** Cancela (o libera para reprogramar) una reserva desde su enlace de gestión. */
  async cancel(input: CancelBookingInput): Promise<CancelBookingResult> {
    const token = String(input.token ?? "");
    if (!isUuid(token)) throw new BookingError("invalid_request", "Enlace inválido.");

    const note = String(input.note ?? "").trim().slice(0, 300);
    const rescheduled = input.reason === "reschedule";
    const booking = await this.store.cancelByManageToken(token);
    if (!booking) {
      throw new BookingError("not_found", "La reunión no existe o ya fue cancelada.");
    }

    await this.recordEvent(booking.id, rescheduled ? "cancel_for_reschedule" : "cancel", {
      note,
      rescheduled,
    });

    const settings = await this.getSettings();
    const dateLabel = this.dateLabelFor(
      booking.startAt,
      booking.endAt,
      booking.timezone || settings.timezone,
    );
    const agendaUrl = this.agendaUrl();

    await Promise.all([
      this.sendMail(
        this.emails.guestCancelled({ booking, dateLabel, agendaUrl, reschedule: rescheduled }),
      ),
      settings.notifyEmail
        ? this.sendMail(
            this.emails.ownerCancelled({
              booking,
              dateLabel,
              notifyEmail: settings.notifyEmail,
              note,
              reschedule: rescheduled,
            }),
          )
        : Promise.resolve(false),
    ]);

    return { booking, dateLabel, rescheduled };
  }

  /** Mueve una reserva a otro horario validando anticipación y conflictos. */
  async reschedule(input: RescheduleBookingInput): Promise<RescheduleBookingResult> {
    const token = String(input.token ?? "");
    if (!isUuid(token)) throw new BookingError("invalid_request", "Enlace inválido.");

    const start = input.start instanceof Date ? input.start : new Date(String(input.start ?? ""));
    if (Number.isNaN(start.getTime())) {
      throw new BookingError("invalid_request", "Horario inválido.");
    }

    const booking = await this.store.findByManageToken(token);
    if (!booking || booking.status === "cancelled") {
      throw new BookingError("not_found", "La reunión no existe o fue cancelada.");
    }

    const settings = await this.getSettings();
    const now = this.clock();
    if (start.getTime() < now.getTime() + settings.minNoticeHours * 3_600_000) {
      throw new BookingError(
        "invalid_request",
        `Elige un horario con al menos ${settings.minNoticeHours} horas de anticipación.`,
      );
    }
    if (start.getTime() > now.getTime() + settings.maxDaysAhead * 86_400_000) {
      throw new BookingError("invalid_request", "Ese horario está demasiado lejos en el calendario.");
    }

    const duration = booking.duration || settings.duration;
    const end = addMinutes(start, duration);
    if (await this.store.hasConflict(start, end, booking.id)) {
      throw new BookingError("conflict", "Ese horario ya está ocupado. Elige otro.");
    }

    const previousStart = booking.startAt;
    await this.store.reschedule(booking.id, start, end, settings.timezone);
    await this.recordEvent(booking.id, "reschedule", {
      from: previousStart.toISOString(),
      to: start.toISOString(),
      timezone: settings.timezone,
    });

    const updated: Booking = {
      ...booking,
      startAt: start,
      endAt: end,
      timezone: settings.timezone,
      rescheduleCount: booking.rescheduleCount + 1,
      lastRescheduledAt: now,
    };
    const dateLabel = this.dateLabelFor(start, end, updated.timezone);
    const range = formatTimeRange(start, end, updated.timezone, this.locale);
    const manageUrl = this.manageUrl(updated.manageToken);

    await Promise.all([
      this.sendMail(this.emails.guestRescheduled({ booking: updated, dateLabel, manageUrl })),
      settings.notifyEmail
        ? this.sendMail(
            this.emails.ownerRescheduled({
              booking: updated,
              notifyEmail: settings.notifyEmail,
              previousStart,
              newStart: start,
            }),
          )
        : Promise.resolve(false),
    ]);

    return { booking: updated, dateLabel, range };
  }
}
