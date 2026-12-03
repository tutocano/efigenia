import Link from "next/link";
import { formatearRango, formatearMultiple } from "@/lib/rango";
import { getSessionContext } from "@/lib/familia";
import { createClient } from "@/lib/supabase/server";
import { getHijos, pickActiveChild } from "@/lib/hijos";
import HistorialView, { type ItemHistorial } from "@/components/HistorialView";

const iconosRegistro: Record<string, string> = {
  sueno: "😴",
  alimentacion: "🍼",
  panal: "🧷",
  salud: "🌡️",
  animo: "😢",
};

function resumenRegistro(tipo: string, detalle: Record<string, unknown>): string {
  switch (tipo) {
    case "sueno":
      return `Siesta: ${detalle.duracion_minutos ?? "?"} min`;
    case "alimentacion":
      return `Alimentación: ${detalle.tipo ?? ""}${detalle.lado ? ` (${detalle.lado})` : ""}`;
    case "panal":
      return `Pañal: ${detalle.tipo ?? ""}`;
    case "salud":
      return `Malestar: ${detalle.malestar ?? ""}`;
    case "animo":
      return detalle.nivel_llanto ? `Llanto: ${detalle.nivel_llanto}` : "Juego / tummy time";
    default:
      return "Registro";
  }
}

