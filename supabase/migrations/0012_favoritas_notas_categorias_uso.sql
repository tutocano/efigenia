-- YA APLICADA en producción (no volver a correr). Guardada para el historial.
alter table preguntas_dinamicas add column if not exists favorita boolean not null default false;
alter table preguntas_dinamicas add column if not exists es_nota boolean not null default false;
update categorias_pregunta set orden = orden + 10 where id in ('c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000004','c0000000-0000-4000-8000-000000000005','c0000000-0000-4000-8000-000000000006') and orden < 10;
insert into categorias_pregunta (id, nombre, icono, orden) values
  ('c0000000-0000-4000-8000-000000000007', 'Diarias', '☀️', 1),
  ('c0000000-0000-4000-8000-000000000008', 'Eventuales', '📆', 2),
  ('c0000000-0000-4000-8000-000000000009', 'Cuidado de terceros', '🤝', 3),
  ('c0000000-0000-4000-8000-00000000000a', 'Médico', '🩺', 4),
  ('c0000000-0000-4000-8000-00000000000b', 'Notas', '📝', 5)
on conflict (id) do nothing;
