// Genera y descarga un archivo .ics (evento de calendario) en el navegador.
// Al tocarlo, el celular lo reconoce solo y ofrece agregarlo al Calendario
// (iPhone) o Google Calendar (Android) — no requiere ningún servicio externo.

function formatearFechaICS(fecha: Date): string {
  // Formato requerido por el estándar iCalendar: AAAAMMDDTHHMMSSZ (UTC)
  return fecha.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

export function descargarEventoCalendario(titulo: string, fechaInicioISO: string, duracionMinutos = 30) {
  const inicio = new Date(fechaInicioISO);
  const fin = new Date(inicio.getTime() + duracionMinutos * 60000);
  const ahora = new Date();

  const contenido = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Efigenia//Cita//ES",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${crypto.randomUUID()}@efigenia`,
    `DTSTAMP:${formatearFechaICS(ahora)}`,
    `DTSTART:${formatearFechaICS(inicio)}`,
    `DTEND:${formatearFechaICS(fin)}`,
    `SUMMARY:${titulo.replace(/\n/g, " ")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([contenido], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "cita-efigenia.ics";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
