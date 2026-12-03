"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import HistorialRow from "./HistorialRow";
import { archivarEnLote, eliminarEnLote } from "@/app/dashboard/actions";

export interface ItemHistorial {
  id: string;
  kind: "registro" | "respuesta";
  rawId: string;
  momento: string;
  icono: string;
  texto: string;
  autor: string | null;
  fotoUrl?: string | null;
  audioUrl?: string | null;
  etiqueta: string;
  citaTitulo?: string;
  citaFecha?: string;
  /** Solo para respuestas simples (no foto/cita): se puede corregir el valor y/o la fecha. */
  editable?: boolean;
  tipoEntrada?: string;
  opciones?: string[] | null;
  preguntaTexto?: string;
  valorRaw?: string;
  /** true si está archivado — no aparece en Inicio/Semana/alertas, solo aquí detrás de "Ver archivo". */
  archivado: boolean;
}

// Lunes de la semana calendario a la que pertenece `fecha` (para agrupar en la vista de lista).
function inicioDeSemana(fecha: Date): Date {
  const d = new Date(fecha);
  const dia = d.getDay(); // 0 = domingo … 6 = sábado
  const diff = (dia === 0 ? -6 : 1) - dia; // retrocede hasta el lunes
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

// Para el calendario: el día en que "vive" cada entrada. Los registros y
// respuestas normales usan el día en que se crearon; las citas usan el día
// del appointment (que puede ser distinto al día en que se registró la cita).
function fechaCalendario(item: ItemHistorial): string {
  const base = item.citaFecha ?? item.momento;
  return new Date(base).toLocaleDateString("en-CA"); // YYYY-MM-DD local
}

export default function HistorialView({
  items,
  canDelete,
  nombreHijo,
}: {
  items: ItemHistorial[];
  canDelete: boolean;
  nombreHijo: string;
}) {
  const [vista, setVista] = useState<"lista" | "calendario">("lista");
  const [verArchivo, setVerArchivo] = useState(false);
  const [modoSeleccion, setModoSeleccion] = useState(false);
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const itemsVisibles = useMemo(() => items.filter((i) => i.archivado === verArchivo), [items, verArchivo]);
  const cantidadArchivada = useMemo(() => items.filter((i) => i.archivado).length, [items]);

  function alternarSeleccion(id: string) {
    setSeleccionados((s) => {
      const copia = new Set(s);
      if (copia.has(id)) copia.delete(id);
      else copia.add(id);
      return copia;
    });
  }

  function salirDeSeleccion() {
    setModoSeleccion(false);
    setSeleccionados(new Set());
  }

  function itemsSeleccionadosComoLote() {
    return itemsVisibles
      .filter((i) => seleccionados.has(i.id))
      .map((i) => ({ kind: i.kind, id: i.rawId }));
  }

  function archivarSeleccionados(archivar: boolean) {
    const lote = itemsSeleccionadosComoLote();
    if (lote.length === 0) return;
    setError(null);
    startTransition(async () => {
      const resultado = await archivarEnLote(lote, archivar);
      if (resultado?.error) setError(resultado.error);
      else salirDeSeleccion();
    });
  }

  function eliminarSeleccionados() {
    const lote = itemsSeleccionadosComoLote();
    if (lote.length === 0) return;
    if (!confirm(`¿Eliminar ${lote.length} elemento(s)? No se puede deshacer.`)) return;
    setError(null);
    startTransition(async () => {
      const resultado = await eliminarEnLote(lote);
      if (resultado?.error) setError(resultado.error);
      else salirDeSeleccion();
    });
  }

  return (
    <div className="space-y-4 pb-16">
      <div>
        <div className="flex items-center justify-between">
          <p className="font-semibold text-slate-800 dark:text-slate-100">Historial de {nombreHijo}</p>
          <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setVista("lista")}
              className={`px-2.5 py-1 rounded-md font-medium ${
                vista === "lista" ? "bg-white dark:bg-slate-900 shadow-sm" : "text-slate-500 dark:text-slate-400"
              }`}
            >
              📜 Lista
            </button>
            <button
              type="button"
              onClick={() => setVista("calendario")}
              className={`px-2.5 py-1 rounded-md font-medium ${
                vista === "calendario" ? "bg-white dark:bg-slate-900 shadow-sm" : "text-slate-500 dark:text-slate-400"
              }`}
            >
              🗓️ Calendario
            </button>
          </div>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          {vista === "lista"
            ? "Todo junto y en orden, agrupado por semana: bebé, bebé en gestación y madre."
            : "Las citas aparecen el día del appointment; el resto, el día en que se registró."}
        </p>
      </div>

      {canDelete && (
        <div className="flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => {
              setVerArchivo((v) => !v);
              salirDeSeleccion();
            }}
            className={`font-medium px-2.5 py-1 rounded-lg ${
              verArchivo
                ? "bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900"
                : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
            }`}
          >
            {verArchivo ? "📦 Viendo archivo" : `📦 Ver archivo${cantidadArchivada > 0 ? ` (${cantidadArchivada})` : ""}`}
          </button>
          <button
            type="button"
            onClick={() => {
              if (modoSeleccion) salirDeSeleccion();
              else setModoSeleccion(true);
            }}
            className="font-medium text-indigo-600 dark:text-indigo-400"
          >
            {modoSeleccion ? "Cancelar selección" : "☑️ Elegir varios"}
          </button>
        </div>
      )}

      {verArchivo && (
        <p className="text-[11px] text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-lg px-3 py-2">
          Esto ya no aparece en Inicio, Semana ni en las alertas — pero sigue aquí por si lo necesitas.
        </p>
      )}

      {vista === "lista" ? (
        <VistaLista
          items={itemsVisibles}
          canDelete={canDelete}
          nombreHijo={nombreHijo}
          verArchivo={verArchivo}
          modoSeleccion={modoSeleccion}
          seleccionados={seleccionados}
          onToggleSeleccion={alternarSeleccion}
        />
      ) : (
        <VistaCalendario
          items={itemsVisibles}
          canDelete={canDelete}
          verArchivo={verArchivo}
          modoSeleccion={modoSeleccion}
          seleccionados={seleccionados}
          onToggleSeleccion={alternarSeleccion}
        />
      )}

      {modoSeleccion && (
        <div className="fixed bottom-16 md:bottom-4 inset-x-0 px-4 z-40">
          <div className="max-w-2xl mx-auto bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-2xl shadow-xl px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-xs font-medium">{seleccionados.size} seleccionado(s)</span>
            <div className="flex gap-3">
              {verArchivo ? (
                <button
                  type="button"
                  onClick={() => archivarSeleccionados(false)}
                  disabled={pending || seleccionados.size === 0}
                  className="text-xs font-medium disabled:opacity-40"
                >
                  ♻️ Desarchivar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => archivarSeleccionados(true)}
                  disabled={pending || seleccionados.size === 0}
                  className="text-xs font-medium disabled:opacity-40"
                >
                  📦 Archivar
                </button>
              )}
              <button
                type="button"
                onClick={eliminarSeleccionados}
                disabled={pending || seleccionados.size === 0}
                className="text-xs font-medium text-rose-400 disabled:opacity-40"
              >
                🗑️ Eliminar
              </button>
            </div>
          </div>
          {error && <p className="text-[11px] text-rose-500 text-center mt-1">{error}</p>}
        </div>
      )}
    </div>
  );
}

