import { supabase } from "@/lib/supabase";

export type MarcaRecibo = "motocars" | "motos";
export type MonedaRecibo = "ARS" | "USD";
export type EstadoRecibo = "emitido" | "anulado";

export type PagoRecibo = {
  forma: string;
  importe: number;
  detalle: string | null;
};

export type ReciboFormulario = {
  marca: MarcaRecibo;
  fecha: string;
  cliente_id: number | null;
  operacion_id: number | null;
  nombre_cliente: string;
  documento_cliente: string | null;
  direccion: string | null;
  ciudad: string | null;
  provincia: string | null;
  moneda: MonedaRecibo;
  importe: number;
  forma_pago: string;
  detalle_pagos: PagoRecibo[];
  concepto: string;
  observaciones: string | null;
};

export type Recibo = ReciboFormulario & {
  id: number;
  numero: number;
  estado: EstadoRecibo;
  motivo_anulacion: string | null;
  anulado_at: string | null;
  anulado_by: string | null;
  created_by: string;
  created_at: string;
};

export function fechaActualRecibo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Salta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function formularioReciboInicial(): ReciboFormulario {
  return {
    marca: "motocars",
    fecha: fechaActualRecibo(),
    cliente_id: null,
    operacion_id: null,
    nombre_cliente: "",
    documento_cliente: null,
    direccion: null,
    ciudad: null,
    provincia: null,
    moneda: "ARS",
    importe: 0,
    forma_pago: "",
    detalle_pagos: [],
    concepto: "",
    observaciones: null,
  };
}

export function formatearNumeroRecibo(numero: number): string {
  return String(numero).padStart(8, "0");
}

export function formatearImporteRecibo(
  importe: number,
  moneda: MonedaRecibo
): string {
  const valor = new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(importe);

  return `${moneda === "USD" ? "USD" : "$"} ${valor}`;
}

export async function listarRecibos(): Promise<Recibo[]> {
  const { data, error } = await supabase
    .from("recibos")
    .select("*")
    .order("numero", { ascending: false });

  if (error) {
    throw new Error(
      `No se pudieron cargar los recibos: ${error.message}`
    );
  }

  return (data ?? []) as Recibo[];
}

export async function obtenerRecibo(id: number): Promise<Recibo> {
  const { data, error } = await supabase
    .from("recibos")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !data) {
    throw new Error(
      error?.message ?? "No se encontro el recibo."
    );
  }

  return data as Recibo;
}

export async function crearRecibo(
  formulario: ReciboFormulario
): Promise<Recibo> {
  if (!formulario.nombre_cliente.trim()) {
    throw new Error("Debe indicar el nombre del cliente.");
  }

  if (!formulario.detalle_pagos.length) {
    throw new Error("Debe ingresar al menos una forma de pago.");
  }

  let totalCentavos = 0;

  const pagos = formulario.detalle_pagos.map((pago) => {
    if (!pago.forma.trim()) {
      throw new Error("Debe indicar la forma de cada pago.");
    }

    const centavos = Math.round(pago.importe * 100);

    if (
      !Number.isFinite(pago.importe) ||
      !Number.isSafeInteger(centavos) ||
      centavos <= 0 ||
      Math.abs(pago.importe * 100 - centavos) > 0.000001
    ) {
      throw new Error("Cada pago debe tener un importe positivo con hasta dos decimales.");
    }

    totalCentavos += centavos;

    return {
      forma: pago.forma.trim(),
      importe: centavos / 100,
      detalle: pago.detalle?.trim() || null,
    };
  });

  if (!Number.isSafeInteger(totalCentavos)) {
    throw new Error("El importe total supera el limite permitido.");
  }

  const importeTotal = totalCentavos / 100;

  const resumenPagos = Array.from(
    new Set(pagos.map((pago) => pago.forma))
  ).join(" + ");

  if (!formulario.concepto.trim()) {
    throw new Error("Debe indicar el concepto del recibo.");
  }

  if (!formulario.fecha) {
    throw new Error("Debe indicar la fecha del recibo.");
  }

  const datos = {
    marca: formulario.marca,
    fecha: formulario.fecha,
    cliente_id: formulario.cliente_id,
    operacion_id: formulario.operacion_id,
    nombre_cliente: formulario.nombre_cliente.trim(),
    documento_cliente: formulario.documento_cliente?.trim() || null,
    direccion: formulario.direccion?.trim() || null,
    ciudad: formulario.ciudad?.trim() || null,
    provincia: formulario.provincia?.trim() || null,
    moneda: formulario.moneda,
    importe: importeTotal,
    forma_pago: resumenPagos,
    detalle_pagos: pagos,
    concepto: formulario.concepto.trim(),
    observaciones: formulario.observaciones?.trim() || null,
  };

  const { data, error } = await supabase
    .from("recibos")
    .insert(datos)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(
      error?.message ?? "No se pudo emitir el recibo."
    );
  }

  return data as Recibo;
}

export async function anularRecibo(
  id: number,
  motivo: string
): Promise<void> {
  if (!motivo.trim()) {
    throw new Error("Debe indicar el motivo de anulacion.");
  }

  const { error } = await supabase.rpc("anular_recibo", {
    p_recibo_id: id,
    p_motivo: motivo.trim(),
  });

  if (error) {
    throw new Error(
      `No se pudo anular el recibo: ${error.message}`
    );
  }
}
