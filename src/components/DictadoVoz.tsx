"use client";

import { useState, useTransition } from "react";
import { interpretarDictado, guardarRespuestasGuiadas, type PropuestaDictado } from "@/app/dashboard/actions";
import AudioCampo from "./AudioCampo";
import AvisoDeshacer from "./AvisoDeshacer";
import { useZona } from "./ZonaProvider";

// "🎙️ Dictar": la persona cuenta lo que pasó en una frase, la IA lo convierte
// en registros y ella confirma antes de guardar. Nada se guarda sin confirmar.
export default function DictadoVoz({ hijoId }: { hijoId: string }) {
  const zona = useZona();
  const [abierto, setAbierto] = useState(false);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [propuestas, setPropuestas] = useState<PropuestaDictado[] | null>(null);
  const [elegidas, setElegidas] = useState<boolean[]>([]);
  const [transcripcion, setTranscripcion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [deshacer, setDeshacer] = useState<string[] | null>(null);

  function cerrar() {
    setAbierto(false);
    setAudio(null);
    setPropuestas(null);
    setTranscripcion("");
    setError(null);
  }

  function interpretar() {
    if (!audio) return;
    setError(null);
    const extension = audio.type.includes("mp4") ? "m4a" : "webm";
    const fd = new FormData();
    fd.append("file", audio, `dictado.${extension}`);
    startTransition(async () => {
      const r = await interpretarDictado(fd);
      setTranscripcion(r.transcripcion ?? "");
      if (r.error || !r.propuestas) {
        setError(r.error ?? "No se pudo interpretar el audio.");
        return;
      }
      setPropuestas(r.propuestas);
      setElegidas(r.propuestas.map(() => true));
    });
  }

  function confirmar() {
    if (!propuestas) return;
    const aGuardar = propuestas
      .filter((_, i) => elegidas[i])
      .map((p) => ({ preguntaId: p.preguntaId, valor: p.valor, respondidoEn: p.respondidoEn }));
    if (aGuardar.length === 0) return;
    setError(null);
    startTransition(async () => {
      const r = await guardarRespuestasGuiadas(hijoId, aGuardar);
      if (r?.error) {
        setError(r.error);
        return;
      }
      if (r.ids?.length) setDeshacer(r.ids);
      cerrar();
    });
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="w-full py-2.5 rounded-2xl border border-dashed border-indigo-300 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300 text-sm font-medium"
      >
        🎙️ Dictar lo que pasó
      </button>
      {deshacer && (
        <div className="mt-2">
          <AvisoDeshacer ids={deshacer} mensaje="Registros guardados" onCerrar={() => setDeshacer(null)} />
        </div>
      )}

      {abierto && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={cerrar}>
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-sm shadow-xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">🎙️ Dictar registros</p>
            {!propuestas ? (
              <>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                  Cuenta lo que pasó, por ejemplo: &quot;Tomó biberón a las 3, pañal sucio, y durmió siesta de 4 a 5&quot;.
                  Antes de guardar vas a ver y confirmar cada registro.
                </p>
                <AudioCampo onGrabado={setAudio} />
                {transcripcion && <p className="text-[11px] text-slate-400 mt-2">Escuché: &quot;{transcripcion}&quot;</p>}
                {error && <p className="text-[11px] text-rose-500 mt-2">{error}</p>}
                <button
                  type="button"
                  onClick={interpretar}
                  disabled={!audio || pending}
                  className="w-full mt-3 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
                >
                  {pending ? "Interpretando…" : "Interpretar"}
                </button>
              </>
            ) : (
              <>
                {transcripcion && <p className="text-[11px] text-slate-400 mb-2">Escuché: &quot;{transcripcion}&quot;</p>}
                <div className="space-y-1.5">
                  {propuestas.map((p, i) => (
                    <label
                      key={i}
                      className="flex items-start gap-2 bg-slate-50 dark:bg-slate-800 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
                    >
                      <input
                        type="checkbox"
                        checked={!!elegidas[i]}
                        onChange={() => setElegidas((e) => e.map((v, j) => (j === i ? !v : v)))}
                        className="mt-0.5"
                      />
                      <span>
                        {p.icono ? `${p.icono} ` : ""}
                        <b>{p.pregunta}</b>: {p.valorTexto}
                        {p.respondidoEn && (
                          <span className="block text-[10px] text-slate-400">
                            {new Date(p.respondidoEn).toLocaleString("es-CO", {
                              timeZone: zona,
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        )}
                      </span>
                    </label>
                  ))}
                </div>
                {error && <p className="text-[11px] text-rose-500 mt-2">{error}</p>}
                <button
                  type="button"
                  onClick={confirmar}
                  disabled={pending || !elegidas.some(Boolean)}
                  className="w-full mt-3 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
                >
                  {pending ? "Guardando…" : `Guardar ${elegidas.filter(Boolean).length}`}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={cerrar}
              className="mt-2 w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-500"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
