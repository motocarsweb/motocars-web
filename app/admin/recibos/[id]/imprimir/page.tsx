"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import MotoCarsDocumentoLayout from "@/componentes/documentos/MotoCarsDocumentoLayout";
import { obtenerRecibo, formatearNumeroRecibo, formatearImporteRecibo, type Recibo } from "@/lib/service/recibos";
import { importeEnLetras } from "@/lib/utils/numero-a-letras";

type Copia = "original" | "duplicado" | "ambos";

function Ejemplar({ r, copia }: { r: Recibo; copia: string }) {
  const pagos = r.detalle_pagos.length ? r.detalle_pagos : [{ forma: r.forma_pago, importe: r.importe, detalle: null }];
  const letras = importeEnLetras(r.importe, r.moneda);
  return <div className="recibo-ejemplar">
    <MotoCarsDocumentoLayout titulo="Recibo de dinero" numero={formatearNumeroRecibo(r.numero)} fecha={r.fecha.split("-").reverse().join("/")} marca={r.marca}>
      <div className="recibo-cuerpo">
        <div className="recibo-tipo">{copia}</div>
        {r.estado === "anulado" && <div className="recibo-anulado"><strong>ANULADO — SIN VALIDEZ</strong><div>{r.motivo_anulacion}</div></div>}
        <div className="recibo-total"><span>Importe recibido</span><strong>{formatearImporteRecibo(r.importe, r.moneda)}</strong></div>
        <p>Recibimos de <strong>{r.nombre_cliente}</strong>{r.documento_cliente && <> — DNI / CUIT: {r.documento_cliente}</>}.</p>
        {[r.direccion, r.ciudad, r.provincia].some(Boolean) && <p>Domicilio: {[r.direccion, r.ciudad, r.provincia].filter(Boolean).join(", ")}</p>}
        <p>La suma de <strong>{letras}</strong>.</p>
        <h2>Concepto</h2><p className="recibo-texto">{r.concepto}</p>
        {r.operacion_id !== null && <p>Operación vinculada (ID): {r.operacion_id}</p>}
        <h2>Detalle del pago</h2>
        <table><thead><tr><th>Medio de pago</th><th>Referencia</th><th>Importe</th></tr></thead><tbody>{pagos.map((p,i) => <tr key={i}><td>{p.forma}</td><td>{p.detalle || "—"}</td><td>{formatearImporteRecibo(p.importe,r.moneda)}</td></tr>)}</tbody></table>
        {r.observaciones && <><h2>Observaciones</h2><p className="recibo-texto">{r.observaciones}</p></>}
        <div className="recibo-firma">
          {r.marca === "motos" && <div className="recibo-logos"><img src="/logos/rvm-patagonia-boleto.png" alt="RVM Patagonia"/><img src="/logos/jawa-patagonia-boleto.png" alt="JAWA Patagonia"/></div>}
          <div className="recibo-linea-firma">Firma, aclaración y sello de quien recibe</div>
        </div>
      </div>
    </MotoCarsDocumentoLayout>
  </div>;
}

export default function ImprimirReciboPage() {
  const params = useParams<{id:string}>();
  const id = Number(params.id);
  const [r,setR] = useState<Recibo|null>(null);
  const [error,setError] = useState("");
  const [copia,setCopia] = useState<Copia>("original");
  useEffect(() => {
    let vigente = true;
    setR(null); setError("");
    if (!Number.isSafeInteger(id) || id <= 0) { setError("Recibo inválido."); return; }
    obtenerRecibo(id).then(d => { if(vigente) setR(d); }).catch(e => { if(vigente) setError(e.message); });
    return () => { vigente = false; };
  },[id]);
  const convertible = r && Number.isFinite(r.importe) && r.importe > 0 && r.importe < 1_000_000_000_000;
  return <div className="recibo-impresion">
    <div className="no-imprimir recibo-controles">
      <Link href={"/admin/recibos/"+id}>Volver al recibo</Link>
      <label>Ejemplar <select value={copia} onChange={e=>setCopia(e.target.value as Copia)}><option value="original">Original</option><option value="duplicado">Duplicado</option><option value="ambos">Ambos (2 hojas)</option></select></label>
      <button disabled={!convertible} onClick={()=>window.print()}>Imprimir / Guardar PDF</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!r && !error && <p>Cargando recibo...</p>}
    {r && !convertible && <p role="alert">El importe excede el rango admitido para su conversión a letras. No se puede imprimir.</p>}
    {r && convertible && <>
      {copia !== "duplicado" && <Ejemplar r={r} copia="ORIGINAL"/>}
      {copia !== "original" && <Ejemplar r={r} copia="DUPLICADO"/>}
    </>}
    <style jsx global>{`
      .recibo-controles { display:flex; gap:18px; flex-wrap:wrap; align-items:center; padding:20px; }
      .recibo-controles select,.recibo-controles button { padding:9px 14px; border:1px solid #ccc; border-radius:6px; background:white; color:#222; }
      .recibo-cuerpo { font-size:13px; line-height:1.5; overflow-wrap:anywhere; }
      .recibo-cuerpo p { margin:12px 0; }
      .recibo-tipo { text-align:right; font-size:12px; font-weight:700; letter-spacing:2px; margin:14px 0; }
      .recibo-total { border:1px solid #bbb; padding:14px; display:flex; align-items:center; justify-content:space-between; gap:12px; }
      .recibo-total strong { font-size:24px; white-space:nowrap; }
      .recibo-cuerpo h2 { font-size:13px; text-transform:uppercase; border-bottom:1px solid #bbb; margin:24px 0 8px; }
      .recibo-texto { white-space:pre-wrap; }
      .recibo-cuerpo table { width:100%; border-collapse:collapse; table-layout:fixed; }
      .recibo-cuerpo th,.recibo-cuerpo td { text-align:left; padding:8px; border-bottom:1px solid #ddd; }
      .recibo-cuerpo th:last-child,.recibo-cuerpo td:last-child { text-align:right; }
      .recibo-cuerpo th { background:#f4f4f4; }
      .recibo-firma { margin-top:65px; display:flex; align-items:flex-end; justify-content:flex-end; gap:24px; break-inside:avoid; }
      .recibo-linea-firma { border-top:1px solid #222; width:78mm; padding-top:7px; text-align:center; font-size:11px; }
      .recibo-logos { display:flex; gap:12px; margin-right:auto; align-items:center; }
      .recibo-logos img { width:30mm; max-height:18mm; object-fit:contain; }
      .recibo-anulado { border:2px solid #b91c1c; color:#b91c1c; text-align:center; padding:12px; }
      @media print {
        .admin-layout,.admin-content,.admin-main { height:auto !important; max-height:none !important; overflow:visible !important; }
        .recibo-ejemplar + .recibo-ejemplar { break-before:page; page-break-before:always; }
        .recibo-ejemplar .documento-motocars { min-height:296mm; overflow:visible; }
        .recibo-cuerpo tr { break-inside:avoid; }
      }
    `}</style>
  </div>;
}
