"use client";

import { useMemo, useState, useTransition } from "react";
import { guardarRespuestasGuiadas, alternarFavorita } from "@/app/dashboard/actions";
import type { CategoriaPregunta, PreguntaDinamica } from "@/lib/supabase/types";
import PreguntaCampo from "./PreguntaCampo";

const TAB_FAVORITAS = "__favoritas__";

function normalizar(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Date -> "YYYY-MM-DDTHH:mm" en hora local (formato de <input type="datetime-local">).
function aInputLocal(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function RegistroRapido({
  hijoId,
  preguntas,
  categorias,
  coParent,
}: {
  hijoId: string | null;
  preguntas: PreguntaDinamica[];
  categorias: CategoriaPregunta[];
  coParent?: { id: string; nombre: string } | null;
}) {
  const [favoritas, setFavoritas] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(preguntas.map((p) => [p.id, !!p.favorita]))
  );
  const hayFavoritas = preguntas.some((p) => favoritas[p.id]);

  // Solo hay pestañas para categorías que tienen preguntas.
  const tabsCategoria = useMemo(() => {
    const conPreguntas = new Set(preguntas.map((p) => p.categoria_id));
    return [...categorias].filter((c) => conPreguntas.has(c.id)).sort((a, b) => a.orden - b.orden);
  }, [preguntas, categorias]);

  const [tab, setTab] = useState<string>(hayFavoritas ? TAB_FAVORITAS : tabsCategoria[0]?.id ?? TAB_FAVORITAS);
  const [busqueda, setBusqueda] = useState("");

  if (preguntas.length === 0) {
    return (
      <p className="text-xs text-slate-400">
        No hay preguntas activas. Agrégalas o actívalas en Panel admin → Preguntas.
      </p>
    );
  }

  const q = normalizar(busqueda.trim());
  const buscando = q.length > 0;
  const tabActiva = tab === TAB_FAVORITAS && !hayFavoritas ? tabsCategoria[0]?.id : tab;

  const visibles = buscando
    ? preguntas.filter((p) => normalizar(p.texto).includes(q))
    : tabActiva === TAB_FAVORITAS
    ? preguntas.filter((p) => favoritas[p.id])
    : preguntas.filter((p) => p.categoria_id === tabActiva);

  function toggleFavorita(id: string) {
    const nuevo = !favoritas[id];
    setFavoritas((f) => ({ ...f, [id]: nuevo }));
    alternarFavorita(id, nuevo).then((r) => {
      if (r?.error) setFavoritas((f) => ({ ...f, [id]: !nuevo }));
    });
  }

  return (
    <div className="space-y-3">
      <input
        type="search"
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
        placeholder="🔍 Buscar pregunta o anotación…"
        className="w-full rounded-xl px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
      />

      {!buscando && (
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {hayFavoritas && (
            <TabChip activa={tabActiva === TAB_FAVORITAS} onClick={() => setTab(TAB_FAVORITAS)}>
              ⭐ Favoritas
            </TabChip>
          )}
          {tabsCategoria.map((c) => (
            <TabChip key={c.id} activa={tabActiva === c.id} onClick={() => setTab(c.id)}>
              {c.icono ? `${c.icono} ` : ""}
              {c.nombre}
              <span className="ml-1 opacity-60">{preguntas.filter((p) => p.categoria_id === c.id).length}</span>
            </TabChip>
          ))}
        </div>
      )}

      <div className="space-y-2">
        {visibles.map((p) => (
          <TarjetaPregunta
            key={p.id}
            pregunta={p}
            hijoId={hijoId}
            favorita={!!favoritas[p.id]}
            onToggleFavorita={() => toggleFavorita(p.id)}
            coParent={p.tipo_entrada === "cita" ? coParent : null}
          />
        ))}
        {visibles.length === 0 && (
          <p className="text-xs text-slate-400 py-3 text-center">
            {buscando ? "No hay coincidencias." : "No hay preguntas en esta pestaña."}
          </p>
        )}
      </div>
    </div>
  );
}

function TabChip({
  activa,
  onClick,
  children,
}: {
  activa: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border ${
        activa
          ? "bg-indigo-600 text-white border-indigo-600"
          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
      }`}
    >
      {children}
    </button>
  );
}

function TarjetaPregunta({
  pregunta,
  hijoId,
  favorita,
  onToggleFavorita,
  coParent,
}: {
  pregunta: PreguntaDinamica;
  hijoId: string | null;
  favorita: boolean;
  onToggleFavorita: () => void;
  coParent?: { id: string; nombre: string } | null;
}) {
  const [valor, setValor] = useState("");
  const [fecha, setFecha] = useState("");
  const [editandoFecha, setEditandoFecha] = useState(false);
  const [pending, startTransition] = useTransition();
  const [ok, setOk] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const permiteFecha = pregunta.tipo_entrada !== "cita";
  const esNota = pregunta.es_nota;

  function guardar() {
    setError(null);
    startTransition(async () => {
      try {
        const r = await guardarRespuestasGuiadas(hijoId, [
          {
            preguntaId: pregunta.id,
            valor,
            respondidoEn: fecha ? new Date(fecha).toISOString() : undefined,
          },
        ]);
        if (r?.error) {
          setError(r.error);
          return;
        }
        setValor("");
        setFecha("");
        setEditandoFecha(false);
        setOk(true);
        setTimeout(() => setOk(false), 2500);
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo guardar.");
      }
    });
  }

  return (
    <div className="bg-slate-50 dark:bg-slate-800 rounded-2xl p-3">
      <div className="flex items-start justify-between gap-2 mb-2">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
          {pregunta.icono ? `${pregunta.icono} ` : esNota ? "📝 " : ""}
          {pregunta.texto}
        </p>
        <button
          type="button"
          onClick={onToggleFavorita}
          aria-label={favorita ? "Quitar de favoritas" : "Marcar como favorita"}
          className={`text-lg leading-none shrink-0 ${favorita ? "" : "grayscale opacity-40"}`}
        >
          ⭐
        </button>
      </div>

      <PreguntaCampo pregunta={pregunta} valor={valor} onChange={setValor} coParent={coParent} />

      <div className="flex items-center gap-2 mt-2">
        {permiteFecha && (
          <button
            type="button"
            onClick={() => {
              if (!editandoFecha && !fecha) setFecha(aInputLocal(new Date()));
              setEditandoFecha((v) => !v);
            }}
            className="text-[11px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
          >
            🕐 {fecha ? "Otra hora" : "Ahora"} ▾
          </button>
        )}
        <button
          type="button"
          onClick={guardar}
          disabled={pending || valor === ""}
          className="ml-auto px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium disabled:opacity-40"
        >
          {pending ? "Guardando…" : esNota ? "Guardar nota" : "Guardar"}
        </button>
      </div>

      {permiteFecha && editandoFecha && (
        <div className="mt-2 flex items-center gap-2">
          <input
            type="datetime-local"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="flex-1 rounded-lg px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              setFecha("");
              setEditandoFecha(false);
            }}
            className="text-[11px] text-slate-500 underline"
          >
            Usar ahora
          </button>
        </div>
      )}

      {ok && <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1.5 font-medium">✅ Guardado</p>}
      {error && <p className="text-[11px] text-rose-500 mt-1.5">{error}</p>}
    </div>
  );
}
