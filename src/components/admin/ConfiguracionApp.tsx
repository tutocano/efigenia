"use client";

import { useState, useTransition } from "react";
import { actualizarVideoTutorial } from "@/app/dashboard/admin/actions";

export default function ConfiguracionApp({ videoUrlInicial }: { videoUrlInicial: string }) {
  const [url, setUrl] = useState(videoUrlInicial);
  const [pending, startTransition] = useTransition();
  const [guardado, setGuardado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function guardar() {
    setError(null);
    setGuardado(false);
    startTransition(async () => {
      try {
        await actualizarVideoTutorial(url);
        setGuardado(true);
        setTimeout(() => setGuardado(false), 2500);
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo guardar.");
      }
    });
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4">
      <h2 className="font-semibold text-slate-800 dark:text-slate-100 mb-1">Configuración</h2>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
        Video que se ve en la pantalla de Ayuda y en el link de "¿Cómo funciona Efigenia?" del login. Cámbialo aquí
        y se actualiza al instante, sin tocar código.
      </p>
      <div className="flex gap-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=..."
          className="flex-1 rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
        />
        <button
          onClick={guardar}
          disabled={pending}
          className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium disabled:opacity-60"
        >
          {pending ? "Guardando…" : "Guardar"}
        </button>
      </div>
      {guardado && <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-2">Video actualizado.</p>}
      {error && <p className="text-xs text-rose-500 mt-2">{error}</p>}
      <p className="text-[10px] text-slate-400 mt-2">
        Recuerda que si el video es de YouTube, debe estar en "Público" o "No listado" — si está en "Privado", nadie
        más que tú lo va a poder ver.
      </p>
    </div>
  );
}
