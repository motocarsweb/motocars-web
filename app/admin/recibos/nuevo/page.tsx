"use client";

import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Trash2, Search } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { listarClientes, type Cliente } from "@/lib/service/clientes";

import {
  crearRecibo,
  formularioReciboInicial,
  formatearImporteRecibo,
  type ReciboFormulario,
  type MarcaRecibo,
  type MonedaRecibo,
} from "@/lib/service/recibos";

type PagoFormulario = {
  forma: string;
  importe: string;
  detalle: string;
};

type OperacionDisponible = {
  id: number;
  numero: string | null;
  tipo_operacion: string;
  estado: string;
};

const formasPago = [
  "Efectivo",
  "Transferencia bancaria",
  "Cheque",
  "Tarjeta de débito",
  "Tarjeta de crédito",
  "Otro",
];
