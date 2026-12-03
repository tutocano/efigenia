-- ============================================================================
-- Mensajes de voz: grabar una nota de audio como acción rápida. Se
-- transcribe y clasifica automáticamente con IA (Gemini) al guardarse,
-- generando DOS respuestas independientes (para poder archivar el audio
-- crudo más adelante sin perder la nota ya clasificada):
--   1. El audio en sí -> siempre categoría "Mensajes de voz".
--   2. La transcripción en texto -> la categoría que detectó la IA (o
--      "Mensajes de voz" si no pudo clasificarla con confianza).
-- ============================================================================

-- 1. Nuevo tipo de pregunta "audio".
alter table preguntas_dinamicas drop constraint preguntas_dinamicas_tipo_entrada_check;
alter table preguntas_dinamicas add constraint preguntas_dinamicas_tipo_entrada_check
  check (tipo_entrada = any (array['texto','toggle','seleccion_unica','numero','timer','escala_1_5','foto','cita','audio']));

-- 2. Preguntas "de sistema": las crea la app automáticamente (no se editan
-- ni se responden a mano desde el panel admin ni desde las preguntas
-- guiadas normales).
alter table preguntas_dinamicas add column if not exists es_sistema boolean not null default false;

-- 3. Una respuesta puede tener su propia categoría, distinta a la de su
-- pregunta — solo lo usa la nota transcrita del mensaje de voz, que puede
-- hablar de cosas distintas cada vez.
alter table respuestas_preguntas add column if not exists categoria_id uuid references categorias_pregunta(id);

-- 4. Categoría "Mensajes de voz".
insert into categorias_pregunta (id, nombre, icono, orden) values
  ('c0000000-0000-4000-8000-000000000006', 'Mensajes de voz', '🎙️', 6)
on conflict (id) do nothing;

-- 5. Bucket de storage para los audios (público para poder reproducirlos
-- directo con una URL, igual que las fotos y los adjuntos de citas).
insert into storage.buckets (id, name, public)
values ('mensajes-voz', 'mensajes-voz', true)
on conflict (id) do nothing;

create policy "mensajes_voz_select" on storage.objects
  for select using (bucket_id = 'mensajes-voz');

create policy "mensajes_voz_insert" on storage.objects
  for insert with check (
    bucket_id = 'mensajes-voz'
    and my_permiso((storage.foldername(name))[1]::uuid) = 'editor'
  );

-- 6. Preguntas de sistema para familias YA existentes (las familias nuevas
-- las reciben desde PREGUNTAS_POR_DEFECTO en src/app/signup/actions.ts).
-- Ejemplo aplicado a "Familia Reyes Cano":
-- insert into preguntas_dinamicas (id, familia_id, texto, categoria_id, solo_padres, tipo_entrada, opciones, obligatoria, orden, activa, icono, es_accion_rapida, es_sistema)
-- values
--   ('10000000-0000-4000-8000-000000000001', '<familia_id>', 'Mensaje de voz', 'c0000000-0000-4000-8000-000000000006', false, 'audio', null, false, 100, true, '🎙️', true, true),
--   ('10000000-0000-4000-8000-000000000002', '<familia_id>', 'Nota (transcrita automáticamente)', 'c0000000-0000-4000-8000-000000000006', false, 'texto', null, false, 101, true, '📝', false, true)
-- on conflict (id) do nothing;
