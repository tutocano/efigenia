import { getSessionContext, esAdminDePreguntas } from "@/lib/familia";
import { createClient } from "@/lib/supabase/server";
import { getVideoTutorialUrl } from "@/lib/configuracion";
import FamiliaForm from "@/components/admin/FamiliaForm";
import MembersManager from "@/components/admin/MembersManager";
import ConfiguracionApp from "@/components/admin/ConfiguracionApp";
import type { MiembroFamilia } from "@/lib/supabase/types";

export default async function AdminFamiliaPage() {
  const ctx = await getSessionContext();
  const { userId, familia } = ctx;
  const isOwner = familia.owner_user_id === userId;
  const puedeAdministrar = esAdminDePreguntas(ctx);

  const supabase = await createClient();
  const { data: miembros } = await supabase
    .from("miembros_familia")
    .select("*")
    .eq("familia_id", familia.id)
    .order("creado_en", { ascending: true });

  const videoUrl = isOwner ? await getVideoTutorialUrl() : "";

  return (
    <div className="space-y-4">
      {puedeAdministrar && <FamiliaForm nombreInicial={familia.nombre} zonaInicial={familia.zona_horaria || "America/Bogota"} />}
      <MembersManager miembros={(miembros ?? []) as MiembroFamilia[]} isOwner={isOwner} ownerUserId={familia.owner_user_id} />
      {isOwner && <ConfiguracionApp videoUrlInicial={videoUrl} />}
    </div>
  );
}
