// Tipos de la base de datos. Escritos a mano a partir de
// supabase/migrations/0001_init.sql — una vez tengas el proyecto Supabase
// conectado, puedes regenerarlos automáticamente con:
//   npx supabase gen types typescript --project-id TU_PROYECTO > src/lib/supabase/types.ts

export type RolFamiliar = "padre_madre_1" | "padre_madre_2" | "cuidador" | "familiar" | "superadmin";
export type PermisoFamiliar = "editor" | "lector";
export type TipoEntrada =
  | "texto"
  | "toggle"
  | "seleccion_unica"
  | "seleccion_multiple"
  | "numero"
  | "timer"
  | "escala_1_5"
  | "foto"
  | "cita"
  | "audio"
  | "rango";
export type TipoRegistro = "sueno" | "alimentacion" | "panal" | "salud" | "animo";

// IDs fijos de las categorías de pregunta sembradas en
// 0009_categorias_y_permisos.sql — se referencian desde el código (por
// ejemplo para saber qué categoría corresponde a "bebé en gestación" según
// el estado del hijo, o para poner "Cita/Calendario" por defecto cuando el
// tipo de entrada es "cita").
export const CATEGORIA_GENERAL_ID = "c0000000-0000-4000-8000-000000000001";
export const CATEGORIA_EMBARAZO_ID = "c0000000-0000-4000-8000-000000000002";
export const CATEGORIA_BEBE_ID = "c0000000-0000-4000-8000-000000000003";
export const CATEGORIA_MADRE_ID = "c0000000-0000-4000-8000-000000000004";
export const CATEGORIA_CITA_ID = "c0000000-0000-4000-8000-000000000005";
export const CATEGORIA_MENSAJES_VOZ_ID = "c0000000-0000-4000-8000-000000000006";
export const CATEGORIA_DIARIAS_ID = "c0000000-0000-4000-8000-000000000007";
export const CATEGORIA_EVENTUALES_ID = "c0000000-0000-4000-8000-000000000008";
export const CATEGORIA_TERCEROS_ID = "c0000000-0000-4000-8000-000000000009";
export const CATEGORIA_MEDICO_ID = "c0000000-0000-4000-8000-00000000000a";
export const CATEGORIA_NOTAS_ID = "c0000000-0000-4000-8000-00000000000b";

export interface CategoriaPregunta {
  id: string;
  nombre: string;
  icono: string | null;
  orden: number;
}

export interface Familia {
  id: string;
  nombre: string;
  owner_user_id: string;
  zona_horaria: string;
  creado_en: string;
}

export interface MiembroFamilia {
  id: string;
  familia_id: string;
  user_id: string | null;
  nombre: string;
  email: string;
  rol: RolFamiliar;
  permiso: PermisoFamiliar;
  avatar_url: string | null;
  notificaciones_activas: boolean;
  debe_cambiar_password: boolean;
  creado_en: string;
}

export interface Hijo {
  id: string;
  familia_id: string;
  nombre: string;
  // null mientras el hijo está en gestación; se llena al registrar el nacimiento.
  fecha_nacimiento: string | null;
  // Fecha en la que la familia empezó a usar la app para este hijo (antes se
  // pedía como "fecha de nacimiento" al crear el registro).
  fecha_inicio_seguimiento: string;
  // Fecha probable de parto (FPP), solo mientras está en gestación. Se
  // conserva como dato histórico después de que nace.
  fecha_probable_parto: string | null;
  sexo: "masculino" | "femenino" | "prefiero_no_decir";
  avatar_url: string | null;
  notas_salud: string | null;
  activo: boolean;
  creado_en: string;
}

