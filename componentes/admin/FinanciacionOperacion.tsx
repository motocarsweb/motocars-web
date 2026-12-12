"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Cuota = { fecha: string; importe: string };
type Plan = { moneda: "ARS" | "USD"; capital: string; mora: string; observaciones: string; cuotas: Cuota[] };
const inicial = (): Plan => ({ moneda: "ARS", capital: "", mora: "", observaciones: "", cuotas: [] });
const campo = "w-full rounded-lg border px-3 py-2";
function mensual(fecha: string, i: number) {
  const [y,m,d] = fecha.split("-").map(Number);
  const f = new Date(Date.UTC(y,m-1+i,1));
  f.setUTCDate(Math.min(d,new Date(Date.UTC(f.getUTCFullYear(),f.getUTCMonth()+1,0)).getUTCDate()));
  return f.toISOString().slice(0,10);
}
export default function FinanciacionOperacion({ id, estado }: { id: number; estado: string }) {
  const [plan,setPlan] = useState<Plan>(inicial);
  const [cantidad,setCantidad] = useState("1");
  const [importe,setImporte] = useState("");
  const [fecha,setFecha] = useState("");
  const [cargando,setCargando] = useState(true);
  const [guardando,setGuardando] = useState(false);
  const [existe,setExiste] = useState(false);
  const [error,setError] = useState("");
  const [mensaje,setMensaje] = useState("");
  const bloqueado = ["boleto_firmado","entregada","finalizada","cancelada"].includes(estado);
  useEffect(() => {
    let activo = true;
    setCargando(true); setError(""); setMensaje(""); setExiste(false); setPlan(inicial());
    void (async () => {
      const {data,error} = await supabase.from("operaciones_financiacion").select("*").eq("operacion_id",id).maybeSingle();
      if (!activo) return;
      if (error) setError(error.message);
      else if (data) {
        const cuotas: Cuota[] = data.cuotas.map((c: {fecha:string;importe:number}) => ({fecha:c.fecha,importe:String(c.importe)}));
        setPlan({moneda:data.moneda,capital:String(data.capital),mora:data.mora_mensual == null ? "" : String(data.mora_mensual),observaciones:data.observaciones ?? "",cuotas});
        setExiste(true); setCantidad(String(cuotas.length)); setImporte(cuotas[0]?.importe ?? ""); setFecha(cuotas[0]?.fecha ?? "");
      }
      setCargando(false);
    })();
    return () => { activo = false; };
  },[id,estado]);
  const total = plan.cuotas.reduce((s,c)=>s+Math.round(Number(c.importe)*100),0)/100;
  const dinero = (n:number) => n.toLocaleString("es-AR",{style:"currency",currency:plan.moneda});
  function generar() {
    const n = Number(cantidad);
    if (!Number.isInteger(n)||n<1||n>120||!fecha||!Number.isFinite(Number(importe))||Number(importe)<=0) {setError("Completá cantidad, importe y primer vencimiento.");return;}
    if (plan.cuotas.length && !window.confirm("¿Reemplazar el calendario actual?")) return;
    setPlan(p=>({...p,cuotas:Array.from({length:n},(_,i)=>({fecha:mensual(fecha,i),importe}))}));setError("");setMensaje("");
  }
  async function guardar() {
    if (bloqueado||guardando) return;
    const capital=Number(plan.capital), mora=plan.mora.trim()?Number(plan.mora):null;
    if (!Number.isFinite(capital)||capital<=0||!plan.cuotas.length||plan.cuotas.some((c,i)=>!c.fecha||!Number.isFinite(Number(c.importe))||Number(c.importe)<=0||(i>0&&c.fecha<plan.cuotas[i-1].fecha))||(mora!==null&&(!Number.isFinite(mora)||mora<0))) {setError("Verificá capital, mora, importes y orden de vencimientos.");return;}
    setGuardando(true);setError("");setMensaje("");
    try {
      const {error}=await supabase.from("operaciones_financiacion").upsert({operacion_id:id,moneda:plan.moneda,capital,mora_mensual:mora,observaciones:plan.observaciones.trim()||null,cuotas:plan.cuotas.map(c=>({fecha:c.fecha,importe:Number(c.importe)}))});
      if(error) throw error;
      setExiste(true);setMensaje("Financiación interna guardada.");
    } catch(e) {setError((e as Error).message);} finally {setGuardando(false);}
  }
  async function quitar() {
    if(bloqueado||guardando||!window.confirm("¿Quitar la financiación interna de esta operación?"))return;
    setGuardando(true);setError("");setMensaje("");
    try {
      const {error}=await supabase.from("operaciones_financiacion").delete().eq("operacion_id",id);
      if(error)throw error;
      setExiste(false);setPlan(inicial());setMensaje("Financiación eliminada.");
    }catch(e){setError((e as Error).message);}finally{setGuardando(false);}
  }
  return <section className="rounded-xl border bg-white p-5">
    <h2 className="text-lg font-semibold">Financiación propia — Uso interno</h2>
    <p className="mt-1 text-sm text-gray-600">Información privada. No se imprime en el boleto. Guardá el plan antes de confirmar la venta.</p>
    {cargando ? <p>Cargando financiación...</p> : <>
    {bloqueado && !existe ? <p className="mt-3 text-sm">No hay financiación interna registrada.</p> : <fieldset disabled={bloqueado||guardando} className="mt-4 space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <label>Moneda<select className={campo} value={plan.moneda} onChange={e=>setPlan(p=>({...p,moneda:e.target.value as Plan["moneda"]}))}><option>ARS</option><option>USD</option></select></label>
        <label>Capital financiado<input className={campo} type="number" min="0" step="0.01" value={plan.capital} onChange={e=>setPlan(p=>({...p,capital:e.target.value}))}/></label>
        <label>Mora mensual (%)<input className={campo} type="number" min="0" step="0.01" value={plan.mora} onChange={e=>setPlan(p=>({...p,mora:e.target.value}))}/></label>
      </div>
      {!bloqueado && <div className="grid gap-3 md:grid-cols-3">
        <label>Cantidad de cuotas<input className={campo} type="number" min="1" max="120" value={cantidad} onChange={e=>setCantidad(e.target.value)}/></label>
        <label>Importe base<input className={campo} type="number" min="0" step="0.01" value={importe} onChange={e=>setImporte(e.target.value)}/></label>
        <label>Primer vencimiento<input className={campo} type="date" value={fecha} onChange={e=>setFecha(e.target.value)}/></label>
        <button type="button" onClick={generar} className="rounded-lg border px-3 py-2">Generar cuotas mensuales</button>
      </div>}
      {plan.cuotas.length>0 && <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th>Cuota</th><th>Vencimiento</th><th>Importe</th></tr></thead><tbody>{plan.cuotas.map((c,i)=><tr key={i}><td className="p-2 text-center">{i+1}</td><td className="p-1"><input aria-label={"Vencimiento cuota "+(i+1)} className={campo} type="date" value={c.fecha} onChange={e=>setPlan(p=>({...p,cuotas:p.cuotas.map((x,j)=>j===i?{...x,fecha:e.target.value}:x)}))}/></td><td className="p-1"><input aria-label={"Importe cuota "+(i+1)} className={campo} type="number" min="0" step="0.01" value={c.importe} onChange={e=>setPlan(p=>({...p,cuotas:p.cuotas.map((x,j)=>j===i?{...x,importe:e.target.value}:x)}))}/></td></tr>)}</tbody></table></div>}
      <p className="font-semibold">Total documentado: {dinero(total)} · Diferencia sobre capital: {dinero(total-Number(plan.capital))}</p>
      <label className="block">Observaciones internas<textarea className={campo} value={plan.observaciones} onChange={e=>setPlan(p=>({...p,observaciones:e.target.value}))}/></label>
      {!bloqueado && <div className="flex gap-2"><button type="button" onClick={guardar} className="rounded-lg bg-gray-900 px-4 py-2 text-white">Guardar financiación</button>{existe&&<button type="button" onClick={quitar} className="rounded-lg border px-4 py-2 text-red-700">Quitar financiación</button>}</div>}
    </fieldset>}
    {bloqueado&&existe&&<p className="mt-2 text-sm">Plan confirmado. Consultá el módulo Créditos.</p>}
    </>}
    {error&&<p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    {mensaje&&<p role="status" className="mt-2 text-sm text-green-700">{mensaje}</p>}
  </section>;
}
