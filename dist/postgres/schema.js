/**
 * Esquema SQL del agendamiento. Las sentencias son idempotentes, así que se
 * pueden ejecutar en cada arranque para crear o actualizar las tablas.
 *
 * Compatible con la base que ya usa danielrozo.com: no renombra ni elimina
 * datos existentes.
 */
export const BOOKING_SCHEMA_STATEMENTS = [
    `create table if not exists bookings (
    id uuid primary key,
    name text not null,
    email text not null,
    phone text,
    company text,
    service text,
    notes text,
    guests text,
    start_at timestamptz not null,
    end_at timestamptz not null,
    duration integer not null default 30,
    timezone text not null default 'America/Bogota',
    status text not null default 'confirmed',
    meet_url text,
    manage_token uuid not null,
    verify_token uuid,
    email_verified boolean not null default true,
    created_at timestamptz not null default now(),
    cancelled_at timestamptz
  )`,
    `do $$
    begin
      if exists (
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'bookings' and column_name = 'cancel_token'
      ) and not exists (
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'bookings' and column_name = 'manage_token'
      ) then
        alter table bookings rename column cancel_token to manage_token;
      end if;
    end $$`,
    `alter table bookings add column if not exists verify_token uuid`,
    `alter table bookings add column if not exists email_verified boolean not null default true`,
    `alter table bookings add column if not exists reschedule_count integer not null default 0`,
    `alter table bookings add column if not exists last_rescheduled_at timestamptz`,
    `alter table bookings add column if not exists guests text`,
    `create index if not exists bookings_start_idx on bookings (start_at)`,
    `create unique index if not exists bookings_confirmed_slot_idx on bookings (start_at) where status = 'confirmed'`,
    `create table if not exists booking_events (
    id bigserial primary key,
    booking_id uuid not null references bookings(id) on delete cascade,
    kind text not null,
    detail jsonb,
    created_at timestamptz not null default now()
  )`,
    `create index if not exists booking_events_booking_idx on booking_events (booking_id, created_at desc)`,
];
/** Tabla de clave-valor donde el sitio guarda la configuración de la agenda. */
export const SETTINGS_SCHEMA_STATEMENTS = [
    `create table if not exists app_settings (
    key text primary key,
    value jsonb not null,
    updated_at timestamptz not null default now()
  )`,
];
//# sourceMappingURL=schema.js.map