"use client";

import { useState, useTransition } from "react";
import { actualizarNombreFamilia, actualizarZonaHoraria } from "@/app/dashboard/admin/actions";

const ZONAS: { id: string; label: string }[] = [
  { id: "Europe/Madrid", label: "España (Madrid)" },
  { id: "Atlantic/Canary", label: "Islas Canarias" },
  { id: "America/Bogota", label: "Colombia (Bogotá)" },
  { id: "America/Mexico_City", label: "México (Ciudad de México)" },
  { id: "America/Lima", label: "Perú (Lima)" },
  { id: "America/Santiago", label: "Chile (Santiago)" },
  { id: "America/Argentina/Buenos_Aires", label: "Argentina (Buenos Aires)" },
  { id: "America/Caracas", label: "Venezuela (Caracas)" },
  { id: "America/New_York", label: "EE. UU. Este (Nueva York)" },
  { id: "America/Chicago", label: "EE. UU. Centro (Chicago)" },
  { id: "America/Los_Angeles", label: "EE. UU. Pacífico (Los Ángeles)" },
  { id: "Europe/London", label: "Reino Unido (Londres)" },
  { id: "Europe/Paris", label: "Francia / Alemania (París)" },
  { id: "Europe/Lisbon", label: "Portugal (Lisboa)" },
];

export default function FamiliaForm({ nombreInicial, zonaInicial }: { nombreInicial: string; zonaInicial: string }) {
  const [nombre, setNombre] = useState(nombreInicial);
  const [zona, setZona] = useState(zonaInicial);
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const opciones = ZONAS.some((z) => z.id === zona) ? ZONAS : [{ id: zona, label: zona }, ...ZONAS];

  function guardarZona(nueva: string) {
    setZona(nueva);
    setError(null);
    startTransition(async () => {
      const r = await actualizarZonaHoraria(nueva);
      if (r?.error) setError(r.error);
      else setSaved(true);
    });
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4">
      <h2 className="font-semibold text-slate-800 dark:text-slate-100 mb-1">Familia</h2>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
        Este nombre aparece en la app móvil y en la barra de sesión
      </p>
      <div className="flex gap-2 max-w-sm">
        <input
          value={nombre}
          onChange={(e) => { setNombre(e.target.value); setSaved(false); }}
          className="flex-1 rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
        />
        <button
          onClick={() =>
            startTransition(async () => {
              await actualizarNombreFamilia(nombre);
              setSaved(true);
            })
          }
          disabled={pending}
          className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium disabled:opacity-60"
        >
          {pending ? "…" : "Guardar"}
        </button>
      </div>

      <div className="mt-4 max-w-sm">
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">🌍 Zona horaria</label>
        <select
          value={zona}
          onChange={(e) => guardarZona(e.target.value)}
          disabled={pending}
          className="w-full rounded-lg px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
        >
          {opciones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={pending}
          onClick={() => guardarZona(Intl.DateTimeFormat().resolvedOptions().timeZone)}
          className="mt-1.5 text-xs text-indigo-600 dark:text-indigo-400 font-medium"
        >
          📍 Usar la zona de este dispositivo
        </button>
        <p className="text-[10px] text-slate-400 mt-1">
          Todas las horas de la app (registros, resumen del día, historial, semana) usan esta zona.
        </p>
      </div>
      {saved && <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-2">Guardado.</p>}
      {error && <p className="text-[11px] text-rose-500 mt-2">{error}</p>}
    </div>
  );
}
