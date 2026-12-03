import Link from "next/link";
import { formatearRango, formatearMultiple } from "@/lib/rango";
import { getSessionContextConVista, esRolPadre as esRolPadreFn } from "@/lib/familia";
import { createClient } from "@/lib/supabase/server";
import { getHijos, pickActiveChild, estaEnGestacion, estadoTexto } from "@/lib/hijos";
import QuickActions from "@/components/QuickActions";
import RegistroRapido from "@/components/RegistroRapido";
import CitaAlertas, { type CitaProxima } from "@/components/CitaAlertas";
import type { CategoriaPregunta, PreguntaDinamica } from "@/lib/supabase/types";

export default async function InicioPage({
  searchParams,
}: {
  searchParams: Promise<{ hijo?: string }>;
}) {
  const { familia, miembro } = await getSessionContextConVista();
  const params = await searchParams;
  const hijos = await getHijos(familia.id);
  const hijo = pickActiveChild(hijos, params.hijo);
  const isViewer = miembro.permiso === "lector";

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
  const [{ data: registros }, { data: respuestasRecientes }] = await Promise.all([
    supabase
      .from("registros")
      .select("*, miembros_familia(nombre)")
      .eq("hijo_id", hijo.id)
      .is("archivado_en", null)
      .order("hora_inicio", { ascending: false })
      .limit(6),
    // "Actividad reciente" antes solo mostraba lo del bebé (sueño, comida,
    // pañal...) — las preguntas guiadas (que es como esta familia registra
    // casi todo) quedaban afuera y parecía que no había pasado nada. Ahora
    // se combinan las dos fuentes, igual que en Historial.
    supabase
      .from("respuestas_preguntas")
      .select("id, valor, respondido_en, creado_en, preguntas_dinamicas!inner(texto, icono, tipo_entrada), miembros_familia(nombre)")
      .eq("hijo_id", hijo.id)
      .is("archivado_en", null)
      .order("respondido_en", { ascending: false })
      .limit(6),
  ]);

  const gestacion = estaEnGestacion(hijo);
  const esRolPadre = esRolPadreFn(miembro.rol);

  const [{ data: preguntas }, { data: categorias }] = await Promise.all([
    supabase
      .from("preguntas_dinamicas")
      .select("*")
      .eq("familia_id", familia.id)
      // Se traen TODAS las preguntas activas, sin importar la categoría
      // (antes se filtraba por etapa y las de "Bebé" desaparecían durante
      // el embarazo, y las de "Embarazo" después del nacimiento).
      .eq("activa", true)
      .order("orden", { ascending: true }),
    supabase.from("categorias_pregunta").select("*").order("orden", { ascending: true }),
  ]);

  const categoriasDisponibles = (categorias ?? []) as CategoriaPregunta[];
  // Todo lo que sea "Solo mamá/papá" se oculta por completo para cualquier
  // otro rol — no importa el tema al que pertenezca.
  const todasPreguntas = ((preguntas ?? []) as PreguntaDinamica[])
    .filter((p) => !p.solo_padres || esRolPadre)
    // La nota transcrita de un mensaje de voz la llena la app sola — no se
    // responde a mano. El "Mensaje de voz" (acción rápida) sí se deja.
    .filter((p) => !p.es_sistema || p.tipo_entrada === "audio");
  const preguntasRapidas = todasPreguntas.filter((p) => p.es_accion_rapida);
  const preguntasGuiadas = todasPreguntas.filter((p) => !p.es_accion_rapida);

  // Solo mamá/papá pueden tener citas y ver sus avisos. Buscamos también
  // quién es "el otro" (para ofrecer el checkbox "avisarle también a...").
  let coParent: { id: string; nombre: string } | null = null;
  let citasProximas: CitaProxima[] = [];
  if (esRolPadre) {
    const { data: otrosPadres } = await supabase
      .from("miembros_familia")
      .select("id, nombre")
      .eq("familia_id", familia.id)
      .in("rol", ["padre_madre_1", "padre_madre_2"])
      .neq("id", miembro.id);
    coParent = otrosPadres && otrosPadres.length > 0 ? otrosPadres[0] : null;

    const { data: citasRespuestas } = await supabase
      .from("respuestas_preguntas")
      .select("id, valor, miembro_id, preguntas_dinamicas!inner(texto, tipo_entrada)")
      .eq("familia_id", familia.id)
      .eq("preguntas_dinamicas.tipo_entrada", "cita")
      .is("archivado_en", null);

    const idsCitas = (citasRespuestas ?? []).map((r: any) => r.id);
    const { data: seguimientos } = idsCitas.length
      ? await supabase.from("citas_seguimiento").select("respuesta_id").in("respuesta_id", idsCitas)
      : { data: [] };
    const idsCompletadas = new Set((seguimientos ?? []).map((s: any) => s.respuesta_id));

    const ahora = Date.now();
    citasProximas = (citasRespuestas ?? [])
      .filter((r: any) => !idsCompletadas.has(r.id))
      .map((r: any) => {
        try {
          const parsed = JSON.parse(r.valor);
          if (!parsed?.fecha) return null;
          const esMia = r.miembro_id === miembro.id || parsed.compartirConId === miembro.id;
          if (!esMia) return null;
          const horasFaltan = (new Date(parsed.fecha).getTime() - ahora) / 3600000;
          const horasAviso = parsed.horasAviso ?? 24;
          if (horasFaltan > horasAviso || horasFaltan < -6) return null; // ya pasó hace rato o falta mucho
          return {
            respuestaId: r.id as string,
            titulo: r.preguntas_dinamicas?.texto ?? "Cita",
            fecha: parsed.fecha as string,
            horasFaltan,
          } as CitaProxima;
        } catch {
          return null;
        }
      })
      .filter((c: CitaProxima | null): c is CitaProxima => c !== null);
  }

  const actividadReciente = [
    ...(registros ?? []).map((r: any) => ({
      id: `registro-${r.id}`,
      momento: r.hora_inicio as string,
      icono: iconos[r.tipo] ?? "📝",
      texto: resumenRegistro(r.tipo, r.detalle),
      autor: r.miembros_familia?.nombre ?? null,
    })),
    ...(respuestasRecientes ?? []).map((r: any) => ({
      id: `respuesta-${r.id}`,
      momento: (r.respondido_en ?? r.creado_en) as string,
      icono: r.preguntas_dinamicas?.icono || (r.preguntas_dinamicas?.tipo_entrada === "cita" ? "📅" : "📝"),
      texto: resumenRespuesta(r),
      autor: r.miembros_familia?.nombre ?? null,
    })),
  ]
    .sort((a, b) => new Date(b.momento).getTime() - new Date(a.momento).getTime())
    .slice(0, 6);

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-indigo-500 to-violet-500 rounded-2xl p-4 text-white">
        <p className="text-xs opacity-80">
          {hijo.nombre} · {estadoTexto(hijo)}
        </p>
        <p className="text-sm mt-2 opacity-90">
          {actividadReciente.length} registro{actividadReciente.length === 1 ? "" : "s"} reciente
          {actividadReciente.length === 1 ? "" : "s"}
        </p>
      </div>

      {isViewer && (
        <p className="text-[11px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950 border border-amber-100 dark:border-amber-900 rounded-xl px-3 py-2">
          Tu cuenta es de solo lectura: puedes ver el resumen y las tendencias, pero no registrar datos.
        </p>
      )}

      {citasProximas.length > 0 && <CitaAlertas citas={citasProximas} />}

      {!isViewer && (
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Acciones rápidas</p>
          <QuickActions hijoId={hijo.id} preguntasRapidas={preguntasRapidas} />
        </div>
      )}

      <div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Actividad reciente</p>
        <div className="space-y-2">
          {actividadReciente.map((item) => (
            <ActividadRow key={item.id} icono={item.icono} texto={item.texto} autor={item.autor} momento={item.momento} />
          ))}
          {actividadReciente.length === 0 && (
            <p className="text-xs text-slate-400">Todavía no hay registros para {hijo.nombre}.</p>
          )}
        </div>
      </div>

      {!isViewer && (
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Registrar</p>
          <RegistroRapido
            hijoId={hijo.id}
            preguntas={preguntasGuiadas}
            categorias={categoriasDisponibles}
            coParent={coParent}
          />
        </div>
      )}
    </div>
  );
}

