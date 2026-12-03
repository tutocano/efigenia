-- ============================================================================
-- Efigenia — Categorías de preguntas como tabla + permisos mamá/papá
-- ============================================================================
-- Antes, `categoria` (texto) hacía dos trabajos a la vez: de qué tema era
-- la pregunta (embarazo/madre/general...) Y quién la podía ver (el caso de
-- 'padre_madre_1'/'padre_madre_2' estaba amarrado a un rol exacto — si nadie
-- tenía ese rol, la pregunta quedaba invisible para todos). Se separan en
-- dos cosas independientes:
--   - categoria_id: el TEMA (para agrupar y mostrar con una flechita).
--     Tabla global (no por familia) con una lista fija por ahora.
--   - solo_padres: si es true, solo la ven/responden quienes tengan rol
--     padre_madre_1 o padre_madre_2 — sin importar el tema.
--
-- También se agrega la regla de "máximo un Padre/Madre 1 y un Padre/Madre 2
-- por familia" como índice único, no solo como convención.
-- ============================================================================

-- Máximo un Padre/Madre 1 y un Padre/Madre 2 por familia.
create unique index if not exists uq_un_padre_madre_1_por_familia
  on miembros_familia (familia_id) where rol = 'padre_madre_1';
create unique index if not exists uq_un_padre_madre_2_por_familia
  on miembros_familia (familia_id) where rol = 'padre_madre_2';

-- Categorías (temas) — IDs fijos para poder referenciarlas desde el código.
create table if not exists categorias_pregunta (
  id uuid primary key,
  nombre text not null unique,
  icono text,
  orden int not null default 0
);

insert into categorias_pregunta (id, nombre, icono, orden) values
  ('c0000000-0000-4000-8000-000000000001', 'Información general', '📋', 1),
  ('c0000000-0000-4000-8000-000000000002', 'Embarazo', '🤰', 2),
  ('c0000000-0000-4000-8000-000000000003', 'Bebé', '👶', 3),
  ('c0000000-0000-4000-8000-000000000004', 'Madre', '🌸', 4),
  ('c0000000-0000-4000-8000-000000000005', 'Cita/Calendario', '📅', 5)
on conflict (id) do nothing;

alter table categorias_pregunta enable row level security;
drop policy if exists categorias_pregunta_select on categorias_pregunta;
create policy categorias_pregunta_select on categorias_pregunta for select using (true);

-- preguntas_dinamicas: categoria_id (FK) + solo_padres, reemplazando la
-- columna de texto `categoria`.
alter table preguntas_dinamicas add column if not exists categoria_id uuid references categorias_pregunta(id);
alter table preguntas_dinamicas add column if not exists solo_padres boolean not null default false;

-- Reclasificación de las preguntas que ya existían en producción al momento
-- de este cambio (ids reales de esa base de datos). Si corres esta
-- migración en un ambiente distinto sin esas filas, este bloque
-- simplemente no actualiza nada.
update preguntas_dinamicas set categoria_id = 'c0000000-0000-4000-8000-000000000001' where id = '63cd3624-a0bc-4eb2-967a-dea7753fb8f4'; -- Foto -> General
update preguntas_dinamicas set categoria_id = 'c0000000-0000-4000-8000-000000000002' where id in (
  'f852c89d-712c-43e6-ae10-0de79ac118d6',
  '22222222-2222-4222-8222-222222220201',
  '22222222-2222-4222-8222-222222220202',
  '22222222-2222-4222-8222-222222220203',
  '22222222-2222-4222-8222-222222220204',
  '22222222-2222-4222-8222-222222220205',
  '22222222-2222-4222-8222-222222220206',
  '22222222-2222-4222-8222-222222220208'
); -- Embarazo
update preguntas_dinamicas set categoria_id = 'c0000000-0000-4000-8000-000000000004' where id in (
  'ef6e3913-a25f-46ae-98e0-be1479ee94e6',
  'cab5f457-8aed-46cc-be71-2c2b6ec6f854',
  '7eed48b8-83c5-46e8-9cd2-dbd2c044a2e4',
  '22222222-2222-4222-8222-222222220207'
); -- Madre
update preguntas_dinamicas set categoria_id = 'c0000000-0000-4000-8000-000000000005', solo_padres = true
  where id = '5353ad08-f029-49fc-94ba-d333913daf2c'; -- Cita de prueba -> Cita/Calendario, solo padres

-- Cualquier otra fila que quedara sin clasificar (ambientes distintos) -> General.
update preguntas_dinamicas set categoria_id = 'c0000000-0000-4000-8000-000000000001' where categoria_id is null;

alter table preguntas_dinamicas alter column categoria_id set not null;
alter table preguntas_dinamicas alter column categoria_id set default 'c0000000-0000-4000-8000-000000000001';

alter table preguntas_dinamicas drop constraint if exists preguntas_dinamicas_categoria_check;
alter table preguntas_dinamicas drop column if exists categoria;
