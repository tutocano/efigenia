# Estado del proyecto — Efigenia

> Leer este archivo ANTES de tocar código. Es la fuente de verdad sobre
> decisiones ya tomadas y patrones ya establecidos. El chat de la sesión que
> hizo un cambio se comprime con el tiempo y pierde detalle; este archivo no.
> Última actualización: 9 de septiembre de 2026.
>
> Regla de mantenimiento: actualizar este archivo al cerrar cualquier sesión
> con cambios reales (features nuevas, cambios de patrón, bugs corregidos que
> revelan algo importante) — no esperar a que el usuario lo pida, y no
> convertirlo en una revisión periódica aparte (eso es como se desactualizó
> el README). Si algo que hace la app ya no coincide con lo que dice acá,
> corregirlo en el mismo momento en que se nota, no después.

## Qué es

Next.js 14 (App Router) + Supabase, multi-tenant (varias familias aisladas
por RLS). Proyecto Supabase real de producción: `uccqxmicxhpztazxerde`.
Desplegado en Vercel: `efigenia-two.vercel.app`. Dueño/usuario: Tulio Cano,
no técnico — necesita instrucciones literales paso a paso en el terminal
(`cd ~/efigenia-app && npm run build` → `npx vercel --prod`).

Backup real en GitHub, confirmado (ver tarea #8 del historial de tareas).

## Patrones no negociables (no revertir a la forma anterior)

Estos ya se intentaron de otra forma, fallaron, y se corrigieron. Si el
código en algún archivo todavía no sigue el patrón, es deuda pendiente, no
una alternativa válida.

1. **Server Actions nunca lanzan errores de negocio con `throw`.** Next.js
   redacta el mensaje de cualquier `throw` dentro de una Server Action en
   producción (queda como "An error occurred in Server Components render..."),
   incluso si el cliente lo captura con try/catch. Patrón correcto: la action
   atrapa el error internamente y devuelve `{ error: "mensaje real" }`; quien
   llama revisa `resultado?.error`. Ver `src/app/dashboard/actions.ts`.

2. **"Ver como" previsualiza una PERSONA real, no un rol genérico.** La
   cookie `efigenia_vista_previa_miembro_id` guarda el `id` de un miembro real
   de `miembros_familia`, no un string de rol. `getSessionContextConVista()`
   devuelve el miembro real previsualizado, y los permisos de escritura
   durante la vista previa son los permisos REALES de esa persona (no una
   simulación de solo lectura). Todas las server actions de escritura usan
   `requireEditorConVista()` (nunca `requireEditor()`, que ya no existe).
   Solo Superadmin o el owner de la familia pueden activar "Ver como"
   (`puedePrevisualizar()`).

3. **Archivar ≠ Eliminar, y viven en las mismas tablas.** `registros` y
   `respuestas_preguntas` tienen `archivado_en timestamptz` (nullable). NO
   hay tabla separada de archivo. Las vistas "activas" (Inicio, Semana,
   alertas de citas) filtran con `.is("archivado_en", null)`. Historial
   trae ambos y el cliente decide qué mostrar (toggle "Ver archivo").
   Eliminar sigue siendo DELETE real e irreversible — solo para lo que de
   verdad no sirve.

4. **`preguntas_dinamicas.es_sistema = true`** marca preguntas que administra
   la app sola (hoy: las dos de mensaje de voz). No se muestran en el Panel
   admin → Preguntas para editar/borrar a mano, y no se pueden crear
   manualmente con `tipo_entrada = "audio"`.

5. **Tablas de administración (Preguntas, Miembros, Hijos) usan layout de
   tarjetas, no `<table>`.** Un `<table>` ancho cortaba la columna de
   Acciones en pantallas chicas (bug real, reportado y confirmado por
   screenshot) — no volver a esa forma.

## Cambios 3-dic-2026 (UI)

- **Nada fijo en código**: las acciones rápidas (Siesta, Comida, Pañal,
  Llanto, Malestar, Juego) ahora son filas de `preguntas_dinamicas`
  (editables/activables en Panel admin). Se siembran por defecto en
  `signup/actions.ts`. Las acciones rápidas siempre van primero.
- Acción rápida: toggle (o selección sin opciones) = un toque registra
  "true"; con respuesta asociada (opciones, foto, voz, número, texto,
  rango) abre un cuadro.
- Tipo nuevo `rango` (Empezó/Terminó) → JSON {inicio, fin}; helper
  `src/lib/rango.ts`. Semana suma siestas (nombre con siesta/sueño/dormir)
  y malestar "cólico" desde respuestas.
- Inicio ya no filtra por etapa: muestra todas las preguntas activas, con
  pestañas por categoría, buscador y ⭐ favoritas (`favorita`, `es_nota`).
- Categorías nuevas: Diarias, Eventuales, Cuidado de terceros, Médico, Notas.

## Cambios 3-dic-2026 (registro fácil, v2)

- Opciones (Sí/No, selección, escala) se guardan al tocar, con aviso
  "↩ Deshacer" de 6 s (`AvisoDeshacer`, `deshacerRespuestas`).
- Hora corregible con un toque en Historial (`actualizarMomento`).
- Inicio: resumen "Hoy" arriba y "hace X" en cada acción rápida.
- `preguntas_dinamicas.frecuencia` (siempre/diaria/semanal/mensual): pestaña
  "Pendientes" en Inicio hasta responderse en su periodo (`lib/zona.ts`).
- `preguntas_dinamicas.etapa` (todas/embarazo/bebe): se oculta sola según
  `hijos.fecha_nacimiento` (el cambio de etapa ya es automático).
- **Zona horaria = ajuste de la familia** (`familias.zona_horaria`, editable
  en Panel admin → Familia). TODO formato/entrada de fecha-hora usa esa zona,
  nunca la del servidor (UTC en Vercel) ni la del teléfono: `lib/zona.ts`
  (`claveDia`, `isoAInput`, `inputAIso`, `formatoHora`...) y, en cliente,
  `useZona()` de `ZonaProvider`. Excepción: la fecha de una Cita es hora "de
  pared" sin zona.
- Dictado por voz (`DictadoVoz`, `interpretarDictado`): Gemini propone
  registros desde una frase; la persona confirma antes de guardar.

## Funciones que existen hoy (además de lo obvio: registro guiado, historial,
semana, bienestar de padres, panel admin)

