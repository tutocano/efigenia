import { createClient } from "@/lib/supabase/server";

const VIDEO_POR_DEFECTO = "https://www.youtube.com/watch?v=JBcnha_8-Aw";

// Lee un parámetro de configuración global (tabla llave/valor
// `configuracion_app`) — así se pueden cambiar cosas desde Admin sin tocar
// código ni publicar de nuevo. Si la fila no existe (o falla la consulta),
// devuelve `valorPorDefecto` para que la app nunca se quede sin valor.
export async function getConfigValor(clave: string, valorPorDefecto: string | null = null): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("configuracion_app").select("valor").eq("clave", clave).single();
  return data?.valor || valorPorDefecto;
}

export async function getVideoTutorialUrl(): Promise<string> {
  return (await getConfigValor("video_tutorial_url", VIDEO_POR_DEFECTO)) as string;
}

// De una URL normal de YouTube (watch?v=... o youtu.be/...) saca el ID para
// poder armar el link de embed (/embed/ID).
export function extraerIdYoutube(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return u.pathname.slice(1);
    if (u.searchParams.get("v")) return u.searchParams.get("v");
    const match = u.pathname.match(/\/embed\/([^/?]+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}
