"use client";

import { usePermisosAdmin } from "@/componentes/admin/PermisosAdminContext";

import { useEffect, useState, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { obtenerRecibo, anularRecibo, formatearNumeroRecibo, formatearImporteRecibo, type Recibo } from "@/lib/service/recibos";

export default function ReciboDetallePage() {
  const { esAdministrador } = usePermisosAdmin();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [recibo, setRecibo] = useState<Recibo | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [mostrarAnulacion, setMostrarAnulacion] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const bloqueo = useRef(false);

  useEffect(() => {
    let vigente = true;
    setCargando(true); setRecibo(null); setError(""); setMostrarAnulacion(false); setMotivo("");
    if (!Number.isSafeInteger(id) || id <= 0) {
      setError("Número de recibo inválido."); setCargando(false);
      return;
    }
    obtenerRecibo(id).then(r => { if (vigente) setRecibo(r); })
      .catch(e => { if (vigente) setError(e.message); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [id]);

  async function confirmarAnulacion() {
    if (!esAdministrador || !recibo || recibo.estado !== "emitido" || bloqueo.current) return;
    if (!motivo.trim()) { setError("Ingrese el motivo de anulación."); return; }
    if (!window.confirm("¿Anular definitivamente este recibo? Su número e historial se conservarán.")) return;
    bloqueo.current = true; setGuardando(true); setError("");
    try {
      await anularRecibo(recibo.id, motivo);
      setMostrarAnulacion(false);
      setRecibo(null);
      setRecibo(await obtenerRecibo(recibo.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la consulta o anulación. Actualice la página antes de reintentar.");
    } finally { bloqueo.current = false; setGuardando(false); }
  }

  const tarjeta = { background: "#fff", border: "1px solid #e5e5e5", borderRadius: 12, padding: 22, marginBottom: 18 };
  const boton = { padding: "10px 16px", borderRadius: 8, border: "1px solid #ddd", background: "#fff", color: "#222", cursor: "pointer", textDecoration: "none" };
  return <div style={{ padding: 28, maxWidth: 1050, color: "#222" }}>
    <Link href="/admin/recibos" style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#666", textDecoration: "none" }}><ArrowLeft size={18}/> Volver a Recibos</Link>
    {cargando && <p>Cargando recibo...</p>}
    {error && <p role="alert" style={{ padding: 14, color: "#b91c1c", background: "#fff0f0" }}>{error}</p>}
    {recibo && <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, margin: "20px 0" }}>
        <div><h1 style={{ margin: 0 }}>Recibo N.º {formatearNumeroRecibo(recibo.numero)}</h1><p>{recibo.marca === "motocars" ? "MotoCars" : "RVM Patagonia / JAWA Patagonia"} · {recibo.fecha.split("-").reverse().join("/")}</p></div>
        <strong style={{ color: recibo.estado === "emitido" ? "#237a39" : "#b91c1c" }}>{recibo.estado.toUpperCase()}</strong>
      </div>
      {recibo.estado === "anulado" && <section style={{ ...tarjeta, background: "#fff0f0", color: "#b91c1c" }}><strong>Recibo anulado</strong><p style={{ whiteSpace: "pre-wrap" }}>{recibo.motivo_anulacion}</p>{recibo.anulado_at && <p>{new Date(recibo.anulado_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Salta" })}</p>}</section>}
      <section style={tarjeta}>
        <h2 style={{ fontSize: 18, marginTop: 0 }}>Datos del cliente</h2>
        <strong>{recibo.nombre_cliente}</strong>
        <p>DNI / CUIT: {recibo.documento_cliente || "—"}</p>
        <p>Domicilio: {[recibo.direccion, recibo.ciudad, recibo.provincia].filter(Boolean).join(", ") || "—"}</p>
        {recibo.operacion_id && <p>Operación vinculada: <Link href={"/admin/operaciones/" + recibo.operacion_id}>Ver operación</Link></p>}
      </section>
      <section style={tarjeta}>
        <h2 style={{ fontSize: 18, marginTop: 0 }}>Detalle del pago</h2>
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr style={{ textAlign: "left", background: "#f7f7f7" }}><th style={{ padding: 12 }}>Medio de pago</th><th style={{ padding: 12 }}>Referencia</th><th style={{ padding: 12, textAlign: "right" }}>Importe</th></tr></thead>
          <tbody>{(recibo.detalle_pagos.length ? recibo.detalle_pagos : [{ forma: recibo.forma_pago, importe: recibo.importe, detalle: null }]).map((p, i) => <tr key={i} style={{ borderBottom: "1px solid #eee" }}><td style={{ padding: 12 }}>{p.forma}</td><td style={{ padding: 12, overflowWrap: "anywhere" }}>{p.detalle || "—"}</td><td style={{ padding: 12, textAlign: "right", whiteSpace: "nowrap" }}>{formatearImporteRecibo(p.importe, recibo.moneda)}</td></tr>)}</tbody>
        </table></div>
        <p style={{ textAlign: "right", fontSize: 24, fontWeight: 700 }}>Total: {formatearImporteRecibo(recibo.importe, recibo.moneda)}</p>
      </section>
      <section style={tarjeta}><h2 style={{ fontSize: 18, marginTop: 0 }}>Concepto</h2><p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{recibo.concepto}</p>{recibo.observaciones && <><h3 style={{ fontSize: 15 }}>Observaciones</h3><p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{recibo.observaciones}</p></>}</section>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <Link href={"/admin/recibos/" + recibo.id + "/imprimir"} style={{ ...boton, display: "inline-flex", alignItems: "center", gap: 8 }}><Printer size={16}/> Imprimir / Guardar PDF</Link>
        {esAdministrador && recibo.estado === "emitido" && <button type="button" disabled={guardando} onClick={() => setMostrarAnulacion(true)} style={{ ...boton, color: "#b91c1c" }}>Anular recibo</button>}
      </div>
      {mostrarAnulacion && recibo.estado === "emitido" && <section style={{ ...tarjeta, marginTop: 18 }}><h2 style={{ fontSize: 18 }}>Anulación definitiva</h2><p>El recibo conservará su número y no podrá reactivarse.</p><label>Motivo obligatorio<textarea disabled={guardando} value={motivo} onChange={e => setMotivo(e.target.value)} style={{ display: "block", width: "100%", minHeight: 90, boxSizing: "border-box", margin: "8px 0 16px", padding: 12 }}/></label><div style={{ display: "flex", gap: 12 }}><button disabled={guardando} onClick={() => setMostrarAnulacion(false)} style={boton}>Cancelar</button><button disabled={guardando || !motivo.trim()} onClick={confirmarAnulacion} style={{ ...boton, background: "#b91c1c", color: "#fff" }}>{guardando ? "Anulando..." : "Confirmar anulación"}</button></div></section>}
    </>}
  </div>;
}

