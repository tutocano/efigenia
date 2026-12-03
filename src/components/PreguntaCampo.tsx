"use client";

import type { PreguntaDinamica } from "@/lib/supabase/types";
import { useEffect } from "react";
import FotoCampo from "./FotoCampo";
import { parseRango } from "@/lib/rango";

function aInputLocal(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function CampoRango({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  const r = parseRango(valor);
  // Al abrir (o tras guardar) "Empezó" arranca en el momento actual.
  useEffect(() => {
    if (!valor) onChange(JSON.stringify({ inicio: new Date().toISOString(), fin: null }));
  }, [valor, onChange]);
  const campo =
    "flex-1 rounded-lg px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs";
  function set(parte: "inicio" | "fin", local: string) {
    const iso = local ? new Date(local).toISOString() : null;
    const base = r ?? { inicio: new Date().toISOString(), fin: null };
    onChange(JSON.stringify({ ...base, [parte]: iso }));
  }
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="w-16 text-[11px] text-slate-500">Empezó</span>
        <input type="datetime-local" value={r ? aInputLocal(r.inicio) : ""} onChange={(e) => set("inicio", e.target.value)} className={campo} />
      </div>
      <div className="flex items-center gap-2">
        <span className="w-16 text-[11px] text-slate-500">Terminó</span>
        <input type="datetime-local" value={r?.fin ? aInputLocal(r.fin) : ""} onChange={(e) => set("fin", e.target.value)} className={campo} />
        <button type="button" onClick={() => set("fin", aInputLocal(new Date().toISOString()))} className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium shrink-0">Ahora</button>
      </div>
      <p className="text-[10px] text-slate-400">Si todavía no termina, déjalo vacío y complétalo después desde Historial.</p>
    </div>
  );
}

export default function PreguntaCampo({
  pregunta,
  valor,
  onChange,
  coParent,
}: {
  pregunta: PreguntaDinamica;
  valor: string;
  onChange: (v: string) => void;
  /** Solo para preguntas tipo "cita": el otro padre/madre, para ofrecer avisarle también. */
  coParent?: { id: string; nombre: string } | null;
}) {
  const base =
    "w-full rounded-lg px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs";

  switch (pregunta.tipo_entrada) {
    case "texto":
      if (pregunta.es_nota) {
        return (
          <textarea
            value={valor}
            onChange={(e) => onChange(e.target.value)}
            rows={3}
            placeholder="Escribe tu anotación…"
            className={base}
          />
        );
      }
      return <input type="text" value={valor} onChange={(e) => onChange(e.target.value)} className={base} />;
    case "numero":
    case "timer":
      return <input type="number" value={valor} onChange={(e) => onChange(e.target.value)} className={base} />;
    case "toggle":
      return (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onChange("true")}
            className={`flex-1 py-1.5 rounded-lg text-xs font-medium ${
              valor === "true"
                ? "bg-emerald-600 text-white"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500"
            }`}
          >
            Sí
          </button>
          <button
            type="button"
            onClick={() => onChange("false")}
            className={`flex-1 py-1.5 rounded-lg text-xs font-medium ${
              valor === "false"
                ? "bg-rose-600 text-white"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500"
            }`}
          >
            No
          </button>
        </div>
      );
    case "seleccion_multiple": {
      let elegidas: string[] = [];
      try {
        const p = JSON.parse(valor || "[]");
        if (Array.isArray(p)) elegidas = p;
      } catch {
        // valor inválido
      }
      return (
        <div className="flex flex-wrap gap-2">
          {(pregunta.opciones ?? []).map((o) => {
            const activa = elegidas.includes(o);
            return (
              <button
                type="button"
                key={o}
                onClick={() => {
                  const nuevas = activa ? elegidas.filter((x) => x !== o) : [...elegidas, o];
                  onChange(nuevas.length ? JSON.stringify(nuevas) : "");
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border ${
                  activa
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500"
                }`}
              >
                {activa ? "✓ " : ""}
                {o}
              </button>
            );
          })}
        </div>
      );
    }
    case "seleccion_unica":
      return (
        <select value={valor} onChange={(e) => onChange(e.target.value)} className={base}>
          <option value="">Selecciona...</option>
          {(pregunta.opciones ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    case "escala_1_5":
      return (
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              type="button"
              key={n}
              onClick={() => onChange(String(n))}
              className={`flex-1 py-1.5 rounded-lg text-xs font-medium ${
                valor === String(n)
                  ? "bg-indigo-600 text-white"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      );
    case "rango":
      return <CampoRango valor={valor} onChange={onChange} />;
    case "foto":
      return <FotoCampo valor={valor} onChange={onChange} />;
    case "cita": {
      let fecha = "";
      let horasAviso = 24;
      let compartirConId = "";
      if (valor) {
        try {
          const parsed = JSON.parse(valor);
          fecha = parsed.fecha ?? "";
          horasAviso = parsed.horasAviso ?? 24;
          compartirConId = parsed.compartirConId ?? "";
        } catch {
          // valor vacío o inválido: se ignora, queda en blanco
        }
      }
      function actualizar(nuevaFecha: string, nuevasHoras: number, nuevoCompartir: string) {
        if (!nuevaFecha) {
          onChange("");
          return;
        }
        onChange(
          JSON.stringify({ fecha: nuevaFecha, horasAviso: nuevasHoras, compartirConId: nuevoCompartir || null })
        );
      }
      return (
        <div className="space-y-1.5">
          <input
            type="datetime-local"
            value={fecha}
            onChange={(e) => actualizar(e.target.value, horasAviso, compartirConId)}
            className={base}
          />
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-slate-400">Avisar con anticipación:</span>
            <select
              value={horasAviso}
              onChange={(e) => actualizar(fecha, Number(e.target.value), compartirConId)}
              className="rounded-lg px-2 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
            >
              <option value={24}>24 horas antes</option>
              <option value={48}>48 horas antes</option>
              <option value={72}>72 horas antes</option>
            </select>
          </div>
          {coParent && (
            <label className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <input
                type="checkbox"
                checked={compartirConId === coParent.id}
                onChange={(e) => actualizar(fecha, horasAviso, e.target.checked ? coParent.id : "")}
              />
              Avisarle también a {coParent.nombre}
            </label>
          )}
        </div>
      );
    }
    default:
      return null;
  }
}
