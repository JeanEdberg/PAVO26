-- 7POLLITOS - PAVO · Esquema para Supabase
-- Pegar completo en: Supabase Dashboard -> SQL Editor -> New query -> Run

-- ---------------------------------------------------------------------------
-- 1. Documento de estado de la aplicación (un solo registro: 'principal')
--    Guarda pedidos, guías, matadas, viajes, despachos, abonos, clientes,
--    choferes, colaboradores, carros, usuarios y configuración.
-- ---------------------------------------------------------------------------
create table if not exists public.app_estado (
  id              text primary key,
  data            jsonb not null,
  actualizado_en  timestamptz not null default now(),
  actualizado_por text
);

comment on table public.app_estado is 'Estado completo de 7POLLITOS - PAVO (documento JSON)';

-- ---------------------------------------------------------------------------
-- 2. Bitácora de eventos (auditoría simple, opcional para la app)
-- ---------------------------------------------------------------------------
create table if not exists public.bitacora (
  id         bigint generated always as identity primary key,
  creado_en  timestamptz not null default now(),
  tipo       text not null,
  mensaje    text not null,
  usuario    text
);

-- Hora de Perú junto al UTC: creado_en es la hora del servidor (UTC) y estas dos
-- columnas guardan la hora de planta tal como la registró la app.
alter table public.bitacora add column if not exists hora_peru  text;
alter table public.bitacora add column if not exists fecha_peru text;

create index if not exists bitacora_creado_en_idx on public.bitacora (creado_en desc);

-- ---------------------------------------------------------------------------
-- 3. Seguridad a nivel de fila (RLS)
--    La app no usa Supabase Auth (el login es local por DNI + PIN), por eso
--    la clave anónima necesita permiso de lectura y escritura sobre estas
--    tablas. Sirve para prototipo / un solo equipo.
--    Para producción con datos reales: migrar a Supabase Auth y cambiar las
--    políticas a "auth.uid() = dueno_id".
-- ---------------------------------------------------------------------------
alter table public.app_estado enable row level security;
alter table public.bitacora   enable row level security;

drop policy if exists "app_estado_lectura"  on public.app_estado;
drop policy if exists "app_estado_alta"     on public.app_estado;
drop policy if exists "app_estado_cambio"   on public.app_estado;
drop policy if exists "bitacora_lectura"    on public.bitacora;
drop policy if exists "bitacora_alta"       on public.bitacora;

create policy "app_estado_lectura" on public.app_estado
  for select to anon, authenticated using (true);

create policy "app_estado_alta" on public.app_estado
  for insert to anon, authenticated with check (true);

create policy "app_estado_cambio" on public.app_estado
  for update to anon, authenticated using (true) with check (true);

create policy "bitacora_lectura" on public.bitacora
  for select to anon, authenticated using (true);

create policy "bitacora_alta" on public.bitacora
  for insert to anon, authenticated with check (true);

-- ---------------------------------------------------------------------------
-- 3b. Permisos de tabla para el rol anon (RLS no basta: hacen falta los GRANT)
--     Sin esto Supabase responde: permission denied for table app_estado
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.app_estado to anon, authenticated;
grant select, insert on public.bitacora to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Tiempo real: permite que otra pestaña/equipo vea los cambios sin recargar.
--    La app ya se suscribe (nubeSuscribirRealtime); sin esta linea solo se
--    sincroniza al guardar y al recargar.
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.app_estado;

-- ---------------------------------------------------------------------------
-- 5. Registro inicial vacío (la app lo llena con sus datos semilla)
-- ---------------------------------------------------------------------------
insert into public.app_estado (id, data)
values ('principal', '{}'::jsonb)
on conflict (id) do nothing;
