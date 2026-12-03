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

// ---------------------------------------------------------------------
// Zona horaria de la familia (se elige en Panel admin → Familia).
// Todo lo que se muestra o se escribe como fecha/hora usa ESTA zona, sin
// importar dónde esté el servidor ni la zona del teléfono.
// ---------------------------------------------------------------------
export const ZONA_DEFECTO = "America/Bogota";

export function zonaValida(zona: string): boolean {
  try {
    new Intl.DateTimeFormat("es", { timeZone: zona });
    return true;
  } catch {
    return false;
  }
}

function partes(date: Date, zona: string) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: zona,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(date)) o[p.type] = p.value;
  return o;
}

// Diferencia (ms) entre la hora de pared en `zona` y UTC, en ese instante.
function desfase(date: Date, zona: string): number {
  const p = partes(date, zona);
  const comoUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return comoUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** "YYYY-MM-DD" del día en que cae `iso` en la zona dada. */
export function claveDia(iso: string | Date, zona: string): string {
  const p = partes(typeof iso === "string" ? new Date(iso) : iso, zona);
  return `${p.year}-${p.month}-${p.day}`;
}

/** ISO (UTC) → "YYYY-MM-DDTHH:mm" en la zona dada, para <input type="datetime-local">. */
export function isoAInput(iso: string | Date, zona: string): string {
  const p = partes(typeof iso === "string" ? new Date(iso) : iso, zona);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** "YYYY-MM-DDTHH:mm" escrito en la zona dada → ISO (UTC). */
export function inputAIso(local: string, zona: string): string {
  const t = Date.parse(`${local.length === 16 ? local + ":00" : local}Z`);
  const primera = t - desfase(new Date(t), zona);
  const segunda = t - desfase(new Date(primera), zona);
  return new Date(segunda).toISOString();
}

export function formatoHora(iso: string | Date, zona: string): string {
  return new Date(iso).toLocaleTimeString("es-CO", { timeZone: zona, hour: "2-digit", minute: "2-digit" });
}

export function formatoFechaCorta(iso: string | Date, zona: string): string {
  return new Date(iso).toLocaleDateString("es-CO", { timeZone: zona, day: "numeric", month: "short" });
}

/** Lunes (YYYY-MM-DD) de la semana a la que pertenece el día `clave` (YYYY-MM-DD). */
export function lunesDeClave(clave: string): string {
  const d = new Date(`${clave}T00:00:00Z`);
  const dia = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() + ((dia === 0 ? -6 : 1) - dia));
  return d.toISOString().slice(0, 10);
}
