"use client";

import { useState, useTransition } from "react";
import { cambiarVistaPrevia } from "@/app/dashboard/vista-previa-actions";
import { rolLabels, type RolFamiliar } from "@/lib/supabase/types";

export interface MiembroPrevisualizable {
  id: string;
  nombre: string;
  rol: RolFamiliar;
}

export default function VistaPreviaSelector({
  vistaActualId,
  miembros,
}: {
  vistaActualId: string | null;
  miembros: MiembroPrevisualizable[];
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function cambiar(valor: string) {
    setError(null);
    startTransition(async () => {
      const resultado = await cambiarVistaPrevia(valor);
      if (resultado?.error) setError(resultado.error);
    });
  }

  return (
    <div className="text-[11px]">
      <div className="flex items-center gap-1.5">
        <span className="text-slate-400">👁️ Ver como:</span>
        <select
          value={vistaActualId ?? ""}
          onChange={(e) => cambiar(e.target.value)}
          disabled={pending}
          className="rounded-lg px-1.5 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
        >
          <option value="">Normal (mi cuenta real)</option>
          {miembros.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nombre} · {rolLabels[m.rol]}
            </option>
          ))}
        </select>
      </div>
      {error && <p className="text-rose-500 mt-1">{error}</p>}
    </div>
  );
}