- **Mensaje de voz**: graba audio (máx. 2 min) desde Inicio, se transcribe y
  clasifica automáticamente con Gemini (`GEMINI_API_KEY`, modelo
  `gemini-3.6-flash`). Sin esa variable, la acción de voz y el Chat IA quedan
  desactivados pero el resto de la app funciona igual.
- **Chat IA real** (ya NO es simulado — el README viejo decía lo contrario,
  quedó corregido): usa Gemini con contexto del estado actual.
- **Editar una respuesta ya guardada** (valor + fecha/hora), desde Historial,
  para tipos simples (texto/número/sí-no/selección). Fotos, citas y audio no
  se editan ahí (tienen su propio flujo).
- **Cambiar la fecha/hora al responder** (no solo "ahora"): botón visible
  bajo cada pregunta del formulario guiado.
- **Archivar/desarchivar** individual (botón por tarjeta) y en lote (modo
  "Elegir varios" con acciones al fondo) en Historial.
- **PWA instalable**: `public/manifest.json`, íconos, y desde el 9-sep-2026
  también `public/sw.js` (service worker mínimo, red-primero, con
  `public/offline.html` como respaldo) registrado vía
  `src/components/RegistrarServiceWorker.tsx` en el layout. Gratis, sin
  tiendas de apps. Ver sección "Pendientes / ideas evaluadas" para la opción
  de tienda real (Capacitor).
- **Familia de prueba "Gonzales-García"** para demos comerciales: mamá
  Teresa / papá Luis / bebé Juan (en gestación). Cuentas de prueba
  `efigenia[rol]@gmail.com` / `[rol]1234`, sin forzar cambio de password.
  Tulio es `owner_user_id` de esa familia pero no es miembro (la app no
  tiene selector de familia — cada usuario solo ve la primera familia de la
  que es miembro).

## Deuda / gaps conocidos, ya identificados, no resueltos todavía

- **`hijos.activo` existe en el esquema pero no tiene UI.** La única acción
  expuesta hoy para "quitar" un hijo es un DELETE duro y en cascada (borra
  todos sus registros y respuestas). El archivo (punto 3 arriba) NO cubre
  `hijos` todavía — solo `registros`/`respuestas_preguntas`. Si se agrega un
  segundo hijo real, esto importa.
- **`pickActiveChild` abre por defecto el hijo más viejo** (`hijos[0]` por
  `creado_en` ascendente), no el más reciente. Menor, no arreglado.
- **Sin buscador ni filtros en Historial/Archivo** (por texto, autor, fecha).
  Se diseñó en conversación pero no se construyó — quedó fuera del alcance
  de la primera iteración de archivar (que fue explícitamente "manual +
  selección múltiple" nada más).
- **"Mensaje de voz" no es editable en Panel admin → Preguntas** (texto,
  ícono, orden, activa/inactiva) aunque el resto de sus campos sí podrían
  serlo sin tocar `tipo_entrada`/`categoria_id`. Propuesto, no construido —
  el usuario pidió esperar antes de esta sesión, no se retomó.
- **README.md tenía información vieja** (Chat IA como "simulado", sin
  mencionar `GEMINI_API_KEY`) — corregido el 9-sep-2026 en `.env.example`;
  revisar el resto del README si se vuelve a tocar onboarding.

## Pendientes / ideas evaluadas pero no iniciadas

- **Multi-idioma**: viable pero no trivial — los textos están hardcodeados
  en español en cada componente, no hay capa de i18n. Un idioma puntual (ej.
  inglés para una familia específica) es cosa de 1-2 días; soporte general
  mantenible es un proyecto aparte. No iniciado.
- **App de tienda real (App Store / Google Play)**: viable envolviendo la
  web actual con Capacitor (no reescribir), pero tiene costos ($99/año Apple,
  $25 único Google) y proceso de revisión. Se dejó la PWA (gratis, ya
  construida) como paso intermedio; esto queda para si el proyecto se vuelve
  comercial.
- **Comercialización**: mencionado como posibilidad futura por el usuario,
  sin apuro. Implicaría API pública, modelo de cobro, seguridad más
  estricta. No hay trabajo iniciado en esta dirección.

## Cómo verificar que todo sigue vivo

1. `cd ~/efigenia-app && npm run build` — debe compilar sin errores de tipos.
2. `npx vercel --prod` — si la sesión de Vercel expiró, `npx vercel login`
   primero.
3. Probar en `efigenia-two.vercel.app` con una cuenta real o con la familia
   de prueba Gonzales-García.