interface PropsComunes {
  canDelete: boolean;
  verArchivo?: boolean;
  modoSeleccion?: boolean;
  seleccionados?: Set<string>;
  onToggleSeleccion?: (id: string) => void;
}

function VistaLista({
  items,
  canDelete,
  nombreHijo,
  verArchivo,
  modoSeleccion,
  seleccionados,
  onToggleSeleccion,
}: PropsComunes & {
  items: ItemHistorial[];
  nombreHijo: string;
}) {
  const grupos = useMemo(() => {
    const claveSemanaActual = inicioDeSemana(new Date()).toLocaleDateString("en-CA");
    const grupos: { clave: string; etiqueta: string; items: ItemHistorial[] }[] = [];
    for (const item of items) {
      const inicio = inicioDeSemana(new Date(item.momento));
      const clave = inicio.toLocaleDateString("en-CA");
      let grupo = grupos.find((g) => g.clave === clave);
      if (!grupo) {
        const fin = new Date(inicio);
        fin.setDate(fin.getDate() + 6);
        const formatoCorto = (d: Date) => d.toLocaleDateString("es-CO", { day: "numeric", month: "short" });
        let etiqueta = `Semana del ${formatoCorto(inicio)} al ${formatoCorto(fin)}`;
        if (clave === claveSemanaActual) etiqueta = `Esta semana · ${etiqueta}`;
        grupo = { clave, etiqueta, items: [] };
        grupos.push(grupo);
      }
      grupo.items.push(item);
    }
    return grupos;
  }, [items]);

  return (
    <div className="space-y-5">
      {grupos.map((grupo) => (
        <div key={grupo.clave}>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">{grupo.etiqueta}</p>
          <div className="space-y-2">
            {grupo.items.map((item) => (
              <HistorialRow
                key={item.id}
                kind={item.kind}
                rawId={item.rawId}
                icono={item.icono}
                texto={item.texto}
                momento={item.momento}
                autor={item.autor}
                canDelete={canDelete}
                fotoUrl={item.fotoUrl}
                audioUrl={item.audioUrl}
                etiqueta={item.etiqueta}
                citaTitulo={item.citaTitulo}
                citaFecha={item.citaFecha}
                editable={item.editable}
                tipoEntrada={item.tipoEntrada}
                opciones={item.opciones}
                preguntaTexto={item.preguntaTexto}
                valorRaw={item.valorRaw}
                archivado={item.archivado}
                modoSeleccion={modoSeleccion}
                seleccionado={seleccionados?.has(item.id)}
                onToggleSeleccion={() => onToggleSeleccion?.(item.id)}
              />
            ))}
          </div>
        </div>
      ))}

      {items.length === 0 && (
        <div className="text-center py-10 bg-slate-50 dark:bg-slate-800/50 rounded-2xl">
          <p className="text-3xl mb-2">{verArchivo ? "📦" : "📜"}</p>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {verArchivo ? "No hay nada archivado" : `Todavía no hay nada registrado para ${nombreHijo}`}
          </p>
          {!verArchivo && (
            <p className="text-xs text-slate-400 mt-1">
              Ve a{" "}
              <Link href="/dashboard" className="text-indigo-600 dark:text-indigo-400 font-medium">
                Inicio
              </Link>{" "}
              y registra la primera actividad — aparecerá aquí al instante.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

const DIAS_SEMANA = ["L", "M", "M", "J", "V", "S", "D"];

function VistaCalendario({
  items,
  canDelete,
  modoSeleccion,
  seleccionados,
  onToggleSeleccion,
}: PropsComunes & { items: ItemHistorial[] }) {
  const hoyClave = new Date().toLocaleDateString("en-CA");
  const [mes, setMes] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [diaSeleccionado, setDiaSeleccionado] = useState<string | null>(hoyClave);

  const porDia = useMemo(() => {
    const mapa = new Map<string, ItemHistorial[]>();
    for (const item of items) {
      const clave = fechaCalendario(item);
      if (!mapa.has(clave)) mapa.set(clave, []);
      mapa.get(clave)!.push(item);
    }
    return mapa;
  }, [items]);

  const primerDiaSemana = (mes.getDay() + 6) % 7; // 0 = lunes
  const diasEnMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
  const celdas: (string | null)[] = [
    ...Array(primerDiaSemana).fill(null),
    ...Array.from({ length: diasEnMes }, (_, i) => {
      const d = new Date(mes.getFullYear(), mes.getMonth(), i + 1);
      return d.toLocaleDateString("en-CA");
    }),
  ];

  const itemsDelDia = diaSeleccionado ? porDia.get(diaSeleccionado) ?? [] : [];

  function cambiarMes(delta: number) {
    setMes((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
  }

  return (
    <div className="space-y-3">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3">
        <div className="flex items-center justify-between mb-2">
          <button type="button" onClick={() => cambiarMes(-1)} className="text-slate-400 px-2 py-1">
            ◀
          </button>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200 capitalize">
            {mes.toLocaleDateString("es-CO", { month: "long", year: "numeric" })}
          </p>
          <button type="button" onClick={() => cambiarMes(1)} className="text-slate-400 px-2 py-1">
            ▶
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-slate-400 mb-1">
          {DIAS_SEMANA.map((d, i) => (
            <div key={i}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {celdas.map((clave, i) => {
            if (!clave) return <div key={i} />;
            const itemsDia = porDia.get(clave) ?? [];
            const tieneCita = itemsDia.some((it) => it.citaFecha);
            const esHoy = clave === hoyClave;
            const esSeleccionado = clave === diaSeleccionado;
            return (
              <button
                key={clave}
                type="button"
                onClick={() => setDiaSeleccionado(clave)}
                className={`aspect-square rounded-lg text-xs flex flex-col items-center justify-center gap-0.5 ${
                  esSeleccionado
                    ? "bg-indigo-600 text-white"
                    : esHoy
                      ? "bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300"
                      : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <span>{Number(clave.slice(-2))}</span>
                {itemsDia.length > 0 && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      tieneCita ? "bg-amber-400" : esSeleccionado ? "bg-white" : "bg-indigo-400"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
          {diaSeleccionado
            ? new Date(diaSeleccionado + "T00:00:00").toLocaleDateString("es-CO", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })
            : "Selecciona un día"}
        </p>
        <div className="space-y-2">
          {itemsDelDia.map((item) => (
            <HistorialRow
              key={item.id}
              kind={item.kind}
              rawId={item.rawId}
              icono={item.icono}
              texto={item.texto}
              momento={item.momento}
              autor={item.autor}
              canDelete={canDelete}
              fotoUrl={item.fotoUrl}
              audioUrl={item.audioUrl}
              etiqueta={item.etiqueta}
              citaTitulo={item.citaTitulo}
              citaFecha={item.citaFecha}
              editable={item.editable}
              tipoEntrada={item.tipoEntrada}
              opciones={item.opciones}
              preguntaTexto={item.preguntaTexto}
              valorRaw={item.valorRaw}
              archivado={item.archivado}
              modoSeleccion={modoSeleccion}
              seleccionado={seleccionados?.has(item.id)}
              onToggleSeleccion={() => onToggleSeleccion?.(item.id)}
            />
          ))}
          {itemsDelDia.length === 0 && (
            <p className="text-xs text-slate-400">Nada registrado ese día.</p>
          )}
        </div>
      </div>
    </div>
  );
}
