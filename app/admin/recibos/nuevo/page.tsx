"use client";

import { useEffect, useState, useRef } from "react";
import type { CSSProperties, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { listarClientes, type Cliente } from "@/lib/service/clientes";
import { crearRecibo, formularioReciboInicial, formatearImporteRecibo, type ReciboFormulario, type MarcaRecibo, type MonedaRecibo } from "@/lib/service/recibos";

type Pago = { id: number; forma: string; importe: string; detalle: string };
type Operacion = { id: number; numero: string | null; tipo_operacion: string; estado: string };
const formas = ["Efectivo", "Transferencia bancaria", "Cheque", "Tarjeta de débito", "Tarjeta de crédito", "Otro"];
const campo: CSSProperties = { width: "100%", minHeight: 42, padding: "10px 12px", border: "1px solid #d9d9d9", borderRadius: 8, fontSize: 14, background: "#fff", color: "#222", boxSizing: "border-box" };
const tarjeta: CSSProperties = { background: "#fff", border: "1px solid #e5e5e5", borderRadius: 12, padding: 22, marginBottom: 18 };
const grilla: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 };
const etiqueta: CSSProperties = { display: "block", fontSize: 13, fontWeight: 650, marginBottom: 7 };
const boton: CSSProperties = { ...campo, width: "auto", display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" };
function nombre(c: Cliente) {
  return c.tipo_persona === "juridica" ? c.razon_social || "" : [c.apellido, c.nombre].filter(Boolean).join(", ");
}
function nuevoPago(id: number): Pago { return { id, forma: "Efectivo", importe: "", detalle: "" }; }
function normalizar(s: string) { return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }

export default function NuevoReciboPage() {
  const router = useRouter();
  const [form, setForm] = useState<ReciboFormulario>(formularioReciboInicial);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [operaciones, setOperaciones] = useState<Operacion[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [manual, setManual] = useState(false);
  const [pagos, setPagos] = useState<Pago[]>([nuevoPago(1)]);
  const siguiente = useRef(2);
  const bloqueo = useRef(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [errorClientes, setErrorClientes] = useState("");
  const [errorOperaciones, setErrorOperaciones] = useState("");
  const [cargandoClientes, setCargandoClientes] = useState(true);
  useEffect(() => {
    let vigente = true;
    listarClientes().then(datos => {
      if (vigente) setClientes(datos.filter(c => c.activo));
    }).catch(e => { if (vigente) setErrorClientes(e.message); })
      .finally(() => { if (vigente) setCargandoClientes(false); });
    return () => { vigente = false; };
  }, []);
  useEffect(() => {
    let vigente = true;
    setOperaciones([]);
    setErrorOperaciones("");
    if (form.cliente_id !== null) {
      void (async () => {
        const { data, error } = await supabase.from("operaciones")
          .select("id, numero, tipo_operacion, estado").eq("cliente_id", form.cliente_id)
          .order("id", { ascending: false });
        if (!vigente) return;
        if (error) setErrorOperaciones(error.message);
        else setOperaciones((data ?? []) as Operacion[]);
      })();
    }
    return () => { vigente = false; };
  }, [form.cliente_id]);
  function actualizar<K extends keyof ReciboFormulario>(clave: K, valor: ReciboFormulario[K]) {
    setForm(f => ({ ...f, [clave]: valor }));
  }
  function cambiarModo(valor: boolean) {
    setManual(valor); setBusqueda("");
    setForm(f => ({ ...f, cliente_id: null, operacion_id: null, nombre_cliente: "", documento_cliente: null, direccion: null, ciudad: null, provincia: null }));
  }
  function elegir(c: Cliente) {
    setForm(f => ({ ...f, cliente_id: c.id, operacion_id: null, nombre_cliente: nombre(c), documento_cliente: c.tipo_persona === "juridica" ? c.cuit : c.dni || c.cuit, direccion: c.direccion, ciudad: c.ciudad, provincia: c.provincia }));
    setBusqueda("");
  }
  const filtrados = busqueda.trim() ? clientes.filter(c => normalizar([nombre(c), c.nombre, c.apellido, c.dni, c.cuit].filter(Boolean).join(" ")).includes(normalizar(busqueda.trim()))).slice(0, 15) : [];
  function editarPago(id: number, clave: "forma" | "importe" | "detalle", valor: string) {
    setPagos(ps => ps.map(p => p.id === id ? { ...p, [clave]: valor } : p));
  }
  const total = pagos.reduce((s, p) => s + (Number.isFinite(Number(p.importe)) && Number(p.importe) > 0 ? Math.round(Number(p.importe) * 100) : 0), 0) / 100;
  async function emitir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (bloqueo.current) return;
    setError("");
    if (!manual && !form.cliente_id) { setError("Debe seleccionar un cliente."); return; }
    if (!form.nombre_cliente.trim() || !form.concepto.trim()) { setError("Complete el cliente y el concepto."); return; }
    if (pagos.some(p => !p.importe.trim() || !Number.isFinite(Number(p.importe)) || Number(p.importe) <= 0)) { setError("Todos los pagos deben tener un importe positivo."); return; }
    if (pagos.some(p => p.forma === "Otro" && !p.detalle.trim())) { setError("Especifique el medio de pago."); return; }
    if (!window.confirm("Emitir recibo por " + formatearImporteRecibo(total, form.moneda) + " a nombre de " + form.nombre_cliente + "? Una vez emitido no podrá modificarse.")) return;
    bloqueo.current = true;
    setGuardando(true);
    try {
      await crearRecibo({ ...form, importe: total, detalle_pagos: pagos.map(p => ({ forma: p.forma, importe: Number(p.importe), detalle: p.detalle.trim() || null })) });
      router.push("/admin/recibos");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo emitir el recibo.");
      bloqueo.current = false; setGuardando(false);
    }
  }
  return (
    <div style={{ padding: 28, maxWidth: 1200, color: "#222" }}>
      <Link href="/admin/recibos" style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#666", textDecoration: "none" }}><ArrowLeft size={18}/> Volver a Recibos</Link>
      <h1 style={{ fontSize: 28, marginBottom: 6 }}>Nuevo recibo</h1>
      <p style={{ color: "#777", marginBottom: 24 }}>El número se asignará automáticamente al emitir el recibo.</p>
      <form onSubmit={emitir}>
        <fieldset disabled={guardando} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <section style={tarjeta}>
            <h2 style={{ fontSize: 17, marginTop: 0 }}>Identificación comercial</h2>
            <div style={grilla}>
              <label><span style={etiqueta}>Emitir como</span><select style={campo} value={form.marca} onChange={e => actualizar("marca", e.target.value as MarcaRecibo)}><option value="motocars">MotoCars</option><option value="motos">RVM Patagonia / JAWA Patagonia</option></select></label>
              <label><span style={etiqueta}>Fecha de emisión</span><input style={campo} type="date" required value={form.fecha} onChange={e => actualizar("fecha", e.target.value)}/></label>
            </div>
          </section>
          <section style={tarjeta}>
            <h2 style={{ fontSize: 17, marginTop: 0 }}>Datos del cliente</h2>
            <div style={{ display: "flex", gap: 24, marginBottom: 18, flexWrap: "wrap" }}>
              <label><input type="radio" checked={!manual} onChange={() => cambiarModo(false)}/> Cliente existente</label>
              <label><input type="radio" checked={manual} onChange={() => cambiarModo(true)}/> Carga manual</label>
            </div>
            {!manual && <div style={{ marginBottom: 18 }}>
              <input style={campo} aria-label="Buscar cliente" placeholder="Buscar por apellido, nombre o DNI/CUIT..." value={busqueda} onChange={e => setBusqueda(e.target.value)}/>
              {cargandoClientes && <p>Cargando clientes...</p>}
              {errorClientes && <p role="alert" style={{ color: "#b91c1c" }}>{errorClientes}</p>}
              {busqueda.trim() && <div style={{ maxHeight: 260, overflowY: "auto", border: "1px solid #ddd", borderRadius: 8 }}>
                {filtrados.map(c => <button key={c.id} type="button" onClick={() => elegir(c)} style={{ ...campo, textAlign: "left", cursor: "pointer" }}><strong>{nombre(c)}</strong> — {c.dni || c.cuit}</button>)}
                {!cargandoClientes && !filtrados.length && <p style={{ padding: 12 }}>No se encontraron clientes.</p>}
              </div>}
            </div>}
            <div style={grilla}>
              <label><span style={etiqueta}>Nombre y apellido / Razón social</span><input style={campo} required readOnly={!manual} value={form.nombre_cliente} onChange={e => actualizar("nombre_cliente", e.target.value)}/></label>
              <label><span style={etiqueta}>DNI / CUIT</span><input style={campo} readOnly={!manual} value={form.documento_cliente ?? ""} onChange={e => actualizar("documento_cliente", e.target.value)}/></label>
              <label><span style={etiqueta}>Domicilio</span><input style={campo} value={form.direccion ?? ""} onChange={e => actualizar("direccion", e.target.value)}/></label>
              <label><span style={etiqueta}>Localidad</span><input style={campo} value={form.ciudad ?? ""} onChange={e => actualizar("ciudad", e.target.value)}/></label>
              <label><span style={etiqueta}>Provincia</span><input style={campo} value={form.provincia ?? ""} onChange={e => actualizar("provincia", e.target.value)}/></label>
              <label><span style={etiqueta}>Operación vinculada (opcional)</span><select style={campo} disabled={!form.cliente_id} value={form.operacion_id ?? ""} onChange={e => actualizar("operacion_id", e.target.value ? Number(e.target.value) : null)}><option value="">Sin operación vinculada</option>{operaciones.map(op => <option key={op.id} value={op.id}>{op.numero || "OP " + op.id} - {op.tipo_operacion} - {op.estado}</option>)}</select>{errorOperaciones && <span style={{ color: "#b91c1c" }}>{errorOperaciones}</span>}</label>
            </div>
          </section>
          <section style={tarjeta}>
            <h2 style={{ fontSize: 17, marginTop: 0 }}>Detalle del pago</h2>
            <label style={{ display: "block", maxWidth: 320, marginBottom: 20 }}><span style={etiqueta}>Moneda del recibo</span><select style={campo} value={form.moneda} onChange={e => actualizar("moneda", e.target.value as MonedaRecibo)}><option value="ARS">Pesos argentinos (ARS)</option><option value="USD">Dólares estadounidenses (USD)</option></select></label>
            {pagos.map((p, i) => <div key={p.id} style={{ padding: 16, background: "#fafafa", border: "1px solid #e5e5e5", borderRadius: 8, marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}><strong>Pago {i + 1}</strong>{pagos.length > 1 && <button type="button" aria-label={"Quitar pago " + (i + 1)} onClick={() => setPagos(ps => ps.filter(x => x.id !== p.id))} style={{ border: 0, background: "transparent", color: "#b91c1c", cursor: "pointer" }}><Trash2 size={18}/></button>}</div>
              <div style={grilla}>
                <label><span style={etiqueta}>Medio de pago</span><select style={campo} value={p.forma} onChange={e => editarPago(p.id, "forma", e.target.value)}>{formas.map(f => <option key={f}>{f}</option>)}</select></label>
                <label><span style={etiqueta}>Importe ({form.moneda})</span><input style={campo} type="number" min="0.01" step="0.01" required value={p.importe} onChange={e => editarPago(p.id, "importe", e.target.value)}/></label>
                <label><span style={etiqueta}>Referencia / Detalle</span><input style={campo} required={p.forma === "Otro"} placeholder="Banco, cheque, comprobante..." value={p.detalle} onChange={e => editarPago(p.id, "detalle", e.target.value)}/></label>
              </div>
            </div>)}
            <button type="button" style={boton} onClick={() => { const p = nuevoPago(siguiente.current++); setPagos(ps => [...ps, p]); }}><Plus size={17}/> Agregar forma de pago</button>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 20, background: "#f3f5f4", borderRadius: 8, marginTop: 20, flexWrap: "wrap", gap: 12 }}><strong>Total recibido</strong><strong style={{ fontSize: 26, color: "#237a39" }}>{formatearImporteRecibo(total, form.moneda)}</strong></div>
          </section>
          <section style={tarjeta}>
            <label><span style={etiqueta}>Concepto del recibo</span><textarea style={{ ...campo, minHeight: 95, resize: "vertical" }} required placeholder="Indique el motivo del pago recibido..." value={form.concepto} onChange={e => actualizar("concepto", e.target.value)}/></label>
            <label style={{ display: "block", marginTop: 18 }}><span style={etiqueta}>Observaciones (opcional)</span><textarea style={{ ...campo, minHeight: 75, resize: "vertical" }} value={form.observaciones ?? ""} onChange={e => actualizar("observaciones", e.target.value)}/></label>
          </section>
          {error && <p role="alert" style={{ padding: 16, background: "#fff0f0", color: "#b91c1c" }}>{error}</p>}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
            <Link href="/admin/recibos" style={{ ...boton, textDecoration: "none" }}>Cancelar</Link>
            <button type="submit" disabled={guardando} style={{ padding: "12px 24px", border: 0, borderRadius: 8, background: "var(--mc-red, #c71930)", color: "#fff", fontWeight: 700, cursor: guardando ? "wait" : "pointer" }}>{guardando ? "Emitiendo..." : "Emitir recibo"}</button>
          </div>
        </fieldset>
      </form>
    </div>
  );
}
