-- ============================================================================
-- Archivar (limpiar el Historial sin perder nada): registros y respuestas
-- pueden marcarse como archivados en vez de borrarse. Un registro archivado
-- desaparece de Inicio, Semana y las alertas de citas, pero sigue
-- disponible en Historial detrás del interruptor "Ver archivo".
-- Se usa una columna de fecha (no un booleano) para saber también CUÁNDO
-- se archivó algo, y porque no mover los datos a otra tabla evita tener
-- que duplicar cada consulta que ya existe.
-- ============================================================================
alter table registros add column if not exists archivado_en timestamptz;
alter table respuestas_preguntas add column if not exists archivado_en timestamptz;

create index if not exists registros_archivado_idx on registros (familia_id, hijo_id, archivado_en);
create index if not exists respuestas_archivado_idx on respuestas_preguntas (familia_id, hijo_id, archivado_en);
