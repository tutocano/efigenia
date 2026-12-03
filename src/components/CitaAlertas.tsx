"use client";

import { useState, useTransition } from "react";
import { marcarCitaHecha } from "@/app/dashboard/actions";
import { descargarEventoCalendario } from "@/lib/ics";
import AdjuntoCampo from "./AdjuntoCampo";

export interface CitaProxima {
  respuestaId: string;
  titulo: string;
  fecha: string; // ISO
  horasFaltan: number;
}

export default function CitaAlertas({ citas }: { citas: CitaProxima[] }) {
  const [ocultas, setOcultas] = useState<string[]>([]);
  const [abiertaId, setAbiertaId] = useState<string | null>(null);

  const visibles = citas.filter((c) => !ocultas.includes(c.respuestaId));
  if (visibles.length === 0) return null;

  function cerrarPorAhora(id: string) {
    setOcultas((o) => [...o, id]);
  }

  function textoFaltan(horas: number) {
    if (horas <= 0) return "es ahora";
    if (horas < 24) return `faltan ${Math.round(horas)} horas`;
    const dias = Math.round(horas / 24);
    if (dias === 1) return "es mañana";
    return `faltan ${dias} días`;
  }

  return (
    <div className="space-y-2">
      {visibles.map((c) => {
        const f = new Date(c.fecha);
        const fmt =
          f.toLocaleDateString("es-CO", { day: "numeric", month: "short" }) +
          " · " +
          f.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
        return (
          <div
            key={c.respuestaId}
            className="bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-900 rounded-2xl p-3"
          >
            <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
              📅 {c.titulo} — {fmt} ({textoFaltan(c.horasFaltan)})
            </p>

            {abiertaId === c.respuestaId ? (
              <FormaCompletar
                respuestaId={c.respuestaId}
                onListo={() => {
                  setAbiertaId(null);
                  cerrarPorAhora(c.respuestaId);
                }}
                onCancelar={() => setAbiertaId(null)}
              />
            ) : (
              <div className="flex flex-wrap gap-3 mt-2">
                <button
                  type="button"
                  onClick={() => descargarEventoCalendario(c.titulo, c.fecha)}
                  className="text-xs text-indigo-600 dark:text-indigo-400 font-medium"
                >
                  📆 Agregar a mi calendario
                </button>
                <button
                  type="button"
                  onClick={() => cerrarPorAhora(c.respuestaId)}
                  className="text-xs text-slate-500 dark:text-slate-400 font-medium"
                >
                  Recuérdamelo después
                </button>
                <button
                  type="button"
                  onClick={() => setAbiertaId(c.respuestaId)}
                  className="text-xs text-emerald-600 dark:text-emerald-400 font-medium"
                >
                  ✅ Ya la hice
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function FormaCompletar({
  respuestaId,
  onListo,
  onCancelar,
}: {
  respuestaId: string;
  onListo: () => void;
  onCancelar: () => void;
}) {
  const [comentario, setComentario] = useState("");
  const [archivo, setArchivo] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function guardar() {
    setError(null);
    startTransition(async () => {
      try {
        const resultado = await marcarCitaHecha(respuestaId, comentario, archivo);
        if (resultado?.error) {
          setError(resultado.error);
          return;
        }
        onListo();
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo guardar. Intenta de nuevo.");
      }
    });
  }

  return (
    <div className="mt-2 space-y-2">
      <textarea
        value={comentario}
        onChange={(e) => setComentario(e.target.value)}
        placeholder="Comentario (opcional): ¿cómo salió?"
        rows={2}
        className="w-full rounded-lg px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
      />
      <AdjuntoCampo valor={archivo} onChange={setArchivo} />
      {error && <p className="text-[11px] text-rose-500">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancelar}
          disabled={pending}
          className="flex-1 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-500"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={guardar}
          disabled={pending}
          className="flex-1 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium disabled:opacity-60"
        >
          {pending ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </div>
  );
}
