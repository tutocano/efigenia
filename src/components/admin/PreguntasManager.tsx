"use client";

import { useEffect, useState, useTransition } from "react";
import { crearPregunta, actualizarPregunta, eliminarPregunta, cambiarActivaPregunta, moverPregunta } from "@/app/dashboard/admin/actions";
import {
  tipoEntradaLabels,
  CATEGORIA_GENERAL_ID,
  CATEGORIA_CITA_ID,
  type CategoriaPregunta,
  type PreguntaDinamica,
} from "@/lib/supabase/types";

const ICONOS_SUGERIDOS = [
  "🌡️", "💊", "🩺", "📅", "😴", "🍼", "🧷", "😢",
  "🎮", "📸", "🤰", "👶", "💧", "💩", "🩹", "😊", "📋", "🌙", "🛁", "💉",
];

export default function PreguntasManager({
  preguntas,
  categorias,
  canWrite,
}: {
  preguntas: PreguntaDinamica[];
  categorias: CategoriaPregunta[];
  canWrite: boolean;
}) {
  const [editing, setEditing] = useState<null | "nuevo" | string>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const editData = editing && editing !== "nuevo" ? preguntas.find((p) => p.id === editing) : null;
  const ordenadas = [...preguntas].sort(
    (a, b) => Number(b.es_accion_rapida) - Number(a.es_accion_rapida) || a.orden - b.orden
  );
  const categoriaPorId = new Map(categorias.map((c) => [c.id, c]));
  const [filtroCat, setFiltroCat] = useState<string>("todas");
  const [soloActivas, setSoloActivas] = useState(false);
  const visibles = ordenadas.filter(
    (q) => (filtroCat === "todas" || q.categoria_id === filtroCat) && (!soloActivas || q.activa)
  );

  function accion(fn: () => Promise<{ error?: string } | void>) {
    setError(null);
    startTransition(async () => {
      const r = await fn();
      if (r && "error" in r && r.error) setError(r.error);
    });
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
      <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="font-semibold text-slate-800 dark:text-slate-100">Preguntas dinámicas</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Definen qué se pregunta en el registro diario y en qué orden</p>
        </div>
        {canWrite && (
          <button onClick={() => setEditing("nuevo")} className="bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium px-4 py-2 rounded-lg shrink-0">
            + Nueva pregunta
          </button>
        )}
      </div>
      <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {[{ id: "todas", nombre: "Todas", icono: null as string | null }, ...categorias].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFiltroCat(c.id)}
              className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border ${
                filtroCat === c.id
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              {c.icono ? `${c.icono} ` : ""}
              {c.nombre}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <input type="checkbox" checked={soloActivas} onChange={(e) => setSoloActivas(e.target.checked)} /> Ocultar las
          desactivadas
        </label>
        <p className="text-[10px] text-slate-400">
          Las acciones rápidas ⚡ siempre van primero. Usa ▲ ▼ para cambiar la prioridad dentro de cada grupo (la de arriba sale primero) y el interruptor para activar o desactivar.
        </p>
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {visibles.map((q) => (
          <div key={q.id} className={`p-3 flex items-start gap-3 ${q.activa ? "" : "opacity-50"}`}>
            {canWrite && (
              <div className="flex flex-col shrink-0">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => accion(() => moverPregunta(q.id, "arriba"))}
                  className="w-8 h-8 text-slate-500 disabled:opacity-30"
                  aria-label="Subir prioridad"
                >
                  ▲
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => accion(() => moverPregunta(q.id, "abajo"))}
                  className="w-8 h-8 text-slate-500 disabled:opacity-30"
                  aria-label="Bajar prioridad"
                >
                  ▼
                </button>
              </div>
            )}
            <span className="text-lg shrink-0 w-6 text-center">{q.icono || "—"}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {q.texto}
              </p>
              <div className="flex flex-wrap gap-1 mt-1.5">
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {categoriaPorId.get(q.categoria_id)?.nombre ?? "—"}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  {tipoEntradaLabels[q.tipo_entrada]}
                </span>
                {q.obligatoria && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300">
                    ✅ Obligatoria
                  </span>
                )}
                {q.solo_padres && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300">
                    Solo mamá/papá
                  </span>
                )}
                {q.es_nota && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900 text-sky-700 dark:text-sky-300">
                    📝 Anotación
                  </span>
                )}
                {q.favorita && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-yellow-100 dark:bg-yellow-900 text-yellow-700 dark:text-yellow-300">
                    ⭐ Favorita
                  </span>
                )}
                {q.frecuencia !== "siempre" && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-900 text-teal-700 dark:text-teal-300">
                    🔁 {q.frecuencia === "diaria" ? "Diaria" : q.frecuencia === "semanal" ? "Semanal" : "Mensual"}
                  </span>
                )}
                {q.etapa !== "todas" && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-fuchsia-100 dark:bg-fuchsia-900 text-fuchsia-700 dark:text-fuchsia-300">
                    {q.etapa === "embarazo" ? "🤰 Solo embarazo" : "👶 Solo después de nacer"}
                  </span>
                )}
                {!q.activa && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    Desactivada
                  </span>
                )}
                {q.es_accion_rapida && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-900 text-violet-700 dark:text-violet-300">
                    ⚡ Acción rápida
                  </span>
                )}
              </div>
              {canWrite && (
                <div className="flex items-center gap-4 mt-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={q.activa}
                    disabled={pending}
                    onClick={() => accion(() => cambiarActivaPregunta(q.id, !q.activa))}
                    className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300"
                  >
                    <span className={`w-9 h-5 rounded-full p-0.5 flex transition ${q.activa ? "bg-emerald-500 justify-end" : "bg-slate-300 dark:bg-slate-600 justify-start"}`}>
                      <span className="w-4 h-4 rounded-full bg-white" />
                    </span>
                    {q.activa ? "Activa" : "Inactiva"}
                  </button>
                  <button onClick={() => setEditing(q.id)} className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
                    ✏️ Editar
                  </button>
                  <button
                    onClick={() => { if (confirm("¿Eliminar esta pregunta?")) startTransition(() => eliminarPregunta(q.id)); }}
                    className="text-xs text-rose-600 dark:text-rose-400 font-medium"
                  >
                    🗑️ Eliminar
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
        {visibles.length === 0 && (
          <p className="text-xs text-slate-400 p-4">No hay preguntas en este filtro.</p>
        )}
      </div>

      {error && (
        <p className="text-xs text-rose-500 px-4 pb-3">{error}</p>
      )}

      {editing && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={() => setEditing(null)}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-sm shadow-xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-slate-800 dark:text-slate-100 mb-3">{editing === "nuevo" ? "Nueva" : "Editar"} pregunta</h3>
            <PreguntaForm
              inicial={editData}
              categorias={categorias}
              siguienteOrden={preguntas.length + 1}
              pending={pending}
              onCancel={() => setEditing(null)}
              onSubmit={(datos) => {
                setError(null);
                startTransition(async () => {
                  try {
                    if (editing === "nuevo") await crearPregunta(datos);
                    else await actualizarPregunta(editing as string, datos);
                    setEditing(null);
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Ocurrió un error.");
                  }
                });
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function PreguntaForm({
  inicial,
  categorias,
  siguienteOrden,
  pending,
  onCancel,
  onSubmit,
}: {
  inicial: PreguntaDinamica | null | undefined;
  categorias: CategoriaPregunta[];
  siguienteOrden: number;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (datos: {
    texto: string;
    categoriaId: string;
    soloPadres: boolean;
    tipoEntrada: string;
    opciones: string[];
    obligatoria: boolean;
    orden: number;
    icono: string;
    esAccionRapida: boolean;
    esNota: boolean;
    favorita: boolean;
    frecuencia: string;
    etapa: string;
  }) => void;
}) {
  const [texto, setTexto] = useState(inicial?.texto ?? "");
  const [categoriaId, setCategoriaId] = useState<string>(inicial?.categoria_id ?? CATEGORIA_GENERAL_ID);
  const [categoriaTocadaAMano, setCategoriaTocadaAMano] = useState(!!inicial);
  const [soloPadres, setSoloPadres] = useState(inicial?.solo_padres ?? false);
  const [tipoEntrada, setTipoEntrada] = useState<string>(inicial?.tipo_entrada ?? "texto");
  const [opciones, setOpciones] = useState((inicial?.opciones ?? []).join(", "));
  const [obligatoria, setObligatoria] = useState(inicial?.obligatoria ?? false);
  const [orden, setOrden] = useState(inicial?.orden ?? siguienteOrden);
  const [icono, setIcono] = useState(inicial?.icono ?? "");
  const [esAccionRapida, setEsAccionRapida] = useState(inicial?.es_accion_rapida ?? false);
  const [esNota, setEsNota] = useState(inicial?.es_nota ?? false);
  const [favorita, setFavorita] = useState(inicial?.favorita ?? false);
  const [frecuencia, setFrecuencia] = useState<string>(inicial?.frecuencia ?? "siempre");
  const [etapa, setEtapa] = useState<string>(inicial?.etapa ?? "todas");
  const puedeSerAccionRapida = tipoEntrada !== "cita" && tipoEntrada !== "audio";

  // Si eliges tipo "Cita", sugerimos automáticamente la categoría
  // "Cita/Calendario" y marcamos "Solo mamá/papá" — mientras no hayas
  // tocado la categoría a mano tú mismo (para no pisarte un cambio manual
  // al editar una pregunta ya existente).
  useEffect(() => {
    if (tipoEntrada === "cita" && !categoriaTocadaAMano) {
      setCategoriaId(CATEGORIA_CITA_ID);
      setSoloPadres(true);
    }
  }, [tipoEntrada, categoriaTocadaAMano]);

  return (
    <div className="space-y-2 text-sm">
      <div className="flex gap-2">
        {[
          { v: false, label: "❓ Pregunta" },
          { v: true, label: "📝 Anotación" },
        ].map((o) => (
          <button
            key={o.label}
            type="button"
            onClick={() => {
              setEsNota(o.v);
              if (o.v) setTipoEntrada("texto");
            }}
            className={`flex-1 py-2 rounded-xl text-xs font-medium border ${
              esNota === o.v
                ? "bg-indigo-600 text-white border-indigo-600"
                : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={esNota ? "Título de la anotación (ej. Hito / noticia)" : "Texto de la pregunta"} className="w-full rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
      <div>
        <div className="flex flex-wrap gap-1.5 mb-1.5">
          {ICONOS_SUGERIDOS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => setIcono(emoji)}
              className={`w-9 h-9 rounded-lg text-base flex items-center justify-center border ${
                icono === emoji
                  ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950"
                  : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              }`}
            >
              {emoji}
            </button>
          ))}
        </div>
        <input
          value={icono}
          onChange={(e) => setIcono(e.target.value)}
          placeholder="O escribe otro emoji aquí — opcional"
          maxLength={4}
          className="w-full rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
        />
      </div>
      <div>
        <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Categoría</label>
        <select
          value={categoriaId}
          onChange={(e) => {
            setCategoriaTocadaAMano(true);
            setCategoriaId(e.target.value);
          }}
          className="w-full rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
        >
          {[...categorias].sort((a, b) => a.orden - b.orden).map((c) => (
            <option key={c.id} value={c.id}>
              {c.icono ? `${c.icono} ` : ""}
              {c.nombre}
            </option>
          ))}
        </select>
        <p className="text-[10px] text-slate-400 mt-1">
          Si no eliges una, queda en &quot;Información general&quot;. Las preguntas tipo &quot;Cita&quot; se sugieren
          automáticamente en &quot;Cita/Calendario&quot;.
        </p>
      </div>
      {!esNota && <select value={tipoEntrada} onChange={(e) => setTipoEntrada(e.target.value)} className="w-full rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
        {Object.entries(tipoEntradaLabels)
          // "Mensaje de voz" es de sistema — no se puede crear otra a mano.
          .filter(([k]) => k !== "audio")
          .map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
      </select>}
      {(tipoEntrada === "seleccion_unica" || tipoEntrada === "seleccion_multiple") && !esNota && (
        <input
          value={opciones}
          onChange={(e) => setOpciones(e.target.value)}
          placeholder="Opciones separadas por coma"
          className="w-full rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
        />
      )}
      {tipoEntrada === "foto" || tipoEntrada === "rango" || tipoEntrada === "texto" || tipoEntrada === "numero" && (
        <p className="text-[10px] text-slate-400">
          No requiere configuración adicional: el usuario podrá tomar o elegir una foto al responder.
        </p>
      )}
      {tipoEntrada === "cita" && (
        <p className="text-[10px] text-slate-400">
          Al crearla eligen fecha/hora y con cuántas horas de anticipación avisar (24, 48 o 72). El aviso les
          aparece a los dos padres al entrar a Inicio, se puede agregar al calendario del celular, y al terminar la
          cita se marca "Ya la hice" con comentario y foto/documento opcional.
        </p>
      )}
      <div>
        <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">¿Cada cuánto se responde?</label>
        <select value={frecuencia} onChange={(e) => setFrecuencia(e.target.value)} className="w-full rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <option value="siempre">Cuando quiera (sin recordatorio)</option>
          <option value="diaria">Una vez al día</option>
          <option value="semanal">Una vez por semana</option>
          <option value="mensual">Una vez al mes</option>
        </select>
        <p className="text-[10px] text-slate-400 mt-1">Las diarias, semanales y mensuales aparecen en &quot;Pendientes&quot; hasta que se responden.</p>
      </div>
      <div>
        <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">¿En qué etapa aplica?</label>
        <select value={etapa} onChange={(e) => setEtapa(e.target.value)} className="w-full rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <option value="todas">Siempre</option>
          <option value="embarazo">Solo durante el embarazo</option>
          <option value="bebe">Solo después de nacer</option>
        </select>
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={favorita} onChange={(e) => setFavorita(e.target.checked)} /> ⭐ Favorita (sale
        primero en Inicio)
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={obligatoria} onChange={(e) => setObligatoria(e.target.checked)} /> Obligatoria
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={soloPadres} onChange={(e) => setSoloPadres(e.target.checked)} /> Solo mamá/papá
        (independiente de la categoría)
      </label>
      <div>
        <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Orden en la lista</label>
        <input
          type="number"
          value={orden}
          onChange={(e) => setOrden(Number(e.target.value))}
          className="w-20 rounded-lg px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
        />
        <p className="text-[10px] text-slate-400 mt-1">
          En qué posición aparece esta pregunta frente a las demás — la de número más bajo sale primero. No tiene
          relación con "Obligatoria".
        </p>
      </div>
      <label className={`flex items-center gap-2 ${puedeSerAccionRapida ? "" : "opacity-40"}`}>
        <input
          type="checkbox"
          checked={esAccionRapida}
          disabled={!puedeSerAccionRapida}
          onChange={(e) => setEsAccionRapida(e.target.checked)}
        />
        Mostrar como acción rápida (botón de un toque; si tiene respuesta, se abre; si no, se registra directo)
      </label>
      {!puedeSerAccionRapida && (
        <p className="text-[10px] text-slate-400">
          Las citas no pueden ser acción rápida.
        </p>
      )}
      <div className="flex gap-2 pt-2">
        <button onClick={onCancel} className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-500">Cancelar</button>
        <button
          onClick={() =>
            onSubmit({
              texto,
              categoriaId,
              soloPadres,
              tipoEntrada,
              opciones: opciones.split(",").map((s) => s.trim()).filter(Boolean),
              obligatoria,
              orden,
              icono,
              esAccionRapida,
              esNota,
              favorita,
              frecuencia,
              etapa,
            })
          }
          disabled={pending || !texto}
          className="flex-1 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium disabled:opacity-60"
        >
          {pending ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </div>
  );
}
