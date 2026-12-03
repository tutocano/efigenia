"use client";

import { useState, useTransition } from "react";
import {
  eliminarRegistro,
  eliminarRespuestaPregunta,
  actualizarRespuestaPregunta,
  archivarRegistro,
  archivarRespuestaPregunta,
  actualizarMomento,
} from "@/app/dashboard/actions";
import { descargarEventoCalendario } from "@/lib/ics";
import PreguntaCampo from "./PreguntaCampo";
import type { PreguntaDinamica, TipoEntrada } from "@/lib/supabase/types";

// Convierte un ISO a formato "YYYY-MM-DDTHH:mm" para el input datetime-local.
function isoParaInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function HistorialRow({
  kind,
  rawId,
  icono,
  texto,
  momento,
  autor,
  canDelete,
  fotoUrl,
  audioUrl,
  etiqueta,
  citaTitulo,
  citaFecha,
  editable,
  tipoEntrada,
  opciones,
  preguntaTexto,
  valorRaw,
  archivado,
  modoSeleccion,
  seleccionado,
  onToggleSeleccion,
}: {
  kind: "registro" | "respuesta";
  rawId: string;
  icono: string;
  texto: string;
  momento: string;
  autor: string | null;
  canDelete: boolean;
  fotoUrl?: string | null;
  audioUrl?: string | null;
  etiqueta?: string;
  citaTitulo?: string;
  citaFecha?: string;
  editable?: boolean;
  tipoEntrada?: string;
  opciones?: string[] | null;
  preguntaTexto?: string;
  valorRaw?: string;
  archivado?: boolean;
  modoSeleccion?: boolean;
  seleccionado?: boolean;
  onToggleSeleccion?: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [ampliar, setAmpliar] = useState(false);
  const [editando, setEditando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editandoHora, setEditandoHora] = useState(false);
  const [horaNueva, setHoraNueva] = useState("");

  function guardarHora() {
    if (!horaNueva) return;
    setError(null);
    startTransition(async () => {
      const r = await actualizarMomento(kind, rawId, new Date(horaNueva).toISOString());
      if (r?.error) setError(r.error);
      else setEditandoHora(false);
    });
  }

  function eliminar() {
    if (!confirm("¿Eliminar esta entrada del historial? No se puede deshacer.")) return;
    startTransition(() => {
      if (kind === "registro") eliminarRegistro(rawId);
      else eliminarRespuestaPregunta(rawId);
    });
  }

  function alternarArchivado() {
    setError(null);
    startTransition(async () => {
      const accion = kind === "registro" ? archivarRegistro : archivarRespuestaPregunta;
      const resultado = await accion(rawId, !archivado);
      if (resultado?.error) setError(resultado.error);
    });
  }

  const hora = new Date(momento).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
  const fechaCorta = new Date(momento).toLocaleDateString("es-CO", { day: "numeric", month: "short" });

  const colorEtiqueta: Record<string, string> = {
    Madre: "bg-pink-100 dark:bg-pink-900 text-pink-700 dark:text-pink-300",
    Embarazo: "bg-violet-100 dark:bg-violet-900 text-violet-700 dark:text-violet-300",
    Bebé: "bg-sky-100 dark:bg-sky-900 text-sky-700 dark:text-sky-300",
    "Cita/Calendario": "bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300",
    "Información general": "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300",
    "Mensajes de voz": "bg-rose-100 dark:bg-rose-900 text-rose-700 dark:text-rose-300",
  };

  const puedeEditar = canDelete && kind === "respuesta" && editable && tipoEntrada;

  if (editando && puedeEditar) {
    return (
      <FormaEditar
        rawId={rawId}
        tipoEntrada={tipoEntrada as TipoEntrada}
        opciones={opciones ?? null}
        preguntaTexto={preguntaTexto ?? "Pregunta"}
        valorInicial={valorRaw ?? ""}
        momentoInicial={momento}
        onListo={() => setEditando(false)}
        onCancelar={() => setEditando(false)}
      />
    );
  }

  return (
    <div
      className={`flex items-center gap-3 bg-slate-50 dark:bg-slate-800 rounded-xl px-3 py-2 ${modoSeleccion ? "cursor-pointer" : ""} ${archivado ? "opacity-70" : ""}`}
      onClick={modoSeleccion ? onToggleSeleccion : undefined}
    >
      {modoSeleccion && (
        <input
          type="checkbox"
          checked={!!seleccionado}
          onChange={onToggleSeleccion}
          onClick={(e) => e.stopPropagation()}
          className="shrink-0 w-4 h-4"
        />
      )}
      {fotoUrl ? (
        <button type="button" onClick={() => setAmpliar(true)} className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={fotoUrl}
            alt="Foto del registro"
            className="w-14 h-14 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
          />
        </button>
      ) : (
        <span className="text-lg">{icono}</span>
      )}
      <div className="flex-1">
        {etiqueta && (
          <span className={`inline-block text-[9px] font-medium px-1.5 py-0.5 rounded-full mb-0.5 ${colorEtiqueta[etiqueta] ?? "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"}`}>
            {etiqueta}
          </span>
        )}
        <p className="text-xs text-slate-700 dark:text-slate-200">{texto}</p>
        {editandoHora ? (
          <div className="flex items-center gap-1.5 mt-1" onClick={(e) => e.stopPropagation()}>
            <input
              type="datetime-local"
              value={horaNueva}
              onChange={(e) => setHoraNueva(e.target.value)}
              className="flex-1 min-w-0 rounded-lg px-2 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
            />
            <button type="button" onClick={guardarHora} disabled={pending || !horaNueva} className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 disabled:opacity-40">
              {pending ? "…" : "Guardar"}
            </button>
            <button type="button" onClick={() => setEditandoHora(false)} className="text-[11px] text-slate-400">
              Cancelar
            </button>
          </div>
        ) : (
          <p className="text-[10px] text-slate-400">
            {canDelete && !modoSeleccion ? (
              <button
                type="button"
                onClick={() => {
                  setHoraNueva(isoParaInput(momento));
                  setEditandoHora(true);
                }}
                className="underline decoration-dotted underline-offset-2 hover:text-indigo-500"
                title="Cambiar la hora"
              >
                🕐 {fechaCorta} · {hora}
              </button>
            ) : (
              <>
                {fechaCorta} · {hora}
              </>
            )}
            {autor ? ` · ${autor}` : ""}
          </p>
        )}
        {citaFecha && (
          <button
            type="button"
            onClick={() => descargarEventoCalendario(citaTitulo || "Cita", citaFecha)}
            className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium mt-0.5"
          >
            📆 Agregar a mi calendario
          </button>
        )}
        {audioUrl && (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <audio controls src={audioUrl} className="w-full h-8 mt-1" />
        )}
        {error && <p className="text-[10px] text-rose-500 mt-0.5">{error}</p>}
      </div>
      {!modoSeleccion && puedeEditar && (
        <button
          onClick={() => setEditando(true)}
          disabled={pending}
          className="text-slate-300 dark:text-slate-500 hover:text-indigo-500 text-sm px-1 disabled:opacity-40"
          aria-label="Editar"
        >
          ✏️
        </button>
      )}
      {!modoSeleccion && canDelete && (
        <button
          onClick={alternarArchivado}
          disabled={pending}
          className="text-slate-300 dark:text-slate-500 hover:text-amber-500 text-sm px-1 disabled:opacity-40"
          aria-label={archivado ? "Desarchivar" : "Archivar"}
          title={archivado ? "Desarchivar" : "Archivar"}
        >
          {archivado ? "♻️" : "📦"}
        </button>
      )}
      {!modoSeleccion && canDelete && (
        <button
          onClick={eliminar}
          disabled={pending}
          className="text-slate-300 dark:text-slate-500 hover:text-rose-500 text-sm px-2 disabled:opacity-40"
          aria-label="Eliminar"
        >
          🗑️
        </button>
      )}
      {ampliar && fotoUrl && (
        <div
          className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4"
          onClick={() => setAmpliar(false)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fotoUrl} alt="Foto ampliada" className="max-w-full max-h-full rounded-lg" />
        </div>
      )}
    </div>
  );
}

// Formulario inline para corregir una respuesta simple: su valor y/o la
// fecha/hora en que en realidad ocurrió (por si se te olvidó registrarla a
// tiempo). Reutiliza PreguntaCampo para que el control sea igual al que
// usaste para responder la primera vez.
function FormaEditar({
  rawId,
  tipoEntrada,
  opciones,
  preguntaTexto,
  valorInicial,
  momentoInicial,
  onListo,
  onCancelar,
}: {
  rawId: string;
  tipoEntrada: TipoEntrada;
  opciones: string[] | null;
  preguntaTexto: string;
  valorInicial: string;
  momentoInicial: string;
  onListo: () => void;
  onCancelar: () => void;
}) {
  const [valor, setValor] = useState(valorInicial);
  const [fecha, setFecha] = useState(isoParaInput(momentoInicial));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Objeto mínimo compatible con PreguntaCampo (solo usa tipo_entrada/opciones).
  const preguntaFalsa = {
    id: rawId,
    tipo_entrada: tipoEntrada,
    opciones,
    texto: preguntaTexto,
  } as unknown as PreguntaDinamica;

  function guardar() {
    setError(null);
    startTransition(async () => {
      try {
        const resultado = await actualizarRespuestaPregunta(rawId, valor, new Date(fecha).toISOString());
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
    <div className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900 rounded-xl px-3 py-2.5 space-y-2">
      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">✏️ Editando: {preguntaTexto}</p>
      <PreguntaCampo pregunta={preguntaFalsa} valor={valor} onChange={setValor} />
      <div>
        <span className="text-[10px] text-slate-400">Fecha y hora en que pasó:</span>
        <input
          type="datetime-local"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          className="w-full mt-0.5 rounded-lg px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
        />
      </div>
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
          className="flex-1 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium disabled:opacity-60"
        >
          {pending ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </div>
  );
}
