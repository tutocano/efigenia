"use client";

import { useEffect, useRef, useState } from "react";
import { deshacerRespuestas } from "@/app/dashboard/actions";

// Aviso "✅ Guardado · Deshacer" que desaparece solo a los 6 segundos.
export default function AvisoDeshacer({
  ids,
  mensaje = "Guardado",
  onCerrar,
}: {
  ids: string[];
  mensaje?: string;
  onCerrar: () => void;
}) {
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;
  useEffect(() => {
    const t = setTimeout(() => cerrarRef.current(), 6000);
    return () => clearTimeout(t);
  }, [ids]);

  async function deshacer() {
    setTrabajando(true);
    const r = await deshacerRespuestas(ids);
    setTrabajando(false);
    if (r?.error) setError(r.error);
    else onCerrar();
  }

  return (
    <div className="flex items-center justify-between gap-3 bg-emerald-50 dark:bg-emerald-950 border border-emerald-100 dark:border-emerald-900 rounded-xl px-3 py-2">
      <span className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
        ✅ {mensaje}
        {error && <span className="text-rose-500 ml-2">{error}</span>}
      </span>
      <button
        type="button"
        onClick={deshacer}
        disabled={trabajando}
        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 disabled:opacity-50"
      >
        {trabajando ? "…" : "↩ Deshacer"}
      </button>
    </div>
  );
}
