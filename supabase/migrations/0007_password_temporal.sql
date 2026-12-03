-- ============================================================================
-- Efigenia — Forzar cambio de contraseña en el primer ingreso
-- ============================================================================
-- Cuando el owner crea un miembro (o le resetea la contraseña), esa
-- contraseña queda marcada como "temporal". La próxima vez que esa persona
-- entre, la app la manda directo a una pantalla para elegir su propia
-- contraseña antes de dejarla ver el resto de la app.
-- ============================================================================

alter table miembros_familia add column if not exists debe_cambiar_password boolean not null default false;