export interface PreguntaDinamica {
  id: string;
  familia_id: string;
  texto: string;
  categoria_id: string;
  // Independiente del tema (categoria_id): si es true, solo la ven/responden
  // quienes tengan rol padre_madre_1 o padre_madre_2.
  solo_padres: boolean;
  tipo_entrada: TipoEntrada;
  opciones: string[] | null;
  obligatoria: boolean;
  orden: number;
  activa: boolean;
  icono: string | null;
  es_accion_rapida: boolean;
  // Preguntas que llena la app sola (mensajes de voz): no se editan ni se
  // responden a mano desde el panel admin ni desde las preguntas guiadas.
  es_sistema: boolean;
  // Favorita: se fija arriba en la pestaña ⭐ del registro rápido.
  favorita: boolean;
  // Cada cuánto debería responderse: "siempre" (cuando quieras) o una vez por día/semana/mes.
  frecuencia: "siempre" | "diaria" | "semanal" | "mensual";
  // Etapa en la que aplica: se oculta sola cuando el hijo cambia de etapa.
  etapa: "todas" | "embarazo" | "bebe";
  // Anotación libre (no es una pregunta): se escribe como nota multilínea.
  es_nota: boolean;
  creado_en: string;
}

export interface RespuestaPregunta {
  id: string;
  pregunta_id: string;
  familia_id: string;
  hijo_id: string | null;
  miembro_id: string;
  valor: string | null;
  // Override de categoría independiente de la pregunta — solo lo usa la
  // nota transcrita de un mensaje de voz, que puede caer en una categoría
  // distinta cada vez según de qué hable. Si es null, se usa la categoría
  // de la pregunta.
  categoria_id: string | null;
  // Igual que en Registro: cuándo se archivó, o null si sigue activo.
  archivado_en: string | null;
  respondido_en: string;
  creado_en: string;
}

export interface Registro {
  id: string;
  familia_id: string;
  hijo_id: string;
  miembro_id: string;
  tipo: TipoRegistro;
  detalle: Record<string, unknown>;
  hora_inicio: string;
  hora_fin: string | null;
  // Cuándo se archivó (null si sigue activo). Un registro archivado sale de
  // Inicio/Semana/alertas pero sigue disponible en Historial → Ver archivo.
  archivado_en: string | null;
  creado_en: string;
}

export interface BienestarPadre {
  id: string;
  familia_id: string;
  miembro_id: string;
  fecha: string;
  horas_sueno: number | null;
  estado_animo: string | null;
  comio_bien: boolean | null;
  tomo_agua_suficiente: boolean | null;
  nota_rapida: string | null;
  creado_en: string;
}

export interface CitaSeguimiento {
  id: string;
  respuesta_id: string;
  familia_id: string;
  miembro_id: string;
  comentario: string | null;
  archivo_url: string | null;
  completado_en: string;
}

export interface MensajeChatIA {
  id: string;
  familia_id: string;
  hijo_id: string | null;
  autor: "padre" | "ia";
  miembro_id: string | null;
  contenido: string;
  creado_en: string;
}

// Tipo genérico mínimo requerido por createBrowserClient/createServerClient.
// No modela cada tabla en detalle (no se generó desde un proyecto real),
// pero es suficiente para tipar los helpers de este proyecto.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Database = any;

export const rolLabels: Record<RolFamiliar, string> = {
  padre_madre_1: "Padre/Madre 1",
  padre_madre_2: "Padre/Madre 2",
  cuidador: "Cuidador",
  familiar: "Familiar (solo lectura)",
  superadmin: "Superadmin (administra preguntas)",
};

export const tipoEntradaLabels: Record<TipoEntrada, string> = {
  texto: "Texto",
  toggle: "Sí/No",
  seleccion_unica: "Selección única",
  seleccion_multiple: "Selección múltiple",
  numero: "Número",
  timer: "Timer/Duración (min)",
  escala_1_5: "Escala 1-5",
  foto: "Foto",
  cita: "Cita (con recordatorio)",
  audio: "Mensaje de voz",
  rango: "Empezó / Terminó (ej. siesta)",
};

export function permisoDeRol(rol: RolFamiliar): PermisoFamiliar {
  return rol === "familiar" ? "lector" : "editor";
}