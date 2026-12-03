-- ============================================================================
-- Efigenia — Configuración global de la app (llave/valor)
-- ============================================================================
-- Tabla genérica de llave/valor para parámetros que quieres poder cambiar
-- sin tocar código ni volver a publicar. Cada fila es un parámetro
-- independiente (clave = nombre del parámetro, valor = su valor como
-- texto) — así, cualquier parámetro nuevo que se necesite en el futuro
-- (más allá del video tutorial de hoy) solo requiere un insert, nunca una
-- migración nueva.
--
-- Cualquiera puede leerla (hace falta antes de iniciar sesión, para
-- mostrar el video en /login), pero solo se escribe desde Admin →
-- Configuración (solo el owner de la familia), usando el cliente con
-- service_role — no hay política de "update"/"insert" pública a propósito.
-- ============================================================================

create table if not exists configuracion_app (
  clave text primary key,
  valor text,
  actualizado_en timestamptz not null default now()
);

insert into configuracion_app (clave, valor)
values ('video_tutorial_url', 'https://www.youtube.com/watch?v=JBcnha_8-Aw')
on conflict (clave) do nothing;

alter table configuracion_app enable row level security;

drop policy if exists configuracion_app_select on configuracion_app;
create policy configuracion_app_select on configuracion_app
  for select using (true);
