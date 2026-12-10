/**
 * Manejadores HTTP basados en Request/Response estándar. Funcionan en
 * Astro, SvelteKit, Next.js, Hono, Bun, Deno y Workers sin adaptador extra.
 */
import { BookingError } from "../core/errors.js";
const json = (body, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
});
async function readJson(request) {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
        throw new BookingError("invalid_request", "Solicitud inválida.");
    }
    return body;
}
function errorResponse(error) {
    if (error instanceof BookingError) {
        return json({ error: error.message, code: error.code }, error.status);
    }
    console.error("Booking HTTP error:", error);
    return json({ error: "Error inesperado." }, 500);
}
/** Crea los manejadores HTTP que envuelven un BookingService. */
export function createBookingHttpHandlers(service) {
    return {
        async availability(request) {
            try {
                const url = new URL(request.url);
                const result = await service.getAvailability({
                    month: url.searchParams.get("month") ?? undefined,
                    duration: url.searchParams.get("duration")
                        ? Number(url.searchParams.get("duration"))
                        : undefined,
                });
                return json(result);
            }
            catch (error) {
                return errorResponse(error);
            }
        },
        async create(request) {
            try {
                const body = await readJson(request);
                const result = await service.create(body);
                return json({
                    ok: true,
                    mailSent: result.mailSent,
                    pending: result.pending,
                    approval: result.approval,
                    booking: {
                        id: result.booking.id,
                        start: result.booking.startAt.toISOString(),
                        end: result.booking.endAt.toISOString(),
                        dateLabel: result.dateLabel,
                        meetUrl: result.meetUrl,
                        manageUrl: result.manageUrl,
                    },
                });
            }
            catch (error) {
                return errorResponse(error);
            }
        },
        async cancel(request) {
            try {
                const body = await readJson(request);
                const result = await service.cancel({
                    token: body.token,
                    reason: body.reason,
                    note: body.note,
                });
                return json({ ok: true, name: result.booking.name, dateLabel: result.dateLabel });
            }
            catch (error) {
                return errorResponse(error);
            }
        },
        async reschedule(request) {
            try {
                const body = await readJson(request);
                const result = await service.reschedule({ token: body.token, start: body.start });
                return json({
                    ok: true,
                    dateLabel: result.dateLabel,
                    range: result.range,
                    start: result.booking.startAt.toISOString(),
                });
            }
            catch (error) {
                return errorResponse(error);
            }
        },
        async verify(request) {
            try {
                const body = await readJson(request);
                const result = await service.verify({ token: body.token });
                return json({
                    ok: true,
                    status: result.booking.status,
                    alreadyVerified: result.alreadyVerified,
                    approvalPending: result.approvalPending,
                    confirmedNow: result.confirmedNow,
                });
            }
            catch (error) {
                return errorResponse(error);
            }
        },
    };
}
//# sourceMappingURL=index.js.map