export default async function HistorialPage({
  searchParams,
}: {
  searchParams: Promise<{ hijo?: string }>;
}) {
  const { familia, miembro } = await getSessionContext();
  const zona = familia.zona_horaria || "America/Bogota";
  const canDelete = miembro.permiso === "editor";
  const params = await searchParams;
  const hijos = await getHijos(familia.id);
  const hijo = pickActiveChild(hijos, params.hijo);

  if (!hijo) {
    return (
      <div className="text-sm text-slate-500 dark:text-slate-400">
        Todavía no hay hijos registrados.{" "}
        <Link href="/dashboard/admin/hijos" className="text-indigo-600 dark:text-indigo-400 font-medium">
          Agrega uno en Panel admin → Hijos
        </Link>
        .
      </div>
    );
  }

  const supabase = await createClient();

  const [{ data: registros }, { data: respuestas }, { data: categorias }] = await Promise.all([
    supabase
      .from("registros")
      .select("*, miembros_familia(nombre)")
      .eq("hijo_id", hijo.id)
      .order("hora_inicio", { ascending: false })
      .limit(150),
    supabase
      .from("respuestas_preguntas")
      .select("*, preguntas_dinamicas!inner(texto, icono, tipo_entrada, opciones, categoria_id, categorias_pregunta(nombre)), miembros_familia(nombre)")
      .eq("hijo_id", hijo.id)
      .order("respondido_en", { ascending: false })
      .limit(250),
    supabase.from("categorias_pregunta").select("id, nombre"),
  ]);

  // Mapa para resolver el override de categoría por respuesta (lo usa la
  // nota transcrita de un mensaje de voz, que puede caer en categorías
  // distintas a la de su pregunta cada vez).
  const nombrePorCategoriaId = new Map((categorias ?? []).map((c: any) => [c.id, c.nombre]));

  const idsCitasVisibles = (respuestas ?? [])
    .filter((r: any) => r.preguntas_dinamicas?.tipo_entrada === "cita")
    .map((r: any) => r.id);
  const { data: seguimientosCitas } = idsCitasVisibles.length
    ? await supabase.from("citas_seguimiento").select("*").in("respuesta_id", idsCitasVisibles)
    : { data: [] };
  const seguimientoPorRespuesta = new Map((seguimientosCitas ?? []).map((s: any) => [s.respuesta_id, s]));

  const itemsRegistros: ItemHistorial[] = (registros ?? []).map((r: any) => ({
    id: `registro-${r.id}`,
    kind: "registro" as const,
    rawId: r.id as string,
    momento: r.hora_inicio,
    icono: iconosRegistro[r.tipo] ?? "📝",
    texto: resumenRegistro(r.tipo, r.detalle),
    autor: r.miembros_familia?.nombre ?? null,
    etiqueta: "Bebé",
    archivado: !!r.archivado_en,
  }));

  const itemsRespuestas: ItemHistorial[] = (respuestas ?? []).map((r: any) => {
    const pregunta = r.preguntas_dinamicas;
    const esFoto = pregunta?.tipo_entrada === "foto";
    const esCita = pregunta?.tipo_entrada === "cita";
    const esAudio = pregunta?.tipo_entrada === "audio";
    const valor =
      pregunta?.tipo_entrada === "toggle"
        ? r.valor === "true" ? "Sí" : "No"
        : pregunta?.tipo_entrada === "rango"
        ? formatearRango(r.valor, zona)
        : pregunta?.tipo_entrada === "seleccion_multiple"
        ? formatearMultiple(r.valor)
        : r.valor;

    // Las fotos con nota se guardan como JSON ({url, nota}) para poder
    // mostrar ambas juntas; las fotos sin nota siguen siendo solo la URL
    // (formato anterior, se mantiene compatible).
    let fotoUrl: string | null = null;
    let textoFoto = pregunta?.texto ?? "Foto";
    if (esFoto) {
      try {
        const parsed = JSON.parse(r.valor);
        if (parsed && typeof parsed === "object" && parsed.url) {
          fotoUrl = parsed.url;
          textoFoto = parsed.nota ? `${pregunta?.texto ?? "Foto"} · ${parsed.nota}` : pregunta?.texto ?? "Foto";
        } else {
          fotoUrl = r.valor;
        }
      } catch {
        fotoUrl = r.valor;
      }
    }

    // Las citas se guardan como JSON ({fecha, horasAviso}).
    let citaFecha: string | null = null;
    let textoCita = pregunta?.texto ?? "Cita";
    if (esCita && r.valor) {
      try {
        const parsed = JSON.parse(r.valor);
        if (parsed && typeof parsed === "object" && parsed.fecha) {
          citaFecha = parsed.fecha;
          const f = new Date(parsed.fecha);
          const fmt = f.toLocaleDateString("es-CO", { timeZone: zona, day: "numeric", month: "short" }) + " · " +
            f.toLocaleTimeString("es-CO", { timeZone: zona, hour: "2-digit", minute: "2-digit" });
          textoCita = `${pregunta?.texto ?? "Cita"}: ${fmt}`;
        }
      } catch {
        // valor inválido, se ignora
      }
    }
    const seguimiento = esCita ? seguimientoPorRespuesta.get(r.id) : null;
    if (seguimiento) {
      textoCita += ` · ✅ Hecha${seguimiento.comentario ? `: ${seguimiento.comentario}` : ""}`;
    }
    // Si el adjunto de "ya la hice" es una imagen, se muestra como miniatura
    // igual que las fotos normales; si es un PDF, se deja como texto/enlace.
    const archivoEsImagen = seguimiento?.archivo_url && /\.(jpg|jpeg|png|webp)$/i.test(seguimiento.archivo_url);
    if (seguimiento?.archivo_url && !archivoEsImagen) {
      textoCita += ` · 📄 ${seguimiento.archivo_url}`;
    }

    // Editar solo tiene sentido para respuestas "simples" (texto, sí/no,
    // número, selección, escala) — fotos, citas y el audio en sí tienen su
    // propio flujo (la nota transcrita del audio SÍ se puede corregir).
    const esEditable = !esFoto && !esCita && !esAudio;

    return {
      id: `respuesta-${r.id}`,
      kind: "respuesta" as const,
      rawId: r.id as string,
      momento: r.respondido_en ?? r.creado_en,
      icono: pregunta?.icono || (esCita ? "📅" : esAudio ? "🎙️" : "📝"),
      texto: esFoto ? textoFoto : esCita ? textoCita : esAudio ? "Mensaje de voz" : `${pregunta?.texto ?? "Pregunta"}: ${valor}`,
      autor: r.miembros_familia?.nombre ?? null,
      fotoUrl: esCita ? (archivoEsImagen ? seguimiento!.archivo_url : null) : fotoUrl,
      audioUrl: esAudio ? (r.valor as string) : undefined,
      etiqueta: nombrePorCategoriaId.get(r.categoria_id) ?? pregunta?.categorias_pregunta?.nombre ?? "General",
      citaTitulo: esCita ? pregunta?.texto ?? "Cita" : undefined,
      citaFecha: citaFecha ?? undefined,
      editable: esEditable,
      tipoEntrada: esEditable ? pregunta?.tipo_entrada : undefined,
      opciones: esEditable ? pregunta?.opciones ?? null : undefined,
      preguntaTexto: esEditable ? pregunta?.texto ?? "Pregunta" : undefined,
      valorRaw: esEditable ? (r.valor ?? "") : undefined,
      archivado: !!r.archivado_en,
    };
  });

  const items = [...itemsRegistros, ...itemsRespuestas].sort(
    (a, b) => new Date(b.momento).getTime() - new Date(a.momento).getTime()
  );

  return <HistorialView items={items} canDelete={canDelete} nombreHijo={hijo.nombre} />;
}