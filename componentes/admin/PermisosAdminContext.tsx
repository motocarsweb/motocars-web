"use client";
import { createContext, useContext } from "react";
import type { ModuloEmpleado } from "@/lib/permisos-admin";

export const PermisosAdminContext = createContext<{
  esAdministrador: boolean;
  modulos: ModuloEmpleado[];
}>({ esAdministrador: false, modulos: [] });

export function usePermisosAdmin() {
  return useContext(PermisosAdminContext);
}
