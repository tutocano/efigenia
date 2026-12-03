import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "./supabase/server";
import type { Familia, MiembroFamilia, RolFamiliar } from "./supabase/types";

export interface SessionContext {
  userId: string;
  miembro: MiembroFamilia;
  familia: Familia;
  /** Todas las familias a las que pertenece este usuario (para un futuro selector multi-familia). */
  membresias: MiembroFamilia[];
}

// Cualquier página/acción del dashboard empieza por aquí: obtiene al usuario
// autenticado y la familia "activa" (por ahora, la primera a la que
// pertenece). Si no hay sesión, redirige a /login. Si hay sesión pero
// todavía no tiene ninguna familia, redirige a /signup.
export async function getSessionContext(): Promise<SessionContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: filas } = await supabase
    .from("miembros_familia")
    .select("*, familias(*)")
    .eq("user_id", user.id)
    .order("creado_en", { ascending: true });

  if (!filas || filas.length === 0) redirect("/signup");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const activo = filas[0] as any;
  const { familias, ...miembro } = activo;

  return {
    userId: user.id,
    miembro: miembro as MiembroFamilia,
    familia: familias as Familia,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    membresias: filas.map((f: any) => {
      const { familias: _fam, ...m } = f;
      return m as MiembroFamilia;
    }),
  };
}

// Lanza un error si quien llama no es el owner de la familia. Se usa en las
// server actions de administración (familia y miembros) para reforzar en
// el servidor lo que RLS ya exige en la base de datos.
export async function requireOwner(): Promise<SessionContext> {
  const ctx = await getSessionContext();
  if (ctx.familia.owner_user_id !== ctx.userId) {
    throw new Error("Solo quien creó la familia puede hacer esto.");
  }
  return ctx;
}

// Lanza un error si el miembro actual tiene permiso "lector" (solo lectura).
export async function requireEditor(): Promise<SessionContext> {
  const ctx = await getSessionContext();
  if (ctx.miembro.permiso !== "editor") {
    throw new Error("Tu cuenta es de solo lectura.");
  }
  return ctx;
}

// Mamá/papá (rol padre_madre_1 o padre_madre_2).
export function esRolPadre(rol: RolFamiliar): boolean {
  return rol === "padre_madre_1" || rol === "padre_madre_2";
}

// El owner de la familia, alguien con rol "superadmin", o mamá/papá pueden
// administrar las preguntas dinámicas y los datos básicos de la familia —
// todo el "Admin" excepto Miembros/Accesos y Configuración, que quedan solo
// para el owner (ver requireOwner).
export function esAdminDePreguntas(ctx: Pick<SessionContext, "miembro" | "familia" | "userId">): boolean {
  return ctx.miembro.rol === "superadmin" || esRolPadre(ctx.miembro.rol) || ctx.familia.owner_user_id === ctx.userId;
}

export async function requireAdminDePreguntas(): Promise<SessionContext> {
  const ctx = await getSessionContext();
  if (!esAdminDePreguntas(ctx)) {
    throw new Error("Solo el Superadmin, mamá/papá, o el owner de la familia pueden administrar esto.");
  }
  return ctx;
}

// ------------------------------------------------------------------
// "Ver como": el Superadmin (o el owner) puede previsualizar la app como si
// fuera otra persona real de la familia (mamá, papá, un cuidador...), para
// probar pantallas y flujos completos sin crear cuentas de prueba (que
// además chocarían con la regla de "un solo padre_madre_1/2 por familia").
// Se guarda en una cookie de sesión — NUNCA cambia la sesión real de quien
// inició sesión (sigue siendo el mismo usuario de Supabase Auth) — pero SÍ
// hace que las escrituras queden a nombre de esa persona, porque solo así
// se puede probar de verdad algo que depende de "quién exactamente" (por
// ejemplo, a quién le sale el aviso de una cita compartida "avisarle
// también a..."). Solo el Superadmin/owner puede activarla, y eso se
// revalida en cada lectura de la cookie, no solo al guardarla.
// ------------------------------------------------------------------
const COOKIE_VISTA_PREVIA = "efigenia_vista_previa_miembro_id";

export interface SessionContextConVista extends SessionContext {
  /** El miembro real que se está previsualizando (con su nombre y rol reales), o null si no hay vista previa activa. */
  vistaPrevia: MiembroFamilia | null;
  /** El rol real de quien inició sesión, sin importar la vista previa. */
  rolReal: RolFamiliar;
}

function puedePrevisualizar(ctx: SessionContext): boolean {
  return ctx.miembro.rol === "superadmin" || ctx.familia.owner_user_id === ctx.userId;
}

export async function establecerVistaPrevia(miembroId: string | null) {
  const ctx = await getSessionContext();
  if (!puedePrevisualizar(ctx)) throw new Error("Solo el Superadmin puede usar 'Ver como'.");
  const store = await cookies();
  if (!miembroId) {
    store.delete(COOKIE_VISTA_PREVIA);
    return;
  }
  // Verificamos que la persona elegida sea de esta misma familia, para no
  // poder previsualizar (ni por accidente) a alguien de otra familia.
  const supabase = await createClient();
  const { data } = await supabase
    .from("miembros_familia")
    .select("id")
    .eq("id", miembroId)
    .eq("familia_id", ctx.familia.id)
    .single();
  if (!data) throw new Error("Esa persona no pertenece a esta familia.");
  store.set(COOKIE_VISTA_PREVIA, miembroId, { path: "/", maxAge: 60 * 60 * 4 });
}

// Lanza un error si, en el rol EFECTIVO (el de la vista previa si hay una
// activa; si no, el real), el permiso es "lector". Se usa en las server
// actions que escriben datos, para que "Ver como" no sea solo cosmético:
// si estás previsualizando a alguien que sí puede escribir, la acción debe
// funcionar de verdad — quedando registrada a nombre de esa persona.
export async function requireEditorConVista(): Promise<SessionContextConVista> {
  const ctx = await getSessionContextConVista();
  if (ctx.miembro.permiso !== "editor") {
    throw new Error("Tu cuenta es de solo lectura.");
  }
  return ctx;
}

// Como getSessionContext(), pero si hay una vista previa activa (y quien
// inició sesión puede usarla), devuelve `miembro` con los datos REALES de
// la persona previsualizada (id, nombre, rol, permiso) — así toda la app,
// tanto lectura como escritura, se comporta igual que si hubieras iniciado
// sesión como ella.
export async function getSessionContextConVista(): Promise<SessionContextConVista> {
  const ctx = await getSessionContext();
  const store = await cookies();
  const miembroIdVista = store.get(COOKIE_VISTA_PREVIA)?.value;

  if (!miembroIdVista || !puedePrevisualizar(ctx)) {
    return { ...ctx, vistaPrevia: null, rolReal: ctx.miembro.rol };
  }

  const supabase = await createClient();
  const { data: miembroVista } = await supabase
    .from("miembros_familia")
    .select("*")
    .eq("id", miembroIdVista)
    .eq("familia_id", ctx.familia.id)
    .single();

  if (!miembroVista) {
    return { ...ctx, vistaPrevia: null, rolReal: ctx.miembro.rol };
  }

  return {
    ...ctx,
    miembro: miembroVista as MiembroFamilia,
    vistaPrevia: miembroVista as MiembroFamilia,
    rolReal: ctx.miembro.rol,
  };
}