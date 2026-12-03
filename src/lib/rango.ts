// Pregunta tipo "rango": dos momentos (Empezó / Terminó) guardados como JSON
// {"inicio": ISO, "fin": ISO | null}. Sirve para siestas, tomas, etc.
export interface Rango {
  inicio: string;
  fin: string | null;
}

export function parseRango(valor: string | null | undefined): Rango | null {
  if (!valor) return null;
  try {
    const p = JSON.parse(valor);
    if (p?.inicio) return { inicio: p.inicio, fin: p.fin || null };
  } catch {
    // valor inválido
  }
  return null;
}

export function minutosRango(r: Rango | null): number | null {
  if (!r || !r.fin) return null;
  const m = Math.round((new Date(r.fin).getTime() - new Date(r.inicio).getTime()) / 60000);
  return m > 0 ? m : null;
}

import { ZONA_DEFECTO } from "./zona";
export { ZONA_DEFECTO };

function hora(iso: string, zona: string) {
  return new Date(iso).toLocaleTimeString("es-CO", { timeZone: zona, hour: "2-digit", minute: "2-digit" });
}

export function formatearRango(valor: string | null | undefined, zona: string = ZONA_DEFECTO): string {
  const r = parseRango(valor);
  if (!r) return valor ?? "";
  const min = minutosRango(r);
  const dur = min ? ` (${min >= 60 ? `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ""}`.trim() : `${min} min`})` : "";
  return r.fin ? `${hora(r.inicio, zona)} → ${hora(r.fin, zona)}${dur}` : `${hora(r.inicio, zona)} → en curso`;
}

// Respuesta de "selección múltiple": se guarda como arreglo JSON de opciones.
export function formatearMultiple(valor: string | null | undefined): string {
  if (!valor) return "";
  try {
    const p = JSON.parse(valor);
    if (Array.isArray(p)) return p.join(", ");
  } catch {
    // valor inválido
  }
  return valor;
}
