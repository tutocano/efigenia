import Link from "next/link";
import { formatearRango, formatearMultiple, parseRango, minutosRango } from "@/lib/rango";
import { inicioDelDia, inicioDeSemana, inicioDeMes } from "@/lib/zona";
import DictadoVoz from "@/components/DictadoVoz";
import InicioTabs from "@/components/InicioTabs";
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
  const zona = familia.zona_horaria || "America/Bogota";
  const inicioHoy = inicioDelDia(zona);
  const inicios = {
    diaria: inicioHoy.toISOString(),
    semanal: inicioDeSemana(zona).toISOString(),
    mensual: inicioDeMes(zona).toISOString(),
  };
  const [{ data: registros }, { data: respuestasRecientes }, { data: historicoLigero }, { data: rangosHoy }] = await Promise.all([
    supabase
      .from("registros")
      .select("*, miembros_familia(nombre)")
      .eq("hijo_id", hijo.id)
      .is("archivado_en", null)
      .order("hora_inicio", { ascending: false })
      .limit(15),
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
      .limit(15),
    // Solo ids y fechas (sin el valor, que en fotos pesa mucho): sirve para
    // "hace X", el resumen del día y saber qué preguntas periódicas faltan.
    supabase
      .from("respuestas_preguntas")
      .select("pregunta_id, respondido_en")
      .eq("hijo_id", hijo.id)
      .is("archivado_en", null)
      .order("respondido_en", { ascending: false })
      .limit(1500),
    supabase
      .from("respuestas_preguntas")
      .select("pregunta_id, valor, preguntas_dinamicas!inner(tipo_entrada)")
      .eq("hijo_id", hijo.id)
      .eq("preguntas_dinamicas.tipo_entrada", "rango")
      .is("archivado_en", null)
      .gte("respondido_en", inicios.diaria),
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
    // Etapa: lo de "solo embarazo" o "solo después de nacer" se oculta solo
    // cuando el hijo cambia de etapa (al registrar su fecha de nacimiento).
    .filter((p) => !p.etapa || p.etapa === "todas" || p.etapa === (gestacion ? "embarazo" : "bebe"))
    // La nota transcrita de un mensaje de voz la llena la app sola — no se
    // responde a mano. El "Mensaje de voz" (acción rápida) sí se deja.
    .filter((p) => !p.es_sistema || p.tipo_entrada === "audio");
  const preguntasRapidas = todasPreguntas.filter((p) => p.es_accion_rapida);

  // Última vez por pregunta y conteos de hoy (para el resumen y "hace X").
  const ultimas: Record<string, string> = {};
  const conteoHoy: Record<string, number> = {};
  for (const r of (historicoLigero ?? []) as { pregunta_id: string; respondido_en: string }[]) {
    if (!ultimas[r.pregunta_id]) ultimas[r.pregunta_id] = r.respondido_en;
    if (new Date(r.respondido_en).getTime() >= inicioHoy.getTime()) conteoHoy[r.pregunta_id] = (conteoHoy[r.pregunta_id] ?? 0) + 1;
  }
  const minutosHoy: Record<string, number> = {};
  for (const r of (rangosHoy ?? []) as { pregunta_id: string; valor: string }[]) {
    minutosHoy[r.pregunta_id] = (minutosHoy[r.pregunta_id] ?? 0) + (minutosRango(parseRango(r.valor)) ?? 0);
  }
  const resumenHoy = [...todasPreguntas]
    .filter((p) => (conteoHoy[p.id] ?? 0) > 0 && p.tipo_entrada !== "audio" && p.tipo_entrada !== "foto")
    .sort((a, b) => Number(b.es_accion_rapida) - Number(a.es_accion_rapida) || a.orden - b.orden)
    .slice(0, 8)
    .map((p) => {
      const min = minutosHoy[p.id];
      const valor =
        p.tipo_entrada === "rango" && min
          ? min >= 60
            ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`
            : `${min} min`
          : String(conteoHoy[p.id]);
      return { id: p.id, icono: p.icono || (p.es_nota ? "📝" : "•"), texto: p.texto, valor };
    });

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
      texto: resumenRespuesta(r, zona),
      autor: r.miembros_familia?.nombre ?? null,
    })),
  ]
    .sort((a, b) => new Date(b.momento).getTime() - new Date(a.momento).getTime())
    .slice(0, 15);

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-indigo-500 to-violet-500 rounded-2xl p-4 text-white">
        <p className="text-xs opacity-80">
          {hijo.nombre} · {estadoTexto(hijo)}
        </p>
        <p className="text-[11px] mt-2 opacity-80 font-medium">Hoy</p>
        {resumenHoy.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 mt-1">
            {resumenHoy.map((r) => (
              <span key={r.id} className="bg-white/20 rounded-full px-2.5 py-1 text-xs">
                {r.icono} {r.texto} <b>{r.valor}</b>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm mt-1 opacity-90">Todavía no hay registros hoy.</p>
        )}
      </div>

      {isViewer && (
        <p className="text-[11px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950 border border-amber-100 dark:border-amber-900 rounded-xl px-3 py-2">
          Tu cuenta es de solo lectura: puedes ver el resumen y las tendencias, pero no registrar datos.
        </p>
      )}

      {citasProximas.length > 0 && <CitaAlertas citas={citasProximas} />}

      <InicioTabs
        cantidadReciente={actividadReciente.length}
        registrar={
          isViewer ? null : (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Acciones rápidas</p>
                <QuickActions hijoId={hijo.id} preguntasRapidas={preguntasRapidas} ultimas={ultimas} />
                <DictadoVoz hijoId={hijo.id} />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Preguntas</p>
                <RegistroRapido
                  hijoId={hijo.id}
                  // Todas las preguntas activas (también las que son acción rápida), menos el mensaje de voz.
                  preguntas={todasPreguntas.filter((p) => p.tipo_entrada !== "audio")}
                  categorias={categoriasDisponibles}
                  coParent={coParent}
                  ultimas={ultimas}
                  inicios={inicios}
                />
              </div>
            </div>
          )
        }
        reciente={
          <div className="space-y-2">
            {actividadReciente.map((item) => (
              <ActividadRow
                zona={zona}
                key={item.id}
                icono={item.icono}
                texto={item.texto}
                autor={item.autor}
                momento={item.momento}
              />
            ))}
            {actividadReciente.length === 0 && (
              <p className="text-xs text-slate-400">Todavía no hay registros para {hijo.nombre}.</p>
            )}
            <Link
              href="/dashboard/historial"
              className="block text-center text-xs text-indigo-600 dark:text-indigo-400 font-medium pt-2"
            >
              Ver todo el historial →
            </Link>
          </div>
        }
      />
    </div>
  );
}

const iconos: Record<string, string> = { sueno: "😴", alimentacion: "🍼", panal: "🧷", salud: "🌡️", animo: "😢" };

function formatFechaHora(iso: string, zona: string): string {
  const fecha = new Date(iso);
  const clave = fecha.toLocaleDateString("en-CA", { timeZone: zona });
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: zona });
  const ayer = new Date(Date.now() - 86400000).toLocaleDateString("en-CA", { timeZone: zona });
  const hora = fecha.toLocaleTimeString("es-CO", { timeZone: zona, hour: "2-digit", minute: "2-digit" });
  if (clave === hoy) return `Hoy · ${hora}`;
  if (clave === ayer) return `Ayer · ${hora}`;
  const diaMes = fecha.toLocaleDateString("es-CO", { timeZone: zona, day: "numeric", month: "short" });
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
function resumenRespuesta(r: any, zona: string): string {
  const pregunta = r.preguntas_dinamicas;
  const tipo = pregunta?.tipo_entrada;
  if (tipo === "foto") return pregunta?.texto ?? "Foto";
  if (tipo === "audio") return "Mensaje de voz";
  if (tipo === "rango") return `${pregunta?.texto ?? "Registro"}: ${formatearRango(r.valor, zona)}`;
  if (tipo === "cita" && r.valor) {
    try {
      const parsed = JSON.parse(r.valor);
      if (parsed?.fecha) {
        const f = new Date(parsed.fecha);
        const fmt =
          f.toLocaleDateString("es-CO", { timeZone: zona, day: "numeric", month: "short" }) +
          " · " +
          f.toLocaleTimeString("es-CO", { timeZone: zona, hour: "2-digit", minute: "2-digit" });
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
  zona,
  icono,
  texto,
  autor,
  momento,
}: {
  zona: string;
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
          {formatFechaHora(momento, zona)}
          {autor ? ` · ${autor}` : ""}
        </p>
      </div>
    </div>
  );
}