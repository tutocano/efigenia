import { getSessionContext, esAdminDePreguntas } from "@/lib/familia";
import { createClient } from "@/lib/supabase/server";
import PreguntasManager from "@/components/admin/PreguntasManager";
import type { CategoriaPregunta, PreguntaDinamica } from "@/lib/supabase/types";

export default async function AdminPreguntasPage() {
  const ctx = await getSessionContext();
  const { familia } = ctx;
  const supabase = await createClient();
  const [{ data: preguntas }, { data: categorias }] = await Promise.all([
    supabase.from("preguntas_dinamicas").select("*").eq("familia_id", familia.id).order("orden", { ascending: true }),
    supabase.from("categorias_pregunta").select("*").order("orden", { ascending: true }),
  ]);

  // Las preguntas "de sistema" (mensaje de voz + su nota transcrita) las
  // administra la app sola — no se muestran aquí para evitar que alguien
  // les cambie el tipo o las borre sin querer y se rompa esa función.
  const preguntasVisibles = ((preguntas ?? []) as PreguntaDinamica[]).filter((p) => !p.es_sistema);

  return (
    <PreguntasManager
      preguntas={preguntasVisibles}
      categorias={(categorias ?? []) as CategoriaPregunta[]}
      canWrite={esAdminDePreguntas(ctx)}
    />
  );
}