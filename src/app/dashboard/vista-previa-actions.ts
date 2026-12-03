"use server";

import { revalidatePath } from "next/cache";
import { establecerVistaPrevia } from "@/lib/familia";

export async function cambiarVistaPrevia(miembroId: string): Promise<{ error?: string }> {
  try {
    await establecerVistaPrevia(miembroId === "" ? null : miembroId);
    revalidatePath("/dashboard", "layout");
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo cambiar la vista previa." };
  }
}
