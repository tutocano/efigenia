"use server";

import { revalidatePath } from "next/cache";
import { getSessionContext } from "@/lib/familia";
import { createAdminClient } from "@/lib/supabase/admin";

// Se llama justo después de que la persona elige su nueva contraseña
// (supabase.auth.updateUser ya se hizo en el cliente). Aquí solo apagamos
// la bandera "debe_cambiar_password" de SU propia fila. Usa el cliente
// admin porque un miembro con permiso "lector" no puede actualizar
// miembros_familia bajo las reglas normales (RLS) — pero aquí ya
// verificamos su identidad con getSessionContext, y solo tocamos su propio
// miembro.id, nunca el de otra persona.
export async function confirmarCambioPassword() {
  const { miembro } = await getSessionContext();
  const admin = createAdminClient();
  const { error } = await admin
    .from("miembros_familia")
    .update({ debe_cambiar_password: false })
    .eq("id", miembro.id);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard");
}
