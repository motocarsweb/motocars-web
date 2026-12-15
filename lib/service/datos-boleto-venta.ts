import type { Cliente } from "@/lib/service/clientes";

export type GaranteBoleto = {
  cliente_id: number | null;
  nombre: string;
  documento: string;
  domicilio: string;
  clausula: string;
};

export type DatosBoletoVenta = {
  garante: GaranteBoleto | null;
  clausula_gestoria: string | null;
};

export type ModeloBoletoVenta = "usado" | "usado-permuta" | "0km" | "0km-permuta" | "moto";

export const GESTORIA_AUTOS =
  "Los gastos de gestoría correspondientes a la inscripción de la unidad adquirida por EL COMPRADOR serán gestionados por la Gestoría de la Concesionaria y se componen de aranceles registrales, formularios, sellados provinciales, carpeta prendaria —si correspondiera— y honorarios.";

export function textoGestoriaHabitual(
  modelo: ModeloBoletoVenta,
  responsable: "vendedor" | "comprador",
): string {
  if (modelo === "moto") return "";
  if (modelo === "0km") {
    return responsable === "comprador"
      ? "La inscripción inicial de la unidad 0 km será realizada por EL COMPRADOR."
      : "La inscripción inicial de la unidad 0 km será gestionada por la Gestoría de la Concesionaria.";
  }
  return GESTORIA_AUTOS;
}

export function garanteVacio(): GaranteBoleto {
  return { cliente_id: null, nombre: "", documento: "", domicilio: "", clausula: "" };
}

export function garanteDesdeCliente(cliente: Cliente): GaranteBoleto {
  return {
    cliente_id: cliente.id,
    nombre: cliente.tipo_persona === "juridica"
      ? cliente.razon_social ?? ""
      : [cliente.nombre, cliente.apellido].filter(Boolean).join(" "),
    documento: cliente.tipo_persona === "juridica"
      ? cliente.cuit ?? ""
      : cliente.dni || cliente.cuit || "",
    domicilio: [cliente.direccion, cliente.ciudad, cliente.provincia].filter(Boolean).join(", "),
    clausula: "",
  };
}
