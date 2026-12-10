# @danielrozo/booking-kit

Motor de agendamiento reutilizable para JavaScript/TypeScript: disponibilidad por franjas, reservas con verificación de correo, aprobación, cancelación, reprogramación, correos y reuniones de Google Meet.

- **Sin framework**: el núcleo es TypeScript puro y los manejadores HTTP usan `Request`/`Response` estándar (Astro, SvelteKit, Next.js, Hono, Bun, Deno, Workers…).
- **Sin dependencias de runtime**: solo `Intl`, `fetch` y `crypto` del entorno.
- **Con puertos y adaptadores**: tú decides la base de datos, el correo y el proveedor de reuniones. El kit trae adaptadores listos para Postgres, SMTP vía tu mailer y Google Meet.

## Instalación

```bash
bun add github:danielrozocom/booking-kit
# o
npm install github:danielrozocom/booking-kit
```

## Arquitectura

```
src/
├── core/          # motor puro: disponibilidad, servicio, tipos, correos
├── postgres/      # esquema SQL, repositorio y settings
├── google/        # adaptador de Google Calendar/Meet
└── http/          # manejadores Request → Response
```

El `BookingService` orquesta todo a través de puertos:

| Puerto            | Para qué sirve                          |
| ----------------- | --------------------------------------- |
| `BookingStore`    | Persistir y consultar reservas           |
| `SettingsProvider`| Leer la configuración de la agenda       |
| `Mailer`          | Enviar correos                          |
| `MeetingProvider` | Crear la reunión y obtener su enlace     |
| `Logger`          | Registrar avisos y errores              |

## Ejemplo rápido (Postgres)

```ts
import postgres from "postgres";
import { BookingService } from "@danielrozo/booking-kit";
import {
  AppSettingsProvider,
  BOOKING_SCHEMA_STATEMENTS,
  PostgresBookingStore,
  fromPostgresJs,
} from "@danielrozo/booking-kit/postgres";
import { createGoogleMeetProvider } from "@danielrozo/booking-kit/google";

const client = postgres(process.env.DATABASE_URL!);
const sql = fromPostgresJs(client);

for (const statement of BOOKING_SCHEMA_STATEMENTS) {
  await client.unsafe(statement);
}

const service = new BookingService({
  store: new PostgresBookingStore(sql),
  settings: new AppSettingsProvider(sql, {
    base: { ...miConfiguracionBase },
  }),
  mailer: {
    async send(message) {
      await miProveedorDeCorreo(message);
      return true;
    },
  },
  meeting: createGoogleMeetProvider({
    clientId: process.env.GOOGLE_CLIENT_ID!,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    refreshToken: process.env.GOOGLE_REFRESH_TOKEN!,
    calendarId: "primary",
  }),
  baseUrl: "https://mi-sitio.com",
  branding: { name: "Mi Negocio", accentColor: "#297efd" },
  paths: {
    agenda: "/agenda",
    manage: (token) => `/agenda/${token}`,
    verify: (token) => `/agenda/confirmar/${token}`,
  },
});
```

### Manejadores HTTP

```ts
import { createBookingHttpHandlers } from "@danielrozo/booking-kit/http";

const handlers = createBookingHttpHandlers(service);

// En Astro:
export const GET = ({ request }) => handlers.availability(request);
export const POST = ({ request }) => handlers.create(request);
```

Rutas sugeridas: `availability` (`GET`), `create`, `cancel`, `reschedule` y `verify` (`POST` con JSON).

## Flujo de una reserva

1. El cliente consulta la disponibilidad del mes.
2. Al reservar, el kit vuelve a validar el cupo y crea la reserva.
3. Si `requireEmailVerification` está activo, la reserva queda `pending` hasta abrir el enlace de verificación.
4. Si `requireApproval` está activo, queda `pending_approval` hasta que el dueño la apruebe.
5. El cliente puede cancelar o reprogramar desde el enlace de gestión.

Estados: `pending`, `pending_approval`, `confirmed`, `cancelled`, `rejected`.

## Configuración de la agenda

`AvailabilitySettings` controla días y franjas horarias, duración mínima/máxima y su paso, margen entre reuniones, anticipación mínima, ventana máxima, cupo por día, fechas bloqueadas (puntuales o anuales), verificación de correo, aprobación y correo de notificación.

```ts
import { DEFAULT_AVAILABILITY, normalizeAvailability } from "@danielrozo/booking-kit";

const settings = normalizeAvailability({
  timezone: "America/Bogota",
  duration: 30,
  days: [
    { day: 1, ranges: [{ start: "09:00", end: "12:00" }, { start: "14:00", end: "17:00" }] },
  ],
}, DEFAULT_AVAILABILITY);
```

## Correos personalizados

Los textos por defecto están en español y se pueden reemplazar:

```ts
import { defaultBookingEmails } from "@danielrozo/booking-kit";

const emails = defaultBookingEmails({ name: "Mi Negocio" });
emails.guestConfirmation = (input) => ({
  to: input.booking.email,
  subject: `Tu cita del ${input.dateLabel}`,
  text: `¡Hola ${input.booking.name}! Te esperamos.`,
});
// pasa { emails } a BookingService
```

## Google Meet

`createGoogleMeetProvider` usa un refresh token de OAuth para crear el evento con conferencia Meet. Si las credenciales faltan o la API falla, el kit genera la reserva igual sin enlace de reunión.

## Base de datos

`BOOKING_SCHEMA_STATEMENTS` crea (de forma idempotente) las tablas `bookings` y `booking_events`, e incluye las columnas e índices que usa el kit. `SETTINGS_SCHEMA_STATEMENTS` crea `app_settings` si tu proyecto no la tiene.

También puedes implementar `BookingStore` con otra base de datos: solo necesitas los métodos del puerto.

## Desarrollo

```bash
bun install
bun test        # pruebas del motor, servicio y adaptadores
bun run build   # compila a dist/ (salida comprometida para github:)
bun run check   # verificación de tipos
```

## Licencia

MIT © Daniel Rozo