const iconos: Record<string, string> = { sueno: "😴", alimentacion: "🍼", panal: "🧷", salud: "🌡️", animo: "😢" };

function formatFechaHora(iso: string): string {
  const fecha = new Date(iso);
  const clave = fecha.toLocaleDateString("en-CA");
  const hoy = new Date().toLocaleDateString("en-CA");
  const ayer = new Date(Date.now() - 86400000).toLocaleDateString("en-CA");
  const hora = fecha.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
  if (clave === hoy) return `Hoy · ${hora}`;
  if (clave === ayer) return `Ayer · ${hora}`;
  const diaMes = fecha.toLocaleDateString("es-CO", { day: "numeric", month: "short" });
  return `${diaMes} · ${hora}`;
}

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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resumenRespuesta(r: any): string {
  const pregunta = r.preguntas_dinamicas;
  const tipo = pregunta?.tipo_entrada;
  if (tipo === "foto") return pregunta?.texto ?? "Foto";
  if (tipo === "audio") return "Mensaje de voz";
  if (tipo === "rango") return `${pregunta?.texto ?? "Registro"}: ${formatearRango(r.valor)}`;
  if (tipo === "cita" && r.valor) {
    try {
      const parsed = JSON.parse(r.valor);
      if (parsed?.fecha) {
        const f = new Date(parsed.fecha);
        const fmt =
          f.toLocaleDateString("es-CO", { day: "numeric", month: "short" }) +
          " · " +
          f.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
        return `${pregunta?.texto ?? "Cita"}: ${fmt}`;
      }
    } catch {
      // valor inválido, se ignora
    }
    return pregunta?.texto ?? "Cita";
  }
  const valor =
    tipo === "toggle" ? (r.valor === "true" ? "Sí" : "No") : tipo === "seleccion_multiple" ? formatearMultiple(r.valor) : r.valor;
  return `${pregunta?.texto ?? "Pregunta"}: ${valor}`;
}

function ActividadRow({
  icono,
  texto,
  autor,
  momento,
}: {
  icono: string;
  texto: string;
  autor: string | null;
  momento: string;
}) {
  return (
    <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-800 rounded-xl px-3 py-2">
      <span className="text-lg">{icono}</span>
      <div className="flex-1">
        <p className="text-xs text-slate-700 dark:text-slate-200">{texto}</p>
        <p className="text-[10px] text-slate-400">
          {formatFechaHora(momento)}
          {autor ? ` · ${autor}` : ""}
        </p>
      </div>
    </div>
  );
}