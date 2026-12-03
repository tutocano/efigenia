"use client";

import { useMemo, useState, useTransition } from "react";
import { guardarRespuestasGuiadas, alternarFavorita } from "@/app/dashboard/actions";
import type { CategoriaPregunta, PreguntaDinamica } from "@/lib/supabase/types";
import PreguntaCampo from "./PreguntaCampo";
import AvisoDeshacer from "./AvisoDeshacer";
import { useZona } from "./ZonaProvider";
import { isoAInput, inputAIso } from "@/lib/zona";

const TAB_FAVORITAS = "__favoritas__";
const TAB_PENDIENTES = "__pendientes__";
const TAB_TODAS = "__todas__";

// Tipos que se guardan en cuanto se toca la opción (sin botón Guardar).
const GUARDA_AL_ELEGIR = ["toggle", "seleccion_unica", "escala_1_5"];

function normalizar(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}


export default function RegistroRapido({
  hijoId,
  preguntas,
  categorias,
  coParent,
  ultimas = {},
  inicios,
}: {
  hijoId: string | null;
  preguntas: PreguntaDinamica[];
  categorias: CategoriaPregunta[];
  coParent?: { id: string; nombre: string } | null;
  /** Última respuesta (ISO) por pregunta, para saber qué está pendiente. */
  ultimas?: Record<string, string>;
  /** Inicio (ISO) del día, la semana y el mes actuales en la zona de la familia. */
  inicios: { diaria: string; semanal: string; mensual: string };
}) {
  const [favoritas, setFavoritas] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(preguntas.map((p) => [p.id, !!p.favorita]))
  );
  const hayFavoritas = preguntas.some((p) => favoritas[p.id]);

  // Pregunta con frecuencia (diaria/semanal/mensual) que todavía no se ha
  // respondido en el periodo actual.
  const pendiente = (p: PreguntaDinamica) => {
    if (p.frecuencia === "siempre") return false;
    const desde = inicios[p.frecuencia === "diaria" ? "diaria" : p.frecuencia === "semanal" ? "semanal" : "mensual"];
    const ultima = ultimas[p.id];
    return !ultima || new Date(ultima).getTime() < new Date(desde).getTime();
  };
  const listaPendientes = preguntas.filter(pendiente);

  // Solo hay pestañas para categorías que tienen preguntas.
  const tabsCategoria = useMemo(() => {
    const conPreguntas = new Set(preguntas.map((p) => p.categoria_id));
    return [...categorias].filter((c) => conPreguntas.has(c.id)).sort((a, b) => a.orden - b.orden);
  }, [preguntas, categorias]);

  // Por defecto se muestran TODAS las preguntas, por prioridad; las pestañas solo filtran.
  const [tab, setTab] = useState<string>(TAB_TODAS);
  const [busqueda, setBusqueda] = useState("");
  // Tarjetas recién guardadas que se mantienen visibles (para poder Deshacer) aunque ya no estén pendientes.
  const [mantener, setMantener] = useState<string[]>([]);

  if (preguntas.length === 0) {
    return (
      <p className="text-xs text-slate-400">
        No hay preguntas activas. Agrégalas o actívalas en Panel admin → Preguntas.
      </p>
    );
  }

  const q = normalizar(busqueda.trim());
  const buscando = q.length > 0;
  const tabActiva =
    tab === TAB_PENDIENTES && listaPendientes.length === 0
      ? TAB_TODAS
      : tab === TAB_FAVORITAS && !hayFavoritas
      ? TAB_TODAS
      : tab;

  // Siempre ordenadas por prioridad (campo "orden" del Panel admin).
  const porPrioridad = [...preguntas].sort((a, b) => a.orden - b.orden);

  const visiblesBase = buscando
    ? porPrioridad.filter((p) => normalizar(p.texto).includes(q))
    : tabActiva === TAB_TODAS
    ? porPrioridad
    : tabActiva === TAB_PENDIENTES
    ? porPrioridad.filter(pendiente)
    : tabActiva === TAB_FAVORITAS
    ? porPrioridad.filter((p) => favoritas[p.id])
    : porPrioridad.filter((p) => p.categoria_id === tabActiva);

  const extra = preguntas.filter(
    (p) => mantener.includes(p.id) && !visiblesBase.some((v) => v.id === p.id) && !buscando && tabActiva !== TAB_FAVORITAS
  );
  const visibles = [...visiblesBase, ...extra].sort((a, b) => a.orden - b.orden);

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
          <TabChip activa={tabActiva === TAB_TODAS} onClick={() => setTab(TAB_TODAS)}>
            Todas <span className="ml-1 opacity-60">{preguntas.length}</span>
          </TabChip>
          {listaPendientes.length > 0 && (
            <TabChip activa={tabActiva === TAB_PENDIENTES} onClick={() => setTab(TAB_PENDIENTES)}>
              🕘 Pendientes <span className="ml-1 opacity-70">{listaPendientes.length}</span>
            </TabChip>
          )}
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
            onGuardado={() => setMantener((m) => (m.includes(p.id) ? m : [...m, p.id]))}
            onCerrado={() => setMantener((m) => m.filter((x) => x !== p.id))}
          />
        ))}
        {visibles.length === 0 && (
          <p className="text-xs text-slate-400 py-3 text-center">
            {buscando ? "No hay coincidencias." : "Nada pendiente aquí 🎉"}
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
  onGuardado,
  onCerrado,
}: {
  pregunta: PreguntaDinamica;
  hijoId: string | null;
  favorita: boolean;
  onToggleFavorita: () => void;
  coParent?: { id: string; nombre: string } | null;
  onGuardado: () => void;
  onCerrado: () => void;
}) {
  const [valor, setValor] = useState("");
  const [fecha, setFecha] = useState("");
  const [editandoFecha, setEditandoFecha] = useState(false);
  const [pending, startTransition] = useTransition();
  const [deshacer, setDeshacer] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const zona = useZona();
  const guardaAlElegir = GUARDA_AL_ELEGIR.includes(pregunta.tipo_entrada);
  const permiteFecha = pregunta.tipo_entrada !== "cita";
  const esNota = pregunta.es_nota;

  function guardar(valorDirecto?: string) {
    const valorFinal = valorDirecto ?? valor;
    if (!valorFinal) return;
    setError(null);
    startTransition(async () => {
      try {
        const r = await guardarRespuestasGuiadas(hijoId, [
          {
            preguntaId: pregunta.id,
            valor: valorFinal,
            respondidoEn: fecha ? inputAIso(fecha, zona) : undefined,
          },
        ]);
        if (r?.error) {
          setError(r.error);
          return;
        }
        setValor("");
        setFecha("");
        setEditandoFecha(false);
        if (r?.ids?.length) {
          setDeshacer(r.ids);
          onGuardado();
        }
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

      <PreguntaCampo
        pregunta={pregunta}
        valor={valor}
        onChange={(v) => {
          setValor(v);
          if (guardaAlElegir && v) guardar(v);
        }}
        coParent={coParent}
      />

      <div className="flex items-center gap-2 mt-2">
        {permiteFecha && (
          <button
            type="button"
            onClick={() => {
              if (!editandoFecha && !fecha) setFecha(isoAInput(new Date(), zona));
              setEditandoFecha((v) => !v);
            }}
            className="text-[11px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
          >
            🕐 {fecha ? "Otra hora" : "Ahora"} ▾
          </button>
        )}
        {!guardaAlElegir ? (
          <button
            type="button"
            onClick={() => guardar()}
            disabled={pending || valor === ""}
            className="ml-auto px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium disabled:opacity-40"
          >
            {pending ? "Guardando…" : esNota ? "Guardar nota" : "Guardar"}
          </button>
        ) : (
          <span className="ml-auto text-[10px] text-slate-400">{pending ? "Guardando…" : "Se guarda al tocar"}</span>
        )}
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

      {deshacer && (
        <div className="mt-2">
          <AvisoDeshacer
            ids={deshacer}
            onCerrar={() => {
              setDeshacer(null);
              onCerrado();
            }}
          />
        </div>
      )}
      {error && <p className="text-[11px] text-rose-500 mt-1.5">{error}</p>}
    </div>
  );
}
