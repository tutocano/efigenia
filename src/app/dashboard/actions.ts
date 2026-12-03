"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireEditorConVista } from "@/lib/familia";
import { CATEGORIA_MENSAJES_VOZ_ID, type TipoRegistro } from "@/lib/supabase/types";
import { claveDia } from "@/lib/zona";
import { GoogleGenAI } from "@google/genai";

const gemini = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

export async function registrarActividad(input: {
  hijoId: string;
  tipo: TipoRegistro;
  detalle: Record<string, unknown>;
  horaInicio?: string;
  horaFin?: string;
}) {
  const { miembro, familia } = await requireEditorConVista();
  const supabase = await createClient();
  const { error } = await supabase.from("registros").insert({
    familia_id: familia.id,
    hijo_id: input.hijoId,
    miembro_id: miembro.id,
    tipo: input.tipo,
    detalle: input.detalle,
    hora_inicio: input.horaInicio ?? new Date().toISOString(),
    hora_fin: input.horaFin ?? null,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard");
}

export async function subirFotoRegistro(formData: FormData): Promise<string> {
  const { familia } = await requireEditorConVista();
  const supabase = await createClient();

  const archivo = formData.get("file");
  if (!(archivo instanceof File)) {
    throw new Error("No se recibió ninguna imagen.");
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(archivo.type)) {
    throw new Error("Formato de imagen no permitido.");
  }
  if (archivo.size > 5 * 1024 * 1024) {
    throw new Error("La imagen supera el máximo de 5 MB.");
  }

  const nombre = `${familia.id}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("fotos-registros").upload(nombre, archivo, {
    contentType: archivo.type,
    upsert: false,
  });
  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from("fotos-registros").getPublicUrl(nombre);
  return data.publicUrl;
}

// Sube el adjunto de "ya la hice" en una cita: foto (imagen ya comprimida en
// el navegador) o documento (por ejemplo un PDF con el resultado). Va a un
// bucket separado de las fotos de registros porque acepta más formatos.
// Nota: en producción, Next.js oculta (redacta) el mensaje de cualquier
// error que se "lance" (throw) dentro de una Server Action, y lo reemplaza
// por uno genérico — por seguridad, para no filtrar detalles internos del
// servidor. Por eso estas acciones NO lanzan errores esperables (como "esa
// contraseña es muy corta" o "solo mamá/papá pueden hacer esto"); en vez de
// eso los devuelven como un dato normal ({ error: "..." }), que si viaja
// completo hasta la pantalla de quien usa la app.
export async function subirAdjuntoCita(formData: FormData): Promise<{ url?: string; error?: string }> {
  try {
    const { familia } = await requireEditorConVista();
    const supabase = await createClient();

    const archivo = formData.get("file");
    if (!(archivo instanceof File)) {
      return { error: "No se recibió ningún archivo." };
    }
    const tiposPermitidos = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!tiposPermitidos.includes(archivo.type)) {
      return { error: "Formato no permitido. Usa una foto (jpg, png, webp) o un PDF." };
    }
    if (archivo.size > 10 * 1024 * 1024) {
      return { error: "El archivo supera el máximo de 10 MB." };
    }

    const extension = archivo.type === "application/pdf" ? "pdf" : "jpg";
    const nombre = `${familia.id}/${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage.from("adjuntos-citas").upload(nombre, archivo, {
      contentType: archivo.type,
      upsert: false,
    });
    if (error) return { error: error.message };

    const { data } = supabase.storage.from("adjuntos-citas").getPublicUrl(nombre);
    return { url: data.publicUrl };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo subir el archivo." };
  }
}

export async function eliminarRegistro(id: string) {
  const { familia } = await requireEditorConVista();
  const supabase = await createClient();
  const { error } = await supabase.from("registros").delete().eq("id", id).eq("familia_id", familia.id);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/historial");
  revalidatePath("/dashboard/semana");
}

// Corrige una respuesta ya guardada: el valor (por ejemplo cambiar "No" por
// "Sí" si te equivocaste) y/o la fecha/hora en la que en realidad pasó —
// útil cuando se te olvidó registrar algo el mismo día y lo haces después.
// No aplica a preguntas tipo "foto" ni "cita" (esas tienen su propio flujo).
export async function actualizarRespuestaPregunta(
  id: string,
  valor: string,
  respondidoEn: string
): Promise<{ error?: string }> {
  try {
    const { familia } = await requireEditorConVista();
    const supabase = await createClient();
    const { error } = await supabase
      .from("respuestas_preguntas")
      .update({ valor, respondido_en: respondidoEn })
      .eq("id", id)
      .eq("familia_id", familia.id);
    if (error) return { error: error.message };
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/historial");
    revalidatePath("/dashboard/padres");
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo guardar. Intenta de nuevo." };
  }
}

export async function eliminarRespuestaPregunta(id: string) {
  const { familia } = await requireEditorConVista();
  const supabase = await createClient();
  const { error } = await supabase.from("respuestas_preguntas").delete().eq("id", id).eq("familia_id", familia.id);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/historial");
  revalidatePath("/dashboard/padres");
}

// ------------------------------------------------------------------
// ARCHIVAR: alternativa segura y reversible a "Eliminar". Un registro o
// respuesta archivada desaparece de Inicio/Semana/alertas pero sigue
// disponible en Historial → Ver archivo. No mueve el dato de tabla, solo
// le pone (o le quita) una fecha en `archivado_en`.
// ------------------------------------------------------------------
type ItemArchivable = { kind: "registro" | "respuesta"; id: string };

function revalidarVistasDeHistorial() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/historial");
  revalidatePath("/dashboard/semana");
  revalidatePath("/dashboard/padres");
}

export async function archivarRegistro(id: string, archivar: boolean): Promise<{ error?: string }> {
  try {
    const { familia } = await requireEditorConVista();
    const supabase = await createClient();
    const { error } = await supabase
      .from("registros")
      .update({ archivado_en: archivar ? new Date().toISOString() : null })
      .eq("id", id)
      .eq("familia_id", familia.id);
    if (error) return { error: error.message };
    revalidarVistasDeHistorial();
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo actualizar. Intenta de nuevo." };
  }
}

export async function archivarRespuestaPregunta(id: string, archivar: boolean): Promise<{ error?: string }> {
  try {
    const { familia } = await requireEditorConVista();
    const supabase = await createClient();
    const { error } = await supabase
      .from("respuestas_preguntas")
      .update({ archivado_en: archivar ? new Date().toISOString() : null })
      .eq("id", id)
      .eq("familia_id", familia.id);
    if (error) return { error: error.message };
    revalidarVistasDeHistorial();
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo actualizar. Intenta de nuevo." };
  }
}

// Versión en lote de lo anterior, para el modo "Elegir varios" del
// Historial — un solo viaje al servidor para todos los elementos marcados,
// separando por tipo (registro vs. respuesta) ya que son tablas distintas.
export async function archivarEnLote(items: ItemArchivable[], archivar: boolean): Promise<{ error?: string }> {
  try {
    const { familia } = await requireEditorConVista();
    const supabase = await createClient();
    const idsRegistros = items.filter((i) => i.kind === "registro").map((i) => i.id);
    const idsRespuestas = items.filter((i) => i.kind === "respuesta").map((i) => i.id);
    const valor = archivar ? new Date().toISOString() : null;

    if (idsRegistros.length > 0) {
      const { error } = await supabase
        .from("registros")
        .update({ archivado_en: valor })
        .in("id", idsRegistros)
        .eq("familia_id", familia.id);
      if (error) return { error: error.message };
    }
    if (idsRespuestas.length > 0) {
      const { error } = await supabase
        .from("respuestas_preguntas")
        .update({ archivado_en: valor })
        .in("id", idsRespuestas)
        .eq("familia_id", familia.id);
      if (error) return { error: error.message };
    }
    revalidarVistasDeHistorial();
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo actualizar. Intenta de nuevo." };
  }
}

// Eliminar en lote — a diferencia de archivar, esto SÍ es permanente. Se
// usa desde el mismo modo "Elegir varios", con confirmación fuerte del
// lado del cliente antes de llamar esta acción.
export async function eliminarEnLote(items: ItemArchivable[]): Promise<{ error?: string }> {
  try {
    const { familia } = await requireEditorConVista();
    const supabase = await createClient();
    const idsRegistros = items.filter((i) => i.kind === "registro").map((i) => i.id);
    const idsRespuestas = items.filter((i) => i.kind === "respuesta").map((i) => i.id);

    if (idsRegistros.length > 0) {
      const { error } = await supabase.from("registros").delete().in("id", idsRegistros).eq("familia_id", familia.id);
      if (error) return { error: error.message };
    }
    if (idsRespuestas.length > 0) {
      const { error } = await supabase
        .from("respuestas_preguntas")
        .delete()
        .in("id", idsRespuestas)
        .eq("familia_id", familia.id);
      if (error) return { error: error.message };
    }
    revalidarVistasDeHistorial();
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo eliminar. Intenta de nuevo." };
  }
}

// Marca una cita como "ya la hice": comentario y/o adjunto (foto o
// documento) opcionales. Es un estado compartido — una vez marcada, deja de
// avisar tanto a quien la creó como a la persona con quien se compartió.
export async function marcarCitaHecha(
  respuestaId: string,
  comentario: string,
  archivoUrl: string
): Promise<{ error?: string }> {
  try {
    const { miembro, familia } = await requireEditorConVista();
    const supabase = await createClient();
    const { error } = await supabase.from("citas_seguimiento").insert({
      respuesta_id: respuestaId,
      familia_id: familia.id,
      miembro_id: miembro.id,
      comentario: comentario.trim() || null,
      archivo_url: archivoUrl || null,
    });
    if (error) return { error: error.message };
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/historial");
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo guardar. Intenta de nuevo." };
  }
}

export async function guardarRespuestasGuiadas(
  hijoId: string | null,
  respuestas: { preguntaId: string; valor: string; respondidoEn?: string }[]
): Promise<{ error?: string; ids?: string[] }> {
  try {
    const { miembro, familia } = await requireEditorConVista();
    const supabase = await createClient();

    // Si alguna de las respuestas es de tipo "cita", solo mamá o papá pueden
    // crearla — se valida aquí en el servidor (además de ocultarse en la
    // interfaz para otros roles).
    const idsConValor = respuestas.filter((r) => r.valor !== "" && r.valor !== undefined).map((r) => r.preguntaId);
    if (idsConValor.length > 0) {
      const { data: infoPreguntas } = await supabase
        .from("preguntas_dinamicas")
        .select("id, tipo_entrada")
        .in("id", idsConValor);
      const hayCita = (infoPreguntas ?? []).some((p: any) => p.tipo_entrada === "cita");
      const esRolPadre = miembro.rol === "padre_madre_1" || miembro.rol === "padre_madre_2";
      if (hayCita && !esRolPadre) {
        return { error: "Solo mamá o papá pueden registrar una cita." };
      }
    }

    const rows = respuestas
      .filter((r) => r.valor !== "" && r.valor !== undefined)
      .map((r) => ({
        pregunta_id: r.preguntaId,
        familia_id: familia.id,
        hijo_id: hijoId,
        miembro_id: miembro.id,
        valor: r.valor,
        respondido_en: r.respondidoEn || new Date().toISOString(),
      }));
    if (rows.length === 0) return {};
    const { data: insertadas, error } = await supabase.from("respuestas_preguntas").insert(rows).select("id");
    if (error) return { error: error.message };
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/padres");
    return { ids: (insertadas ?? []).map((r: { id: string }) => r.id) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo guardar. Intenta de nuevo." };
  }
}

// Graba un mensaje de voz como acción rápida: sube el audio, y en el mismo
// paso le pide a Gemini que lo transcriba y elija la categoría más
// relevante. Se guardan DOS respuestas independientes (para poder
// archivar el audio crudo más adelante sin perder la nota ya clasificada):
//   1. El audio -> siempre en la pregunta "Mensaje de voz" (categoría fija
//      "Mensajes de voz").
//   2. La transcripción -> en la pregunta "Nota (transcrita
//      automáticamente)", con su categoría propia (la que detectó la IA,
//      o "Mensajes de voz" si no se pudo clasificar o transcribir).
export async function subirYProcesarMensajeVoz(
  formData: FormData,
  hijoId: string | null
): Promise<{ error?: string; categoriaNombre?: string }> {
  try {
    const { miembro, familia } = await requireEditorConVista();
    const supabase = await createClient();

    const archivo = formData.get("file");
    if (!(archivo instanceof File)) {
      return { error: "No se recibió ningún audio." };
    }
    if (archivo.size > 8 * 1024 * 1024) {
      return { error: "El mensaje de voz es muy largo (máximo ~8 MB)." };
    }

    const [{ data: preguntaAudio }, { data: preguntaNota }, { data: categorias }] = await Promise.all([
      supabase
        .from("preguntas_dinamicas")
        .select("id")
        .eq("familia_id", familia.id)
        .eq("tipo_entrada", "audio")
        .eq("es_sistema", true)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("preguntas_dinamicas")
        .select("id")
        .eq("familia_id", familia.id)
        .eq("tipo_entrada", "texto")
        .eq("es_sistema", true)
        .limit(1)
        .maybeSingle(),
      supabase.from("categorias_pregunta").select("id, nombre"),
    ]);

    if (!preguntaAudio || !preguntaNota) {
      return { error: "Esta familia todavía no tiene configurado el mensaje de voz. Contacta al Superadmin." };
    }

    const extension = archivo.type === "audio/mp4" ? "m4a" : "webm";
    const nombreArchivo = `${familia.id}/${crypto.randomUUID()}.${extension}`;
    const bytes = new Uint8Array(await archivo.arrayBuffer());
    const { error: subidaError } = await supabase.storage.from("mensajes-voz").upload(nombreArchivo, bytes, {
      contentType: archivo.type || "audio/webm",
      upsert: false,
    });
    if (subidaError) return { error: subidaError.message };

    const { data: urlData } = supabase.storage.from("mensajes-voz").getPublicUrl(nombreArchivo);

    const { error: errorAudio } = await supabase.from("respuestas_preguntas").insert({
      pregunta_id: preguntaAudio.id,
      familia_id: familia.id,
      hijo_id: hijoId,
      miembro_id: miembro.id,
      valor: urlData.publicUrl,
    });
    if (errorAudio) return { error: errorAudio.message };

    // Transcripción + clasificación con IA — si falla o no está configurada,
    // el audio ya quedó guardado; la nota simplemente cae en "Mensajes de voz".
    const listaCategorias = (categorias ?? []) as { id: string; nombre: string }[];
    let transcripcion = "(transcripción no disponible)";
    let categoriaId: string = CATEGORIA_MENSAJES_VOZ_ID;
    let categoriaNombre = "Mensajes de voz";

    if (gemini) {
      try {
        const base64Audio = Buffer.from(bytes).toString("base64");
        const nombresCategorias = listaCategorias.map((c) => c.nombre).join(", ");
        const resultado = await gemini.models.generateContent({
          model: "gemini-3.6-flash",
          contents: [
            {
              role: "user",
              parts: [
                { inlineData: { mimeType: archivo.type || "audio/webm", data: base64Audio } },
                {
                  text:
                    "Transcribe este mensaje de voz en español, tal como se dice, sin agregar ni resumir nada. " +
                    `Luego, de esta lista de categorías: ${nombresCategorias}, elige la que mejor describe el ` +
                    "tema del mensaje. Si ninguna aplica con claridad, usa \"Mensajes de voz\". Responde ÚNICAMENTE " +
                    'con un JSON válido, sin bloques de código ni texto adicional, con este formato exacto: ' +
                    '{"transcripcion": "...", "categoria": "..."}',
                },
              ],
            },
          ],
        });
        const texto = (resultado.text ?? "").trim();
        const limpio = texto.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
        const parsed = JSON.parse(limpio);
        if (parsed?.transcripcion) transcripcion = String(parsed.transcripcion);
        const nombreDetectado = String(parsed?.categoria ?? "").trim().toLowerCase();
        const encontrada = listaCategorias.find((c) => c.nombre.trim().toLowerCase() === nombreDetectado);
        if (encontrada) {
          categoriaId = encontrada.id;
          categoriaNombre = encontrada.nombre;
        }
      } catch (e) {
        console.error("No se pudo transcribir/clasificar el mensaje de voz:", e);
      }
    }

    const { error: errorNota } = await supabase.from("respuestas_preguntas").insert({
      pregunta_id: preguntaNota.id,
      familia_id: familia.id,
      hijo_id: hijoId,
      miembro_id: miembro.id,
      valor: transcripcion,
      categoria_id: categoriaId,
    });
    if (errorNota) return { error: errorNota.message };

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/historial");
    return { categoriaNombre };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo guardar el mensaje de voz." };
  }
}

export async function guardarBienestar(input: {
  horasSueno?: number;
  estadoAnimo?: string;
  comioBien?: boolean;
  tomoAguaSuficiente?: boolean;
  notaRapida?: string;
}) {
  const { miembro, familia } = await requireEditorConVista();
  const supabase = await createClient();
  const hoy = claveDia(new Date(), familia.zona_horaria || "America/Bogota");
  const { error } = await supabase.from("bienestar_padres").upsert(
    {
      familia_id: familia.id,
      miembro_id: miembro.id,
      fecha: hoy,
      horas_sueno: input.horasSueno ?? null,
      estado_animo: input.estadoAnimo ?? null,
      comio_bien: input.comioBien ?? null,
      tomo_agua_suficiente: input.tomoAguaSuficiente ?? null,
      nota_rapida: input.notaRapida ?? null,
    },
    { onConflict: "miembro_id,fecha" }
  );
  if (error) throw new Error(error.message);
    revalidatePath("/dashboard/padres");
}

export async function enviarMensajeChat(hijoId: string | null, contenido: string): Promise<string> {
  const { miembro, familia } = await requireEditorConVista();
  const supabase = await createClient();

  await supabase.from("mensajes_chat_ia").insert({
    familia_id: familia.id,
    hijo_id: hijoId,
    autor: "padre",
    miembro_id: miembro.id,
    contenido,
  });

  const respuesta = await generarRespuestaIA(contenido);

  await supabase.from("mensajes_chat_ia").insert({
    familia_id: familia.id,
    hijo_id: hijoId,
    autor: "ia",
    contenido: respuesta,
  });

  revalidatePath("/dashboard/chat");
  return respuesta;
}

// Borra todo el historial del Chat IA para el hijo actual (o el chat "sin
// hijo seleccionado" si hijoId es null). Solo usuarios con permiso editor.
export async function vaciarChatIA(hijoId: string | null) {
  const { familia } = await requireEditorConVista();
  const supabase = await createClient();
  let query = supabase.from("mensajes_chat_ia").delete().eq("familia_id", familia.id);
  query = hijoId ? query.eq("hijo_id", hijoId) : query.is("hijo_id", null);
  const { error } = await query;
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/chat");
}

async function generarRespuestaIA(texto: string): Promise<string> {
  const respaldo = generarRespuestaRespaldo(texto);

  if (gemini) {
    try {
      const resultado = await gemini.models.generateContent({
        model: "gemini-3.6-flash",
        contents: [
          {
            role: "user",
            parts: [
              {
                text:
                  "Eres el asistente de Efigenia, una app familiar de seguimiento de embarazo y del bebé. " +
                  "Ya existe esta respuesta base preparada de antemano para este tipo de consulta:\n\"" +
                  respaldo +
                  "\"\n\n" +
                  "Complementa esa respuesta base con información adicional útil — no la repitas literalmente, agrega valor. " +
                  "Responde en español, de forma breve, cálida y práctica (máximo 4-5 líneas). " +
                  "Nunca des diagnósticos ni indiques dosis de medicamentos.\n\n" +
                  "Mensaje de la familia: " + texto,
              },
            ],
          },
        ],
      });
      const textoIA = resultado.text?.trim();
      if (textoIA) return respaldo + "\n\nUn poco más (IA): " + textoIA;
    } catch (error) {
      console.error("Gemini no respondió, usando respaldo:", error);
      return respaldo + "\n\n⚠️ No pude conectarme con la IA en este momento, así que te dejo la orientación general de arriba.";
    }
  }
  return respaldo;
}

function generarRespuestaRespaldo(texto: string): string {
  const t = texto.toLowerCase();
  const disclaimer = " Recuerda que esto no reemplaza una consulta con el pediatra.";
  if (t.includes("cólico") || t.includes("colico")) {
    return (
      "Los cólicos suelen mejorar con masajes circulares en la barriga, la postura boca abajo sobre el antebrazo y pausas para eructar durante la toma. Si el llanto se vuelve inconsolable o hay fiebre, contacta al pediatra." +
      disclaimer
    );
  }
  if (t.includes("sueño") || t.includes("dormir") || t.includes("duerme")) {
    return (
      "A esta edad es normal que el sueño aún sea irregular. Una rutina corta antes de la siesta (luz baja, sonido blanco) puede ayudar a que se calme más rápido." +
      disclaimer
    );
  }
  if (t.includes("fiebre")) {
    return (
      "Si la temperatura supera 38°C en un bebé menor de 3 meses, se recomienda contactar al pediatra de inmediato, no solo observar en casa." +
      disclaimer
    );
  }
  return (
    "Gracias por contarme. Con lo que sé de las últimas horas no veo señales de alarma, pero cuéntame más detalles si quieres que profundice." +
    disclaimer
  );
}

// Marca/desmarca una pregunta como favorita (⭐ en el registro rápido).
// Es de toda la familia: cualquiera con permiso de editar puede hacerlo.
export async function alternarFavorita(preguntaId: string, favorita: boolean): Promise<{ error?: string }> {
  try {
    const { familia } = await requireEditorConVista();
    const supabase = await createClient();
    const { error } = await supabase
      .from("preguntas_dinamicas")
      .update({ favorita })
      .eq("id", preguntaId)
      .eq("familia_id", familia.id);
    if (error) return { error: error.message };
    revalidatePath("/dashboard");
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo actualizar." };
  }
}


// Deshacer: borra las respuestas recién guardadas (aviso "Deshacer" de unos segundos).
export async function deshacerRespuestas(ids: string[]): Promise<{ error?: string }> {
  try {
    const { familia } = await requireEditorConVista();
    const supabase = await createClient();
    const { error } = await supabase
      .from("respuestas_preguntas")
      .delete()
      .in("id", ids)
      .eq("familia_id", familia.id);
    if (error) return { error: error.message };
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/historial");
    revalidatePath("/dashboard/padres");
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo deshacer." };
  }
}

// Corrige solo la hora de un registro o respuesta ya guardado (un toque en
// la hora, en Historial), sin tocar su contenido.
export async function actualizarMomento(
  tipo: "registro" | "respuesta",
  id: string,
  iso: string
): Promise<{ error?: string }> {
  try {
    if (Number.isNaN(new Date(iso).getTime())) return { error: "Fecha inválida." };
    const { familia } = await requireEditorConVista();
    const supabase = await createClient();
    const q =
      tipo === "registro"
        ? supabase.from("registros").update({ hora_inicio: iso }).eq("id", id).eq("familia_id", familia.id)
        : supabase.from("respuestas_preguntas").update({ respondido_en: iso }).eq("id", id).eq("familia_id", familia.id);
    const { error } = await q;
    if (error) return { error: error.message };
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/historial");
    revalidatePath("/dashboard/semana");
    revalidatePath("/dashboard/padres");
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo cambiar la hora." };
  }
}

// ----------------------------------------------------------------------
// DICTADO POR VOZ: la persona dice una frase ("comió 90 ml a las 3 y cambié
// pañal sucio") y la IA la convierte en propuestas de registro. NADA se
// guarda hasta que la persona confirme en pantalla.
// ----------------------------------------------------------------------
export interface PropuestaDictado {
  preguntaId: string;
  pregunta: string;
  icono: string | null;
  valor: string;
  valorTexto: string;
  respondidoEn?: string;
}

export async function interpretarDictado(
  formData: FormData
): Promise<{ error?: string; transcripcion?: string; propuestas?: PropuestaDictado[] }> {
  try {
    const { familia } = await requireEditorConVista();
    const supabase = await createClient();
    if (!gemini) return { error: "El dictado necesita la IA (GEMINI_API_KEY) y no está configurada." };

    const archivo = formData.get("file");
    if (!(archivo instanceof File)) return { error: "No se recibió ningún audio." };
    if (archivo.size > 8 * 1024 * 1024) return { error: "El audio es muy largo (máximo ~8 MB)." };

    const { data: preguntas } = await supabase
      .from("preguntas_dinamicas")
      .select("id, texto, tipo_entrada, opciones, icono")
      .eq("familia_id", familia.id)
      .eq("activa", true)
      .eq("es_sistema", false)
      .not("tipo_entrada", "in", "(foto,cita,audio)");
    const lista = (preguntas ?? []) as {
      id: string;
      texto: string;
      tipo_entrada: string;
      opciones: string[] | null;
      icono: string | null;
    }[];
    if (lista.length === 0) return { error: "No hay preguntas activas para llenar." };

    const zona = familia.zona_horaria || "America/Bogota";
    const ahoraLocal = new Date().toLocaleString("es-CO", { timeZone: zona, dateStyle: "full", timeStyle: "short" });
    const catalogo = lista
      .map(
        (p) =>
          `- id=${p.id} | "${p.texto}" | tipo=${p.tipo_entrada}` +
          (p.opciones?.length ? ` | opciones=${JSON.stringify(p.opciones)}` : "")
      )
      .join("\n");

    const base64Audio = Buffer.from(await archivo.arrayBuffer()).toString("base64");
    const resultado = await gemini.models.generateContent({
      model: "gemini-3.6-flash",
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: archivo.type || "audio/webm", data: base64Audio } },
            {
              text:
                "Escucha este audio en español de un padre o madre que dicta lo que pasó con su bebé o con ellos. " +
                "Conviértelo en registros usando SOLO estas preguntas:\n" +
                catalogo +
                `\n\nAhora es: ${ahoraLocal} (zona ${zona}), ISO UTC ${new Date().toISOString()}. ` +
                "Reglas: toggle → valor \"true\" o \"false\"; seleccion_unica → una de las opciones EXACTAS; " +
                "seleccion_multiple → arreglo JSON de opciones exactas, como texto; numero → solo el número; " +
                "texto → texto breve; escala_1_5 → 1 a 5; rango → incluye \"inicio\" y, si se dijo, \"fin\" (ISO UTC). " +
                "Si se menciona una hora o un momento (\"a las 3\", \"hace una hora\", \"anoche\"), calcula \"cuando\" " +
                "como ISO UTC; si no, déjalo null. No inventes datos que no se dijeron. " +
                "Responde ÚNICAMENTE con JSON válido, sin bloques de código: " +
                '{"transcripcion":"...","registros":[{"pregunta_id":"...","valor":"...","cuando":null,"inicio":null,"fin":null}]}',
            },
          ],
        },
      ],
    });
    const limpio = (resultado.text ?? "").trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    const parsed = JSON.parse(limpio);
    const porId = new Map(lista.map((p) => [p.id, p]));
    const valida = (v: unknown) => (typeof v === "string" && !Number.isNaN(new Date(v).getTime()) ? v : undefined);
    const propuestas: PropuestaDictado[] = [];

    for (const item of Array.isArray(parsed?.registros) ? parsed.registros : []) {
      const p = porId.get(String(item?.pregunta_id));
      if (!p) continue;
      let valor = "";
      let valorTexto = "";
      const crudo = item?.valor == null ? "" : String(item.valor).trim();
      const igualOpcion = (o: string) => o.toLowerCase().replace(/\s+/g, "") === crudo.toLowerCase().replace(/\s+/g, "");

      if (p.tipo_entrada === "toggle") {
        valor = /^(true|s[ií]|1)$/i.test(crudo) ? "true" : /^(false|no|0)$/i.test(crudo) ? "false" : "";
        valorTexto = valor === "true" ? "Sí" : "No";
      } else if (p.tipo_entrada === "seleccion_unica") {
        const op = (p.opciones ?? []).find(igualOpcion);
        if (op) valor = valorTexto = op;
      } else if (p.tipo_entrada === "seleccion_multiple") {
        let arr: unknown[] = [];
        try {
          arr = JSON.parse(crudo);
        } catch {
          arr = crudo.split(",").map((x) => x.trim());
        }
        const validas = (Array.isArray(arr) ? arr : [])
          .map((x) => (p.opciones ?? []).find((o) => o.toLowerCase() === String(x).toLowerCase()))
          .filter((x): x is string => !!x);
        if (validas.length) {
          valor = JSON.stringify(validas);
          valorTexto = validas.join(", ");
        }
      } else if (p.tipo_entrada === "numero" || p.tipo_entrada === "timer") {
        const n = crudo.replace(",", ".").match(/-?\d+(\.\d+)?/);
        if (n) valor = valorTexto = n[0];
      } else if (p.tipo_entrada === "escala_1_5") {
        const n = Number(crudo);
        if (n >= 1 && n <= 5) valor = valorTexto = String(Math.round(n));
      } else if (p.tipo_entrada === "rango") {
        const inicio = valida(item?.inicio) ?? valida(item?.cuando);
        if (inicio) {
          const fin = valida(item?.fin) ?? null;
          valor = JSON.stringify({ inicio, fin });
          const h = (iso: string) => new Date(iso).toLocaleTimeString("es-CO", { timeZone: zona, hour: "2-digit", minute: "2-digit" });
          valorTexto = fin ? `${h(inicio)} → ${h(fin)}` : `${h(inicio)} → en curso`;
        }
      } else if (crudo) {
        valor = valorTexto = crudo;
      }
      if (!valor) continue;
      propuestas.push({
        preguntaId: p.id,
        pregunta: p.texto,
        icono: p.icono,
        valor,
        valorTexto,
        respondidoEn: p.tipo_entrada === "rango" ? undefined : valida(item?.cuando),
      });
    }

    if (propuestas.length === 0) {
      return {
        error: "No pude convertir eso en registros. Intenta de nuevo, por ejemplo: \"comió biberón a las 3 y pañal sucio\".",
        transcripcion: String(parsed?.transcripcion ?? ""),
      };
    }
    return { transcripcion: String(parsed?.transcripcion ?? ""), propuestas };
  } catch (e) {
    console.error("Dictado:", e);
    return { error: "No se pudo interpretar el audio. Intenta de nuevo." };
  }
}
