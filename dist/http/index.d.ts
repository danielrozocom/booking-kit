import type { BookingService } from "../core/service.js";
export type BookingHttpHandlers = {
    availability: (request: Request) => Promise<Response>;
    create: (request: Request) => Promise<Response>;
    cancel: (request: Request) => Promise<Response>;
    reschedule: (request: Request) => Promise<Response>;
    verify: (request: Request) => Promise<Response>;
};
/** Crea los manejadores HTTP que envuelven un BookingService. */
export declare function createBookingHttpHandlers(service: BookingService): BookingHttpHandlers;
//# sourceMappingURL=index.d.ts.map