-- ============================================================================
-- Efigenia — Preguntas tipo "Cita" (con recordatorio)
-- ============================================================================
-- Agrega 'cita' como tipo de pregunta dinámica válido. El valor se guarda en
-- `respuestas_preguntas.valor` como JSON:
--   {"fecha": ISO8601, "horasAviso": 24|48|72, "compartirConId": uuid|null}
-- (mismo patrón que ya se usa para foto+nota, reutilizando la columna de
-- texto existente, sin tabla nueva para el dato en sí).
--
-- Solo mamá/papá (rol padre_madre_1 / padre_madre_2) pueden crear una cita
-- (se valida en el servidor, en la acción guardarRespuestasGuiadas). El
-- aviso dentro de la app solo le sale a quien la creó y, si se marcó, a la
-- otra persona (compartirConId) — nunca a cuidadores ni otros familiares.
--
-- citas_seguimiento: registra cuándo una cita quedó marcada como "ya la
-- hice", con comentario y un adjunto opcional (foto o documento, ej. una
-- orden médica o resultado en PDF). Es un estado compartido (una sola fila
-- por cita) — cuando cualquiera de los dos padres la marca, deja de avisar
-- para ambos.
-- ============================================================================

alter table preguntas_dinamicas drop constraint if exists preguntas_dinamicas_tipo_entrada_check;
alter table preguntas_dinamicas add constraint preguntas_dinamicas_tipo_entrada_check
  check (tipo_entrada in ('texto','toggle','seleccion_unica','numero','timer','escala_1_5','foto','cita'));

create table if not exists citas_seguimiento (
  id uuid primary key default gen_random_uuid(),
  respuesta_id uuid not null unique references respuestas_preguntas(id) on delete cascade,
  familia_id uuid not null references familias(id) on delete cascade,
  miembro_id uuid not null references miembros_familia(id) on delete cascade,
  comentario text,
  archivo_url text,
  completado_en timestamptz not null default now()
);

alter table citas_seguimiento enable row level security;

create policy citas_seguimiento_select on citas_seguimiento
  for select using (is_family_member(familia_id));

create policy citas_seguimiento_insert on citas_seguimiento
  for insert with check (my_permiso(familia_id) = 'editor');

create policy citas_seguimiento_delete on citas_seguimiento
  for delete using (my_permiso(familia_id) = 'editor');

-- ------------------------------------------------------------------
-- BUCKET DE STORAGE para los adjuntos de "ya la hice" (foto o PDF).
-- Mismo patrón que 'fotos-registros' en 0002_fotos.sql.
-- ------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('adjuntos-citas', 'adjuntos-citas', true)
on conflict (id) do nothing;

drop policy if exists adjuntos_citas_insert on storage.objects;
create policy adjuntos_citas_insert on storage.objects
  for insert with check (
    bucket_id = 'adjuntos-citas'
    and my_permiso((storage.foldername(name))[1]::uuid) = 'editor'
  );

drop policy if exists adjuntos_citas_delete on storage.objects;
create policy adjuntos_citas_delete on storage.objects
  for delete using (
    bucket_id = 'adjuntos-citas'
    and my_permiso((storage.foldername(name))[1]::uuid) = 'editor'
  );
