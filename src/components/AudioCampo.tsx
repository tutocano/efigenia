"use client";

import { useRef, useState } from "react";

// Graba un mensaje de voz con el micrófono (igual que una nota de voz de
// WhatsApp): tocas para empezar, tocas para terminar, escuchas antes de
// guardar y puedes regrabar si no te gustó. No sube nada todavía — solo
// entrega el Blob grabado al componente que lo use (QuickActions), que es
// quien decide cuándo subirlo.
export default function AudioCampo({
  onGrabado,
}: {
  onGrabado: (blob: Blob | null) => void;
}) {
  const [grabando, setGrabando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [urlPreview, setUrlPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const MAX_SEGUNDOS = 120;

  async function empezar() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        setUrlPreview(URL.createObjectURL(blob));
        onGrabado(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setGrabando(true);
      setSegundos(0);
      timerRef.current = setInterval(() => {
        setSegundos((s) => {
          if (s + 1 >= MAX_SEGUNDOS) detener();
          return s + 1;
        });
      }, 1000);
    } catch {
      setError("No pude acceder al micrófono. Revisa los permisos del navegador.");
    }
  }

  function detener() {
    if (timerRef.current) clearInterval(timerRef.current);
    setGrabando(false);
    mediaRecorderRef.current?.stop();
  }

  function regrabar() {
    setUrlPreview(null);
    onGrabado(null);
  }

  return (
    <div className="space-y-2">
      {!urlPreview && !grabando && (
        <button
          type="button"
          onClick={empezar}
          className="w-full py-4 rounded-xl bg-rose-50 dark:bg-rose-950 text-rose-600 dark:text-rose-300 text-sm font-medium flex flex-col items-center gap-1"
        >
          <span className="text-2xl">🎙️</span>
          Tocar para grabar
        </button>
      )}
      {grabando && (
        <button
          type="button"
          onClick={detener}
          className="w-full py-4 rounded-xl bg-rose-600 text-white text-sm font-medium flex flex-col items-center gap-1 animate-pulse"
        >
          <span className="text-2xl">⏹️</span>
          Grabando… {segundos}s (toca para terminar)
        </button>
      )}
      {urlPreview && (
        <div className="space-y-2">
          <audio controls src={urlPreview} className="w-full" />
          <button type="button" onClick={regrabar} className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
            🔁 Regrabar
          </button>
        </div>
      )}
      {error && <p className="text-[11px] text-rose-500">{error}</p>}
    </div>
  );
}
