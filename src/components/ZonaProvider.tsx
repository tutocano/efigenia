"use client";

import { createContext, useContext } from "react";
import { ZONA_DEFECTO } from "@/lib/zona";

const ZonaContext = createContext<string>(ZONA_DEFECTO);

// Entrega la zona horaria de la familia a todos los componentes de cliente.
export function ZonaProvider({ zona, children }: { zona: string; children: React.ReactNode }) {
  return <ZonaContext.Provider value={zona}>{children}</ZonaContext.Provider>;
}

export function useZona(): string {
  return useContext(ZonaContext);
}
