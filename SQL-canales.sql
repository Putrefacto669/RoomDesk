-- ============================================================
-- RoomDesk — Config. Canal: tabla de canales de reserva
-- Ejecutar en Supabase → SQL Editor
-- ============================================================

create table if not exists channels (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  name        text not null,
  is_active   boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

-- RLS: de momento se deja permisiva (igual que el resto de tablas de la app,
-- que no tienen RLS). Con la API key service_role se omite igualmente.
alter table channels enable row level security;

create policy "channels: read"  on channels for select using (true);
create policy "channels: write" on channels for all using (true) with check (true);

-- Si YA ejecutaste la versión anterior (con la política restrictiva "write admin"),
-- corre esta línea para sustituirla por la permisiva:
--   drop policy if exists "channels: write admin" on channels;
--   create policy "channels: write" on channels for all using (true) with check (true);

-- Canales iniciales por propiedad (ajusta a tus propiedades reales si difieren)
insert into channels (property_id, name, is_active, sort_order) values
  ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'Booking.com',  true, 1),
  ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'Airbnb',       true, 2),
  ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'Directo Web',  true, 3),
  ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'Directo',      true, 4),
  ('b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'Booking.com',  true, 1),
  ('b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'Airbnb',       true, 2),
  ('b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'Directo Web',  true, 3),
  ('b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'Directo',      true, 4)
on conflict do nothing;