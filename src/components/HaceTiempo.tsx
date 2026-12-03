"use client";

import { useEffect, useState } from "react";

function texto(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h${min % 60 >= 10 && h < 6 ? ` ${min % 60} min` : ""}`;
  const d = Math.floor(h / 24);
  return d === 1 ? "ayer" : `hace ${d} días`;
}

// "hace 2 h" — se calcula en el navegador (después de cargar) para no
// descuadrar con la hora del servidor.
export default function HaceTiempo({ iso, className }: { iso: string; className?: string }) {
  const [t, setT] = useState<string | null>(null);
  useEffect(() => {
    setT(texto(iso));
    const id = setInterval(() => setT(texto(iso)), 60000);
    return () => clearInterval(id);
  }, [iso]);
  return <span className={className}>{t ?? " "}</span>;
}
