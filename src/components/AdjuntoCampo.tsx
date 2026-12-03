"use client";

import { useRef, useState } from "react";
import { subirAdjuntoCita } from "@/app/dashboard/actions";

// Campo para adjuntar una foto o un documento (PDF) al marcar una cita como
// "ya la hice" — por ejemplo el resultado de un examen o una orden médica.
// A diferencia de FotoCampo, no fuerza que sea una imagen ni la comprime,
// porque también acepta PDF.
export default function AdjuntoCampo({
  valor,
  onChange,
}: {
  valor: string;
  onChange: (url: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nombreArchivo, setNombreArchivo] = useState<string | null>(null);

  async function manejarArchivo(archivo: File | undefined) {
    if (!archivo) return;
    setError(null);
    setSubiendo(true);
    try {
      const fd = new FormData();
      fd.append("file", archivo, archivo.name);
      const resultado = await subirAdjuntoCita(fd);
      if (resultado.error || !resultado.url) {
        setError(resultado.error || "No se pudo subir el archivo.");
        return;
      }
      setNombreArchivo(archivo.name);
      onChange(resultado.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir el archivo.");
    } finally {
      setSubiendo(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const esImagen = /\.(jpg|jpeg|png|webp)$/i.test(valor);

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => manejarArchivo(e.target.files?.[0])}
      />
      {valor ? (
        <div className="flex items-center gap-2">
          {esImagen ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={valor}
              alt="Adjunto"
              className="w-14 h-14 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <a
              href={valor}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-indigo-600 dark:text-indigo-400 font-medium underline"
            >
              📄 {nombreArchivo || "Ver documento"}
            </a>
          )}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={subiendo}
            className="text-xs text-indigo-600 dark:text-indigo-400 font-medium disabled:opacity-60"
          >
            {subiendo ? "Subiendo…" : "Cambiar"}
          </button>
          <button
            type="button"
            onClick={() => onChange("")}
            disabled={subiendo}
            className="text-xs text-rose-500 font-medium disabled:opacity-60"
          >
            Quitar
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={subiendo}
          className="w-full py-2 rounded-lg bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 disabled:opacity-60"
        >
          {subiendo ? "Subiendo…" : "📎 Adjuntar foto o documento (opcional)"}
        </button>
      )}
      {error && <p className="text-[10px] text-rose-500 mt-1">{error}</p>}
    </div>
  );
}
