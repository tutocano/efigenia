"use client";

import { useState } from "react";

// Dos vistas en Inicio: registrar (acciones + preguntas) y revisar lo reciente.
export default function InicioTabs({
  registrar,
  reciente,
  cantidadReciente,
}: {
  /** null para cuentas de solo lectura (no pueden registrar). */
  registrar: React.ReactNode | null;
  reciente: React.ReactNode;
  cantidadReciente: number;
}) {
  const [tab, setTab] = useState<"registrar" | "reciente">(registrar ? "registrar" : "reciente");

  const clase = (activa: boolean) =>
    `flex-1 py-2 rounded-xl text-sm font-medium ${
      activa
        ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-300 shadow-sm"
        : "text-slate-500 dark:text-slate-400"
    }`;

  return (
    <div className="space-y-4">
      {registrar && (
        <div className="flex gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
          <button type="button" onClick={() => setTab("registrar")} className={clase(tab === "registrar")}>
            ✍️ Registrar
          </button>
          <button type="button" onClick={() => setTab("reciente")} className={clase(tab === "reciente")}>
            🕘 Reciente
            {cantidadReciente > 0 && <span className="ml-1 text-[10px] opacity-60">{cantidadReciente}</span>}
          </button>
        </div>
      )}
      {/* Se montan ambos y se oculta uno, para no perder lo escrito al cambiar de pestaña. */}
      {registrar && <div className={tab === "registrar" ? "" : "hidden"}>{registrar}</div>}
      <div className={tab === "reciente" ? "" : "hidden"}>{reciente}</div>
    </div>
  );
}
