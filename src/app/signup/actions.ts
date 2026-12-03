"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CATEGORIA_BEBE_ID, CATEGORIA_DIARIAS_ID, CATEGORIA_GENERAL_ID, CATEGORIA_MENSAJES_VOZ_ID } from "@/lib/supabase/types";

export interface FormState {
  error?: string;
  info?: string;
}

const PREGUNTAS_POR_DEFECTO = [
  { texto: "¿Cómo durmió?", categoria_id: CATEGORIA_BEBE_ID, tipo_entrada: "timer", obligatoria: true, orden: 1 },
  {
    texto: "Calidad del sueño",
    categoria_id: CATEGORIA_BEBE_ID,
    tipo_entrada: "seleccion_unica",
    opciones: ["Tranquilo", "Inquieto"],
    obligatoria: false,
    orden: 2,
  },
  {
    texto: "¿Tiene malestar?",
    categoria_id: CATEGORIA_BEBE_ID,
    tipo_entrada: "seleccion_unica",
    opciones: ["Cólico", "Gases", "Fiebre", "Brote de crecimiento", "Ninguno"],
    obligatoria: false,
    orden: 3,
  },
  { texto: "Temperatura corporal", categoria_id: CATEGORIA_BEBE_ID, tipo_entrada: "numero", obligatoria: false, orden: 4 },
  {
    texto: "Horas de sueño acumuladas",
    categoria_id: CATEGORIA_GENERAL_ID,
    solo_padres: true,
    tipo_entrada: "numero",
    obligatoria: true,
    orden: 5,
  },
  {
    texto: "Nivel de estrés / ánimo hoy",
    categoria_id: CATEGORIA_GENERAL_ID,
    solo_padres: true,
    tipo_entrada: "escala_1_5",
    obligatoria: true,
    orden: 6,
  },
  {
    texto: "¿Comiste e hidrataste bien hoy?",
    categoria_id: CATEGORIA_GENERAL_ID,
    solo_padres: true,
    tipo_entrada: "toggle",
    obligatoria: false,
    orden: 7,
  },
  { texto: "Duda o logro del día", categoria_id: CATEGORIA_GENERAL_ID, tipo_entrada: "texto", obligatoria: false, orden: 8 },
  // Acciones rápidas por defecto (editables, desactivables y reordenables en Panel admin).
  { texto: "Siesta", categoria_id: CATEGORIA_DIARIAS_ID, tipo_entrada: "rango", icono: "😴", es_accion_rapida: true, obligatoria: false, orden: 9 },
  { texto: "Comida", categoria_id: CATEGORIA_DIARIAS_ID, tipo_entrada: "seleccion_unica", opciones: ["🤱 Pecho izq.", "🤱 Pecho der.", "🍼 Biberón", "🥣 Sólidos"], icono: "🍼", es_accion_rapida: true, obligatoria: false, orden: 10 },
  { texto: "Pañal", categoria_id: CATEGORIA_DIARIAS_ID, tipo_entrada: "seleccion_unica", opciones: ["💧 Pipí", "💩 Popó", "🔄 Mixto"], icono: "🧷", es_accion_rapida: true, obligatoria: false, orden: 11 },
  { texto: "Llanto", categoria_id: CATEGORIA_DIARIAS_ID, tipo_entrada: "seleccion_unica", opciones: ["🙂 Poco", "😟 Frecuente", "😭 Inconsolable"], icono: "😢", es_accion_rapida: true, obligatoria: false, orden: 12 },
  { texto: "Malestar", categoria_id: CATEGORIA_DIARIAS_ID, tipo_entrada: "seleccion_unica", opciones: ["Cólico", "Gases", "Fiebre", "Brote crec."], icono: "🌡️", es_accion_rapida: true, obligatoria: false, orden: 13 },
  { texto: "Juego / tummy time", categoria_id: CATEGORIA_DIARIAS_ID, tipo_entrada: "toggle", icono: "🧸", es_accion_rapida: true, obligatoria: false, orden: 14 },
  // Preguntas "de sistema": las llena la app sola cuando alguien graba un
  // mensaje de voz (transcripción + clasificación automática con IA). No
  // se editan ni se responden a mano.
  {
    texto: "Mensaje de voz",
    categoria_id: CATEGORIA_MENSAJES_VOZ_ID,
    tipo_entrada: "audio",
    obligatoria: false,
    orden: 100,
    icono: "🎙️",
    es_accion_rapida: true,
    es_sistema: true,
  },
  {
    texto: "Nota (transcrita automáticamente)",
    categoria_id: CATEGORIA_MENSAJES_VOZ_ID,
    tipo_entrada: "texto",
    obligatoria: false,
    orden: 101,
    icono: "📝",
    es_sistema: true,
  },
];

export async function signUpFamilia(_prevState: FormState, formData: FormData): Promise<FormState> {
  const familiaNombre = String(formData.get("familiaNombre") || "").trim();
  const nombre = String(formData.get("nombre") || "").trim();
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");

  if (!familiaNombre || !nombre || !email || !password) {
    return { error: "Completa todos los campos." };
  }
  if (password.length < 6) {
    return { error: "La contraseña debe tener al menos 6 caracteres." };
  }

  const supabase = await createClient();

  const {
    data: { user: usuarioActual },
  } = await supabase.auth.getUser();

  let userId: string;
  let userEmail: string;

  if (usuarioActual) {
    userId = usuarioActual.id;
    userEmail = usuarioActual.email ?? email;
  } else {
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({ email, password });
    if (signUpError) {
      return { error: signUpError.message };
    }
    if (!signUpData.user) {
      return { error: "No se pudo crear la cuenta." };
    }

    if (!signUpData.session) {
      return {
        info: "Te enviamos un correo de confirmación. Ábrelo y haz clic en el enlace; luego vuelve a esta página para terminar de crear tu familia.",
      };
    }

    userId = signUpData.user.id;
    userEmail = email;
  }

  const { data: familia, error: familiaError } = await supabase
    .from("familias")
    .insert({ nombre: familiaNombre, owner_user_id: userId })
    .select()
    .single();
  if (familiaError || !familia) {
    return { error: familiaError?.message ?? "No se pudo crear la familia." };
  }

  const { error: miembroError } = await supabase.from("miembros_familia").insert({
    familia_id: familia.id,
    user_id: userId,
    nombre,
    email: userEmail,
    rol: "padre_madre_1",
  });
  if (miembroError) {
    return { error: miembroError.message };
  }

  await supabase
    .from("preguntas_dinamicas")
    .insert(PREGUNTAS_POR_DEFECTO.map((p) => ({ ...p, familia_id: familia.id })));

  redirect("/dashboard");
}