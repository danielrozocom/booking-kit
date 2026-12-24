/**
 * Servicio de agendamiento: orquesta disponibilidad, persistencia, correos
 * y creación de la reunión. No depende de ningún framework.
 */
import { bookedSetsFromStarts, buildAvailability, durationOptions, isSlotAvailable, monthRange, } from "./availability.js";
import { addMinutes, dateInZone, formatDateTimeLabel, formatTimeRange, } from "./time.js";
import { defaultBookingEmails } from "./emails.js";
import { BookingError } from "./errors.js";
import { isUuid, uuidv7 } from "./uuid.js";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;
const defaultLogger = {
    info: (message) => console.info(message),
    warn: (message, details) => console.warn(message, details ?? ""),
    error: (message, details) => console.error(message, details ?? ""),
};
export class BookingService {
    store;
    getSettingsSource;
    baseUrl;
    mailer;
    meeting;
    emails;
    locale;
    paths;
    logger;
    clock;
    constructor(options) {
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
    getSettings() {
        return this.getSettingsSource();
    }
    manageUrl(token) {
        return `${this.baseUrl}${this.paths.manage(token)}`;
    }
    verifyUrl(token) {
        return `${this.baseUrl}${this.paths.verify(token)}`;
    }
    agendaUrl() {
        return `${this.baseUrl}${this.paths.agenda}`;
    }
    async sendMail(message) {
        if (!message)
            return false;
        if (!this.mailer) {
            this.logger.warn(`Sin mailer configurado; correo omitido: ${message.subject}`);
            return false;
        }
        try {
            return await this.mailer.send(message);
        }
        catch (error) {
            this.logger.error(`Error enviando correo: ${message.subject}`, error);
            return false;
        }
    }
    async recordEvent(bookingId, kind, detail) {
        try {
            await this.store.recordEvent({ bookingId, kind, detail, createdAt: this.clock() });
        }
        catch (error) {
            this.logger.warn(`No se pudo registrar el evento ${kind}`, error);
        }
    }
    dateLabelFor(start, end, timezone) {
        return formatDateTimeLabel(start, end, timezone, this.locale);
    }
    /** Horarios disponibles del mes pedido (YYYY-MM) para una duración dada. */
    async getAvailability(input = {}) {
        const settings = await this.getSettings();
        const now = this.clock();
        const fallback = dateInZone(now, settings.timezone).slice(0, 7);
        const requested = input.month ?? fallback;
        const match = requested.match(MONTH_PATTERN);
        if (!match)
            throw new BookingError("invalid_request", "Mes inválido.");
        const year = Number(match[1]);
        const month = Number(match[2]);
        if (month < 1 || month > 12)
            throw new BookingError("invalid_request", "Mes inválido.");
        const durations = durationOptions(settings);
        const requestedDuration = Number(input.duration ?? settings.duration);
        const duration = durations.includes(requestedDuration)
            ? requestedDuration
            : settings.duration;
        const range = monthRange(year, month, settings.timezone);
        const starts = await this.store.listOccupiedStarts(range, now);
        const { booked, bookedPerDay } = bookedSetsFromStarts(starts, settings.timezone);
        const days = buildAvailability({ ...settings, duration }, { year, month, booked, bookedPerDay, now });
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
    async create(input) {
        const now = this.clock();
        const settings = await this.getSettings();
        const hasNameParts = input.firstName !== undefined ||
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
        if (!name || name.length < 2)
            throw new BookingError("invalid_request", "Escribe tu nombre.");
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
        const days = buildAvailability({ ...settings, duration }, { year, month, booked, bookedPerDay, now });
        if (!isSlotAvailable(days, start.toISOString())) {
            throw new BookingError("slot_unavailable", "Ese horario ya no está disponible. Elige otro.");
        }
        const end = addMinutes(start, duration);
        const id = uuidv7();
        const manageToken = uuidv7();
        const verifyToken = uuidv7();
        const requiresVerification = settings.requireEmailVerification;
        const requiresApproval = settings.requireApproval;
        const status = requiresVerification
            ? "pending"
            : requiresApproval
                ? "pending_approval"
                : "confirmed";
        let booking = {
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
        }
        catch (error) {
            this.logger.error("No se pudo insertar la reserva", error);
            throw new BookingError("conflict", "Ese horario acaba de ocuparse. Elige otro.", error);
        }
        await this.recordEvent(id, "create", { name, email, duration, status });
        let meetUrl = null;
        if (this.meeting) {
            try {
                meetUrl = await this.meeting.createMeeting({
                    title: `${name} · ${this.dateLabelFor(start, end, settings.timezone)}`,
                    description: notes || undefined,
                    start,
                    end,
                    timeZone: settings.timezone,
                });
            }
            catch (error) {
                this.logger.warn("No se pudo crear la reunión", error);
            }
            if (meetUrl) {
                booking = { ...booking, meetUrl };
                try {
                    await this.store.updateMeetUrl(id, meetUrl);
                    await this.recordEvent(id, "meet_link", { meetUrl });
                }
                catch (error) {
                    this.logger.warn("No se pudo guardar el enlace de la reunión", error);
                }
            }
        }
        const dateLabel = this.dateLabelFor(start, end, settings.timezone);
        const manageUrl = this.manageUrl(manageToken);
        if (requiresVerification) {
            const mailSent = await this.sendMail(this.emails.verification({
                booking,
                dateLabel,
                verifyUrl: this.verifyUrl(verifyToken),
            }));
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
            this.sendMail(this.emails.guestConfirmation({
                booking,
                dateLabel,
                meetUrl,
                manageUrl,
                approval: requiresApproval,
            })),
            settings.notifyEmail
                ? this.sendMail(this.emails.ownerNewBooking({
                    booking,
                    dateLabel,
                    notifyEmail: settings.notifyEmail,
                    approval: requiresApproval,
                }))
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
    async verify(input) {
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
        const status = approval ? "pending_approval" : "confirmed";
        await this.store.markEmailVerified(booking.id);
        await this.store.updateStatus(booking.id, status);
        await this.recordEvent(booking.id, "verify_email", { status });
        const updated = { ...booking, emailVerified: true, status };
        const dateLabel = this.dateLabelFor(updated.startAt, updated.endAt, updated.timezone || settings.timezone);
        const manageUrl = this.manageUrl(updated.manageToken);
        const [guestMail, ownerMail] = await Promise.all([
            this.sendMail(this.emails.guestConfirmation({
                booking: updated,
                dateLabel,
                meetUrl: updated.meetUrl,
                manageUrl,
                approval,
            })),
            settings.notifyEmail
                ? this.sendMail(this.emails.ownerNewBooking({
                    booking: updated,
                    dateLabel,
                    notifyEmail: settings.notifyEmail,
                    approval,
                }))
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
    async cancel(input) {
        const token = String(input.token ?? "");
        if (!isUuid(token))
            throw new BookingError("invalid_request", "Enlace inválido.");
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
        const dateLabel = this.dateLabelFor(booking.startAt, booking.endAt, booking.timezone || settings.timezone);
        const agendaUrl = this.agendaUrl();
        await Promise.all([
            this.sendMail(this.emails.guestCancelled({ booking, dateLabel, agendaUrl, reschedule: rescheduled })),
            settings.notifyEmail
                ? this.sendMail(this.emails.ownerCancelled({
                    booking,
                    dateLabel,
                    notifyEmail: settings.notifyEmail,
                    note,
                    reschedule: rescheduled,
                }))
                : Promise.resolve(false),
        ]);
        return { booking, dateLabel, rescheduled };
    }
    /** Mueve una reserva a otro horario validando anticipación y conflictos. */
    async reschedule(input) {
        const token = String(input.token ?? "");
        if (!isUuid(token))
            throw new BookingError("invalid_request", "Enlace inválido.");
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
            throw new BookingError("invalid_request", `Elige un horario con al menos ${settings.minNoticeHours} horas de anticipación.`);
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
        const updated = {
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
                ? this.sendMail(this.emails.ownerRescheduled({
                    booking: updated,
                    notifyEmail: settings.notifyEmail,
                    previousStart,
                    newStart: start,
                }))
                : Promise.resolve(false),
        ]);
        return { booking: updated, dateLabel, range };
    }
}
//# sourceMappingURL=service.js.map