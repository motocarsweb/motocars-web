export const MODULOS_EMPLEADOS = [
  { id: "vehiculos", label: "Stock vehículos" },
  { id: "clientes", label: "Clientes" },
  { id: "recibos", label: "Recibos" },
  { id: "presupuestos", label: "Presupuestos" },
  { id: "solicitudes-web", label: "Solicitudes WEB" },
  { id: "operaciones", label: "Operaciones" },
] as const;

export type ModuloEmpleado = typeof MODULOS_EMPLEADOS[number]["id"];

export function modulosValidos(valor: unknown): ModuloEmpleado[] {
  return Array.isArray(valor)
    ? MODULOS_EMPLEADOS.map(m => m.id).filter(id => valor.includes(id))
    : [];
}

const rutasReferidos = [
  "/admin/referidos", "/admin/red-comercial", "/admin/red-comercial/contactos",
  "/admin/red-comercial/busquedas", "/admin/red-comercial/captaciones",
  "/admin/red-comercial/oportunidades",
];

export function tieneRutaVendedor(path: string, modulos: ModuloEmpleado[]) {
  if (/^\/admin\/vehiculos\/[^/]+\/presupuesto(?:\/|$)/.test(path)) {
    return modulos.includes("vehiculos") && modulos.includes("presupuestos");
  }
  return rutasReferidos.includes(path) || modulos.some(modulo => {
    const raiz = "/admin/" + modulo;
    return path === raiz || path.startsWith(raiz + "/");
  });
}
