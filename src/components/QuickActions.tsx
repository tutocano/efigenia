"use client";

import { useState, useTransition } from "react";
import { guardarRespuestasGuiadas, subirYProcesarMensajeVoz } from "@/app/dashboard/actions";
import PreguntaCampo from "./PreguntaCampo";
import type { PreguntaDinamica } from "@/lib/supabase/types";
import FotoCampo from "./FotoCampo";
import AudioCampo from "./AudioCampo";
import HaceTiempo from "./HaceTiempo";
import AvisoDeshacer from "./AvisoDeshacer";

export default function QuickActions({
  hijoId,
  preguntasRapidas = [],
  ultimas = {},
}: {
  hijoId: string;
  preguntasRapidas?: PreguntaDinamica[];
  /** Última vez (ISO) que se respondió cada pregunta, para mostrar "hace 2 h". */
  ultimas?: Record<string, string>;
}) {
  const [deshacer, setDeshacer] = useState<string[] | null>(null);
  const [textoTemporal, setTextoTemporal] = useState("");
  const [preguntaModal, setPreguntaModal] = useState<PreguntaDinamica | null>(null);
  const [pending, startTransition] = useTransition();
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [errorRapido, setErrorRapido] = useState<string | null>(null);
  const [fotoTemporal, setFotoTemporal] = useState("");
  const [notaFoto, setNotaFoto] = useState("");
  const [audioTemporal, setAudioTemporal] = useState<Blob | null>(null);
  const [procesandoAudio, setProcesandoAudio] = useState(false);

  function mostrarConfirmacion(mensaje: string) {
    setConfirmacion(mensaje);
    setTimeout(() => setConfirmacion(null), 2000);
  }

  function responderPreguntaRapida(preguntaId: string, valor: string) {
    setErrorRapido(null);
    startTransition(async () => {
      try {
        const resultado = await guardarRespuestasGuiadas(hijoId, [{ preguntaId, valor }]);
        if (resultado?.error) {
          setErrorRapido(resultado.error);
          return;
        }
        if (resultado?.ids?.length) setDeshacer(resultado.ids);
        else mostrarConfirmacion("¡Guardado!");
      } catch (e) {
        setErrorRapido(e instanceof Error ? e.message : "No se pudo guardar. Intenta de nuevo.");
      }
    });
    setPreguntaModal(null);
  }

  function guardarFotoConNota() {
    if (!preguntaModal || !fotoTemporal) return;
    // Si hay nota, se guarda junto con la foto como JSON (texto + foto en
    // un solo paso, para no obligar a dos acciones separadas). Si no hay
    // nota, se guarda solo la URL de la foto, igual que antes.
    const valor = notaFoto.trim() ? JSON.stringify({ url: fotoTemporal, nota: notaFoto.trim() }) : fotoTemporal;
    responderPreguntaRapida(preguntaModal.id, valor);
  }

  function tocarPreguntaRapida(p: PreguntaDinamica) {
    // Si la acción no necesita una respuesta (Sí/No sin más, o selección sin
    // opciones), un toque la registra de una vez. Si tiene respuesta asociada
    // (opciones, foto, voz, número, texto, Empezó/Terminó), abre el cuadro.
    const sinRespuesta =
      p.tipo_entrada === "toggle" ||
      (p.tipo_entrada === "seleccion_unica" && (p.opciones ?? []).length === 0);
    if (sinRespuesta) {
      responderPreguntaRapida(p.id, "true");
      return;
    }
    setFotoTemporal("");
    setNotaFoto("");
    setAudioTemporal(null);
    setTextoTemporal("");
    setPreguntaModal(p);
  }

  function guardarMensajeVoz() {
    if (!audioTemporal) return;
    setErrorRapido(null);
    setProcesandoAudio(true);
    const extension = audioTemporal.type.includes("mp4") ? "m4a" : "webm";
    const fd = new FormData();
    fd.append("file", audioTemporal, `mensaje.${extension}`);
    startTransition(async () => {
      try {
        const resultado = await subirYProcesarMensajeVoz(fd, hijoId);
        if (resultado?.error) {
          setErrorRapido(resultado.error);
        } else {
          mostrarConfirmacion(`¡Guardado! Clasificado como "${resultado.categoriaNombre ?? "Mensajes de voz"}"`);
        }
      } catch (e) {
        setErrorRapido(e instanceof Error ? e.message : "No se pudo guardar. Intenta de nuevo.");
      } finally {
        setProcesandoAudio(false);
        setPreguntaModal(null);
      }
    });
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-3">
        {preguntasRapidas.map((p) => (
          <button
            key={p.id}
            onClick={() => tocarPreguntaRapida(p)}
            className="flex flex-col items-center justify-center gap-1 aspect-square rounded-3xl bg-violet-50 dark:bg-violet-950 text-violet-700 dark:text-violet-300 border border-violet-100 dark:border-violet-900 text-[11px] font-medium px-1 text-center leading-tight"
          >
            <span className="text-2xl">{p.icono || "⚡"}</span>
            {p.texto}
            {ultimas[p.id] && (
              <HaceTiempo iso={ultimas[p.id]} className="block text-[9px] font-normal opacity-60" />
            )}
          </button>
        ))}
      </div>

      {preguntaModal && (
        <div
          className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
          onClick={() => setPreguntaModal(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-sm shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-3">
              {preguntaModal.icono ? `${preguntaModal.icono} ` : ""}
              {preguntaModal.texto}
            </p>
            {preguntaModal.tipo_entrada === "audio" ? (
              <div className="space-y-2">
                <AudioCampo onGrabado={setAudioTemporal} />
                <button
                  onClick={guardarMensajeVoz}
                  disabled={!audioTemporal || procesandoAudio}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
                >
                  {procesandoAudio ? "Transcribiendo…" : "Guardar"}
                </button>
              </div>
            ) : preguntaModal.tipo_entrada === "foto" ? (
              <div className="space-y-2">
                <FotoCampo valor={fotoTemporal} onChange={setFotoTemporal} />
                <input
                  type="text"
                  placeholder="Nota (opcional)..."
                  value={notaFoto}
                  onChange={(e) => setNotaFoto(e.target.value)}
                  className="w-full text-sm rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
                <button
                  onClick={guardarFotoConNota}
                  disabled={!fotoTemporal}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
                >
                  Guardar
                </button>
              </div>
            ) : preguntaModal.tipo_entrada !== "seleccion_unica" ? (
              <div className="space-y-3">
                <PreguntaCampo pregunta={preguntaModal} valor={textoTemporal} onChange={setTextoTemporal} />
                <button
                  onClick={() => {
                    responderPreguntaRapida(preguntaModal.id, textoTemporal);
                    setTextoTemporal("");
                  }}
                  disabled={!textoTemporal.trim()}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
                >
                  Guardar
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {(preguntaModal.opciones ?? []).map((o) => (
                    <button
                      key={o}
                      onClick={() => responderPreguntaRapida(preguntaModal.id, o)}
                      className="py-3 rounded-xl bg-violet-50 dark:bg-violet-950 text-sm font-medium"
                    >
                      {o}
                    </button>
                ))}
              </div>
            )}
            <button onClick={() => setPreguntaModal(null)} className="mt-3 w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-500">
              Cancelar
            </button>
          </div>
        </div>
      )}
      {deshacer && (
        <div className="mt-3">
          <AvisoDeshacer ids={deshacer} onCerrar={() => setDeshacer(null)} />
        </div>
      )}
      {pending && <p className="text-[11px] text-slate-400 mt-2">Guardando…</p>}
      {confirmacion && !pending && (
        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-2 font-medium">✅ {confirmacion}</p>
      )}
      {errorRapido && !pending && (
        <p className="text-[11px] text-rose-500 mt-2 font-medium">{errorRapido}</p>
      )}
    </div>
  );
}