// Utilidades de zona horaria de la familia (sin dependencias).
// Devuelve el instante UTC en que empieza "hoy" en la zona dada.
export function inicioDelDia(zona: string, ahora = new Date()): Date {
  const local = new Date(ahora.toLocaleString("en-US", { timeZone: zona }));
  const desfase = local.getTime() - ahora.getTime();
  local.setHours(0, 0, 0, 0);
  return new Date(local.getTime() - desfase);
}

// Inicio de la semana (lunes) y del mes, en la zona dada.
export function inicioDeSemana(zona: string, ahora = new Date()): Date {
  const local = new Date(ahora.toLocaleString("en-US", { timeZone: zona }));
  const desfase = local.getTime() - ahora.getTime();
  const dia = (local.getDay() + 6) % 7; // lunes = 0
  local.setHours(0, 0, 0, 0);
  local.setDate(local.getDate() - dia);
  return new Date(local.getTime() - desfase);
}

export function inicioDeMes(zona: string, ahora = new Date()): Date {
  const local = new Date(ahora.toLocaleString("en-US", { timeZone: zona }));
  const desfase = local.getTime() - ahora.getTime();
  local.setHours(0, 0, 0, 0);
  local.setDate(1);
  return new Date(local.getTime() - desfase);
}
