"use client";

import { useEffect } from "react";

// Registra el service worker que hace que Efigenia se pueda "instalar" desde
// el navegador (ícono en la pantalla de inicio, se abre en pantalla completa)
// y muestra una pantalla amable si no hay conexión. No cachea datos de la app.
export default function RegistrarServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Si falla el registro (ej. en desarrollo local sin https), la app
        // sigue funcionando normal, solo sin la parte de "instalable".
      });
    }
  }, []);

  return null;
}
