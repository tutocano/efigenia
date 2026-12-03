"use client";

import { useRef, useState, useTransition } from "react";
import { guardarRespuestasGuiadas } from "@/app/dashboard/actions";
import type { CategoriaPregunta, PreguntaDinamica } from "@/lib/supabase/types";
import PreguntaCampo from "./PreguntaCampo";

export default function GuidedQuestions({
  hijoId,
  preguntas,
  categorias,
  coParent,
}: {
  hijoId: string | null;
  preguntas: PreguntaDinamica[];
  /** Para agrupar visualmente por tema, con una flechita para expandir/contraer cada grupo. */
  categorias: CategoriaPregunta[];
  coParent?: { id: string; nombre: string } | null;
}) {
  const [valores, setValores] = useState<Record<string, string>>({});
  const [fechas, setFechas] = useState<Record<string, string>>({});
  const [colapsadas, setColapsadas] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (preguntas.length === 0) {
    return (
      <p className="text-xs text-slate-400">
        No hay preguntas activas para este momento. Agrégalas en Panel admin → Preguntas.
      </p>
    );
  }

  function setValor(id: string, val: string) {
    setValores((v) => ({ ...v, [id]: val }));
    setSaved(false);
  }

  function setFecha(id: string, val: string) {
    setFechas((f) => ({ ...f, [id]: val }));
    setSaved(false);
  }

  function alternarGrupo(categoriaId: string) {
    setColapsadas((c) => (c.includes(categoriaId) ? c.filter((id) => id !== categoriaId) : [...c, categoriaId]));
  }

  function guardar() {
    const respuestas = preguntas.map((p) => ({
      preguntaId: p.id,
      valor: valores[p.id] ?? "",
      respondidoEn: fechas[p.id] ? new Date(fechas[p.id]).toISOString() : undefined,
    }));
    setError(null);
    startTransition(async () => {
      try {
        const resultado = await guardarRespuestasGuiadas(hijoId, respuestas);
        if (resultado?.error) {
          setError(resultado.error);
          return;
        }
        setValores({});
        setFechas({});
        setSaved(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo guardar. Intenta de nuevo.");
      }
    });
  }

  const categoriaPorId = new Map(categorias.map((c) => [c.id, c]));
  const grupos: { categoria: CategoriaPregunta; preguntas: PreguntaDinamica[] }[] = [];
  for (const p of preguntas) {
    const cat = categoriaPorId.get(p.categoria_id) ?? { id: p.categoria_id, nombre: "Otras", icono: null, orden: 99 };
    let grupo = grupos.find((g) => g.categoria.id === cat.id);
    if (!grupo) {
      grupo = { categoria: cat, preguntas: [] };
      grupos.push(grupo);
    }
    grupo.preguntas.push(p);
  }
  grupos.sort((a, b) => a.categoria.orden - b.categoria.orden);

  return (
    <div>
      <div className="space-y-2">
        {grupos.map((grupo) => {
          const colapsada = colapsadas.includes(grupo.categoria.id);
          return (
            <div key={grupo.categoria.id} className="bg-slate-50 dark:bg-slate-800 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => alternarGrupo(grupo.categoria.id)}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                <span>
                  {grupo.categoria.icono ? `${grupo.categoria.icono} ` : ""}
                  {grupo.categoria.nombre}
                </span>
                <span className="text-slate-400">{colapsada ? "▸" : "▾"}</span>
              </button>
              {!colapsada && (
                <div className="px-3 pb-3 space-y-3">
                  {grupo.preguntas.map((p) => (
                    <FilaPregunta
                      key={p.id}
                      pregunta={p}
                      valor={valores[p.id] ?? ""}
                      fecha={fechas[p.id] ?? ""}
                      onChangeValor={(v) => setValor(p.id, v)}
                      onChangeFecha={(v) => setFecha(p.id, v)}
                      coParent={p.tipo_entrada === "cita" ? coParent : null}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <button
        onClick={guardar}
        disabled={pending}
        className="w-full mt-2 py-2 rounded-xl bg-indigo-600 text-white text-xs font-medium disabled:opacity-60"
      >
        {pending ? "Guardando…" : "Guardar registro guiado"}
      </button>
      {saved && <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">Registro guardado.</p>}
      {error && <p className="text-[11px] text-rose-500 mt-1">{error}</p>}
    </div>
  );
}

function FilaPregunta({
  pregunta,
  valor,
  fecha,
  onChangeValor,
  onChangeFecha,
  coParent,
}: {
  pregunta: PreguntaDinamica;
  valor: string;
  fecha: string;
  onChangeValor: (v: string) => void;
  onChangeFecha: (v: string) => void;
  coParent?: { id: string; nombre: string } | null;
}) {
  const [mostrarHora, setMostrarHora] = useState(false);
  const presionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function empezarPresion() {
    presionTimer.current = setTimeout(() => setMostrarHora(true), 500);
  }
  function cancelarPresion() {
    if (presionTimer.current) {
      clearTimeout(presionTimer.current);
      presionTimer.current = null;
    }
  }

  const permiteFechaManual = pregunta.tipo_entrada !== "cita";

  return (
    <div>
      <p
        onDoubleClick={() => setMostrarHora((v) => !v)}
        onTouchStart={empezarPresion}
        onTouchEnd={cancelarPresion}
        onTouchCancel={cancelarPresion}
        className="text-[11px] text-slate-500 dark:text-slate-400 mb-1 select-none"
      >
        {pregunta.icono ? `${pregunta.icono} ` : ""}
        {pregunta.texto} {pregunta.obligatoria && <span className="text-rose-500">*</span>}
      </p>
      <PreguntaCampo pregunta={pregunta} valor={valor} onChange={onChangeValor} coParent={coParent} />
      {permiteFechaManual && !mostrarHora && (
        <button
          type="button"
          onClick={() => setMostrarHora(true)}
          className="text-[10px] text-indigo-500 dark:text-indigo-400 font-medium mt-1"
        >
          🕐 ¿No fue ahora mismo? Cambiar fecha/hora
        </button>
      )}
      {permiteFechaManual && mostrarHora && (
        <div className="mt-1 flex items-center gap-2">
          <input
            type="datetime-local"
            value={fecha}
            onChange={(e) => onChangeFecha(e.target.value)}
            className="flex-1 rounded-lg px-2 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
          />
          <button
            type="button"
            onClick={() => {
              onChangeFecha("");
              setMostrarHora(false);
            }}
            className="text-[10px] text-slate-400 underline"
          >
            Usar ahora
          </button>
        </div>
      )}
    </div>
  );
}
