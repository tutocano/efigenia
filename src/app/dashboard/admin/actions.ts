"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOwner, requireEditor, requireAdminDePreguntas } from "@/lib/familia";
import { zonaValida } from "@/lib/zona";
import type { RolFamiliar } from "@/lib/supabase/types";

// ------------------------------------------------------------------
// CONFIGURACIÓN GLOBAL (solo el owner) — tabla llave/valor genérica para
// parámetros que se puedan cambiar sin tocar código (hoy solo el link del
// video tutorial). No hay política RLS de "update"/"insert" en
// configuracion_app a propósito, así que esto pasa por el cliente admin
// (service_role); el requireOwner() de arriba es lo que realmente protege
// esta acción.
// ------------------------------------------------------------------
async function guardarConfigValor(clave: string, valor: string) {
  await requireOwner();
  const admin = createAdminClient();
  const { error } = await admin
    .from("configuracion_app")
    .upsert({ clave, valor: valor.trim() || null, actualizado_en: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export async function actualizarVideoTutorial(url: string) {
  await guardarConfigValor("video_tutorial_url", url);
  revalidatePath("/dashboard/ayuda");
  revalidatePath("/login");
}

// ------------------------------------------------------------------
// FAMILIA (Superadmin, mamá/papá, o el owner)
// ------------------------------------------------------------------
export async function actualizarNombreFamilia(nombre: string) {
  const { familia } = await requireAdminDePreguntas();
  const supabase = await createClient();
  const { error } = await supabase.from("familias").update({ nombre }).eq("id", familia.id);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/admin");
}

// Zona horaria de la familia: define cómo se muestran y se escriben TODAS las
// fechas y horas de la app. Cualquier miembro con permiso de editar puede
// cambiarla (por ejemplo al viajar).
export async function actualizarZonaHoraria(zona: string): Promise<{ error?: string }> {
  try {
    if (!zonaValida(zona)) return { error: "Zona horaria no válida." };
    const { familia } = await requireEditor();
    const supabase = await createClient();
    const { error } = await supabase.from("familias").update({ zona_horaria: zona }).eq("id", familia.id);
    if (error) return { error: error.message };
    revalidatePath("/dashboard", "layout");
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo cambiar la zona horaria." };
  }
}

// ------------------------------------------------------------------
// MIEMBROS Y ACCESOS (solo el owner: así nadie más puede modificar
// la lista de cuentas de la familia)
// ------------------------------------------------------------------
// Mensaje amigable en vez del error técnico de Postgres si ya existe un
// Padre/Madre 1 o Padre/Madre 2 en la familia (regla de "un solo papá y una
// sola mamá", reforzada también con un índice único en la base de datos).
async function verificarRolPadreMadreDisponible(rol: RolFamiliar, familiaId: string, excluirMiembroId?: string) {
  if (rol !== "padre_madre_1" && rol !== "padre_madre_2") return;
  const supabase = await createClient();
  let query = supabase.from("miembros_familia").select("id").eq("familia_id", familiaId).eq("rol", rol);
  if (excluirMiembroId) query = query.neq("id", excluirMiembroId);
  const { data } = await query;
  if (data && data.length > 0) {
    const label = rol === "padre_madre_1" ? "Padre/Madre 1" : "Padre/Madre 2";
    throw new Error(`Ya hay alguien con rol "${label}" en esta familia — solo puede haber uno.`);
  }
}

export async function crearMiembro(input: {
  nombre: string;
  email: string;
  password: string;
  rol: RolFamiliar;
}) {
  const { familia } = await requireOwner();

  if (input.password.length < 6) {
    throw new Error("La contraseña debe tener al menos 6 caracteres.");
  }
  await verificarRolPadreMadreDisponible(input.rol, familia.id);

  const admin = createAdminClient();
  const { data: nuevoUsuario, error: createError } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
  });
  if (createError || !nuevoUsuario.user) {
    throw new Error(createError?.message ?? "No se pudo crear la cuenta.");
  }

  const supabase = await createClient();
  const { error } = await supabase.from("miembros_familia").insert({
    familia_id: familia.id,
    user_id: nuevoUsuario.user.id,
    nombre: input.nombre,
    email: input.email,
    rol: input.rol,
    debe_cambiar_password: true,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/admin/miembros");
}

export async function actualizarMiembro(
  id: string,
  input: { nombre: string; rol: RolFamiliar; nuevaPassword?: string }
) {
  const { familia } = await requireOwner();
  const supabase = await createClient();

  const { data: miembro } = await supabase
    .from("miembros_familia")
    .select("user_id")
    .eq("id", id)
    .eq("familia_id", familia.id)
    .single();

  await verificarRolPadreMadreDisponible(input.rol, familia.id, id);

  if (input.nuevaPassword) {
    if (input.nuevaPassword.length < 6) {
      throw new Error("La contraseña debe tener al menos 6 caracteres.");
    }
    if (miembro?.user_id) {
      const admin = createAdminClient();
      const { error } = await admin.auth.admin.updateUserById(miembro.user_id, {
        password: input.nuevaPassword,
      });
      if (error) throw new Error(error.message);
    }
  }

  const { error } = await supabase
    .from("miembros_familia")
    .update({
      nombre: input.nombre,
      rol: input.rol,
      ...(input.nuevaPassword ? { debe_cambiar_password: true } : {}),
    })
    .eq("id", id)
    .eq("familia_id", familia.id);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/admin/miembros");
}

export async function eliminarMiembro(id: string) {
  const { familia, userId } = await requireOwner();
  const supabase = await createClient();

  const { data: miembro } = await supabase
    .from("miembros_familia")
    .select("user_id")
    .eq("id", id)
    .eq("familia_id", familia.id)
    .single();

  if (miembro?.user_id === userId) {
    throw new Error("No puedes eliminar tu propia cuenta de owner.");
  }

  const { error } = await supabase.from("miembros_familia").delete().eq("id", id).eq("familia_id", familia.id);
  if (error) throw new Error(error.message);

  if (miembro?.user_id) {
    const admin = createAdminClient();
    await admin.auth.admin.deleteUser(miembro.user_id).catch(() => {});
  }

  revalidatePath("/dashboard/admin/miembros");
}

// ------------------------------------------------------------------
// HIJOS (cualquier miembro con permiso "editor")
// ------------------------------------------------------------------
export async function crearHijo(input: {
  nombre: string;
  fechaInicioSeguimiento: string;
  fechaProbableParto?: string;
  fechaNacimiento?: string;
  sexo: string;
}) {
  const { familia } = await requireEditor();
  const supabase = await createClient();
  const { error } = await supabase.from("hijos").insert({
    familia_id: familia.id,
    nombre: input.nombre,
    fecha_inicio_seguimiento: input.fechaInicioSeguimiento,
    fecha_probable_parto: input.fechaProbableParto || null,
    fecha_nacimiento: input.fechaNacimiento || null,
    sexo: input.sexo,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/admin/hijos");
  revalidatePath("/dashboard");
}

export async function actualizarHijo(
  id: string,
  input: {
    nombre: string;
    fechaInicioSeguimiento: string;
    fechaProbableParto?: string;
    fechaNacimiento?: string;
    sexo: string;
  }
) {
  const { familia } = await requireEditor();
  const supabase = await createClient();
  const { error } = await supabase
    .from("hijos")
    .update({
      nombre: input.nombre,
      fecha_inicio_seguimiento: input.fechaInicioSeguimiento,
      fecha_probable_parto: input.fechaProbableParto || null,
      fecha_nacimiento: input.fechaNacimiento || null,
      sexo: input.sexo,
    })
    .eq("id", id)
    .eq("familia_id", familia.id);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/admin/hijos");
  revalidatePath("/dashboard");
}

export async function eliminarHijo(id: string) {
  const { familia } = await requireEditor();
  const supabase = await createClient();
  const { error } = await supabase.from("hijos").delete().eq("id", id).eq("familia_id", familia.id);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/admin/hijos");
  revalidatePath("/dashboard");
}

// ------------------------------------------------------------------
// PREGUNTAS DINÁMICAS (solo el owner de la familia o alguien con rol
// "superadmin" — así el resto de editores no puede tocar el cuestionario)
// ------------------------------------------------------------------
export async function crearPregunta(input: {
  texto: string;
  categoriaId: string;
  soloPadres?: boolean;
  tipoEntrada: string;
  opciones: string[];
  obligatoria: boolean;
  orden: number;
  icono?: string;
  esAccionRapida?: boolean;
  esNota?: boolean;
  favorita?: boolean;
  frecuencia?: string;
  etapa?: string;
}) {
  const { familia } = await requireAdminDePreguntas();
  const supabase = await createClient();
  const esAccionRapida =
    !!input.esAccionRapida &&
    (input.tipoEntrada !== "cita" && input.tipoEntrada !== "audio");
  const { error } = await supabase.from("preguntas_dinamicas").insert({
    familia_id: familia.id,
    texto: input.texto,
    categoria_id: input.categoriaId,
    solo_padres: !!input.soloPadres,
    tipo_entrada: input.tipoEntrada,
    opciones: input.opciones.length ? input.opciones : null,
    obligatoria: input.obligatoria,
    orden: input.orden,
    icono: input.icono?.trim() || null,
    es_accion_rapida: esAccionRapida,
    es_nota: !!input.esNota,
    favorita: !!input.favorita,
    frecuencia: input.frecuencia || "siempre",
    etapa: input.etapa || "todas",
  });
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/admin/preguntas");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/padres");
}

export async function actualizarPregunta(
  id: string,
  input: {
    texto: string;
    categoriaId: string;
    soloPadres?: boolean;
    tipoEntrada: string;
    opciones: string[];
    obligatoria: boolean;
    orden: number;
    icono?: string;
    esAccionRapida?: boolean;
    esNota?: boolean;
    favorita?: boolean;
    frecuencia?: string;
    etapa?: string;
  }
) {
  const { familia } = await requireAdminDePreguntas();
  const supabase = await createClient();
  const esAccionRapida =
    !!input.esAccionRapida &&
    (input.tipoEntrada !== "cita" && input.tipoEntrada !== "audio");
  const { error } = await supabase
    .from("preguntas_dinamicas")
    .update({
      texto: input.texto,
      categoria_id: input.categoriaId,
      solo_padres: !!input.soloPadres,
      tipo_entrada: input.tipoEntrada,
      opciones: input.opciones.length ? input.opciones : null,
      obligatoria: input.obligatoria,
      orden: input.orden,
      icono: input.icono?.trim() || null,
      es_accion_rapida: esAccionRapida,
      es_nota: !!input.esNota,
      favorita: !!input.favorita,
      frecuencia: input.frecuencia || "siempre",
      etapa: input.etapa || "todas",
    })
    .eq("id", id)
    .eq("familia_id", familia.id);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/admin/preguntas");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/padres");
}

export async function eliminarPregunta(id: string) {
  const { familia } = await requireAdminDePreguntas();
  const supabase = await createClient();
  const { error } = await supabase.from("preguntas_dinamicas").delete().eq("id", id).eq("familia_id", familia.id);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/admin/preguntas");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/padres");
}

// Activa o desactiva una pregunta (una pregunta inactiva no sale en Inicio,
// pero conserva todo su historial).
export async function cambiarActivaPregunta(id: string, activa: boolean): Promise<{ error?: string }> {
  try {
    const { familia } = await requireAdminDePreguntas();
    const supabase = await createClient();
    const { error } = await supabase
      .from("preguntas_dinamicas")
      .update({ activa })
      .eq("id", id)
      .eq("familia_id", familia.id);
    if (error) return { error: error.message };
    revalidatePath("/dashboard/admin/preguntas");
    revalidatePath("/dashboard");
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo actualizar." };
  }
}

// Sube o baja una pregunta en la lista. Renumera todo 1..n (sin repetidos)
// y luego intercambia con la vecina, así la prioridad siempre queda clara.
export async function moverPregunta(id: string, direccion: "arriba" | "abajo"): Promise<{ error?: string }> {
  try {
    const { familia } = await requireAdminDePreguntas();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("preguntas_dinamicas")
      .select("id, orden, es_accion_rapida")
      .eq("familia_id", familia.id)
      .eq("es_sistema", false)
      .order("es_accion_rapida", { ascending: false })
      .order("orden", { ascending: true })
      .order("creado_en", { ascending: true });
    if (error) return { error: error.message };
    const filas = (data ?? []) as { id: string; es_accion_rapida: boolean }[];
    const ids = filas.map((r) => r.id);
    const i = ids.indexOf(id);
    const j = direccion === "arriba" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ids.length) return {};
    // Las acciones rápidas siempre van primero: solo se intercambia dentro del mismo grupo.
    if (filas[i].es_accion_rapida !== filas[j].es_accion_rapida) return {};
    [ids[i], ids[j]] = [ids[j], ids[i]];
    for (let k = 0; k < ids.length; k++) {
      const { error: e2 } = await supabase
        .from("preguntas_dinamicas")
        .update({ orden: k + 1 })
        .eq("id", ids[k])
        .eq("familia_id", familia.id);
      if (e2) return { error: e2.message };
    }
    revalidatePath("/dashboard/admin/preguntas");
    revalidatePath("/dashboard");
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo mover." };
  }
}
