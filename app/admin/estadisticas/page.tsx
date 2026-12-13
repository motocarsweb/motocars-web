"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Metrica = { fecha: string; evento: string; unidad: string; cantidad: number };
type Unidad = { id: number; marca: string; modelo: string; version: string | null; anio: number | null };
type Referido = { codigo_referido: string; visitas: number; clics_whatsapp: number };
const hoy = () => new Intl.DateTimeFormat("en-CA", {timeZone:"America/Argentina/Buenos_Aires",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
function desplazar(fecha: string, dias: number) {
  const d = new Date(fecha + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate()+dias);
  return d.toISOString().slice(0,10);
}
const numero = (n: number) => n.toLocaleString("es-AR");
const panel = {background:"#fff",borderRadius:12,padding:20,border:"1px solid #e5e7eb"};
export default function EstadisticasPage() {
  const [fin,setFin] = useState(hoy);
  const [inicio,setInicio] = useState(() => desplazar(hoy(),-29));
  const [periodo,setPeriodo] = useState("30");
  const [tipo,setTipo] = useState("todos");
  const [orden,setOrden] = useState<"vistas"|"clics">("clics");
  const [metricas,setMetricas] = useState<Metrica[]>([]);
  const [unidades,setUnidades] = useState<Unidad[]>([]);
  const [referidos,setReferidos] = useState<Referido[]>([]);
  const [creditos,setCreditos] = useState(0);
  const [ventas,setVentas] = useState(0);
  const [estado,setEstado] = useState("Cargando...");
  useEffect(() => {
    let vigente = true;
    async function cargar() {
      setEstado("Cargando...");
      if (!inicio || !fin || inicio > fin || fin > desplazar(inicio,365)) {setEstado("Seleccioná un período válido de hasta 366 días.");return;}
      try {
        const {data:auth} = await supabase.auth.getUser();
        if (!auth.user) throw new Error("Iniciá sesión.");
        const {data:perfil,error:ep} = await supabase.from("usuarios_permisos").select("rol,activo").eq("user_id",auth.user.id).maybeSingle();
        if(ep || !perfil?.activo || perfil.rol !== "administrador") throw new Error("Acceso restringido a administradores.");
        const filas:Metrica[] = [];
        for(let offset=0;;offset+=500){
          const {data,error}=await supabase.from("metricas_comerciales_diarias").select("fecha,evento,unidad,cantidad").gte("fecha",inicio).lte("fecha",fin).order("fecha").order("evento").order("unidad").range(offset,offset+499);
          if(error) throw error;
          if(!vigente)return;
          filas.push(...(data??[]));
          if((data??[]).length<500)break;
        }
        const ids=[...new Set(filas.filter(f=>f.unidad!=="general").map(f=>Number(f.unidad.split(":")[1])).filter(Number.isSafeInteger))];
        const nombres:Unidad[]=[];
        for(let i=0;i<ids.length;i+=100){
          const {data,error}=await supabase.from("vehiculos").select("id,marca,modelo,version,anio").in("id",ids.slice(i,i+100));
          if(error)throw error;
          nombres.push(...(data??[]));
        }
        const desde=inicio+"T00:00:00-03:00", hasta=desplazar(fin,1)+"T00:00:00-03:00";
        const [c,v]=await Promise.all([
          supabase.rpc("contar_solicitudes_credito_estadisticas",{p_desde:desde,p_hasta:hasta}),
          supabase.from("solicitudes_venta_web").select("id",{count:"exact",head:true}).gte("fecha_solicitud",desde).lt("fecha_solicitud",hasta)
        ]);
        if(c.error)throw new Error("Solicitudes de crédito: "+(c.error.message||c.error.code||"Error de acceso"));
        if(v.error)throw new Error("Solicitudes de venta: "+(v.error.message||v.error.code||"Error de acceso"));
        const refs:Referido[]=[];
        for(let offset=0;;offset+=500){
          const {data,error}=await supabase.from("referidos_metricas_diarias").select("codigo_referido,visitas,clics_whatsapp").gte("fecha",inicio).lte("fecha",fin).order("fecha").order("codigo_referido").range(offset,offset+499);
          if(error)throw error;
          refs.push(...(data??[]));
          if((data??[]).length<500)break;
        }
        if(!vigente)return;
        setMetricas(filas);setUnidades(nombres);setReferidos(refs);setCreditos(Number(c.data??0));setVentas(v.count??0);setEstado("");
      } catch(e) {if(vigente)setEstado("No se pudieron cargar las estadísticas: "+(e && typeof e==="object" && "message" in e ? String(e.message):"Error de consulta"));}
    }
    void cargar();return()=>{vigente=false;};
  },[inicio,fin]);
  const visibles=metricas.filter(f=>tipo==="todos"||f.unidad.startsWith(tipo+":"));
  const sumar=(filas:Metrica[],evento:string)=>filas.filter(f=>f.evento===evento).reduce((s,f)=>s+Number(f.cantidad),0);
  const ranking=Array.from(new Set(visibles.filter(f=>f.unidad!=="general").map(f=>f.unidad))).map(clave=>{
    const filas=visibles.filter(f=>f.unidad===clave);
    const u=unidades.find(u=>u.id===Number(clave.split(":")[1]));
    return {clave,nombre:u?[u.marca,u.modelo,u.version,u.anio].filter(Boolean).join(" "):clave,vistas:sumar(filas,"visualizacion"),clics:sumar(filas,"whatsapp")};
  }).sort((a,b)=>b[orden]-a[orden]||b.vistas-a.vistas);
  const dias=Array.from({length:Math.max(0,Math.min(366,Math.round((Date.parse(fin)-Date.parse(inicio))/86400000)+1))},(_,i)=>desplazar(inicio,i)).map(fecha=>({fecha,vistas:sumar(visibles.filter(f=>f.fecha===fecha),"visualizacion"),clics:sumar(visibles.filter(f=>f.fecha===fecha&&f.unidad!=="general"),"whatsapp")}));
  const max=Math.max(1,...dias.map(d=>Math.max(d.vistas,d.clics)));
  const refs=Array.from(new Set(["david","nazareno","alexander","cristian","jorge","german",...referidos.map(r=>r.codigo_referido)])).map(codigo=>({codigo,visitas:referidos.filter(r=>r.codigo_referido===codigo).reduce((s,r)=>s+Number(r.visitas),0),clics:referidos.filter(r=>r.codigo_referido===codigo).reduce((s,r)=>s+Number(r.clics_whatsapp),0)})).sort((a,b)=>b.visitas-a.visitas);
  return <section style={{color:"#111827",minWidth:0,maxWidth:"100%"}}>
    <h1 style={{fontSize:32,marginTop:0}}>Estadísticas comerciales</h1>
    <p style={{color:"#6b7280"}}>Actividad de la web pública de MotoCars. Las vistas no equivalen a visitantes únicos y los clics no confirman mensajes enviados.</p>
    <div style={{...panel,display:"flex",flexWrap:"wrap",gap:16,alignItems:"center",marginBottom:20}}>
      <label>Período <select value={periodo} onChange={e=>{const p=e.target.value;setPeriodo(p);if(p!=="personalizado"){setFin(hoy());setInicio(desplazar(hoy(),1-Number(p)));}}}><option value="1">Hoy</option><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option><option value="personalizado">Personalizado</option></select></label>
      <label>Desde <input type="date" value={inicio} onChange={e=>{setPeriodo("personalizado");setInicio(e.target.value);}}/></label>
      <label>Hasta <input type="date" value={fin} onChange={e=>{setPeriodo("personalizado");setFin(e.target.value);}}/></label>
      <label>Vehículos <select value={tipo} onChange={e=>setTipo(e.target.value)}><option value="todos">Todos</option><option value="auto">Autos</option><option value="moto">Motos</option></select></label>
    </div>
    {estado?<p role="status">{estado}</p>:<>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,155px),1fr))",gap:14,marginBottom:20}}>
        {[["Visualizaciones",sumar(visibles,"visualizacion")],["WhatsApp de vehículos",sumar(visibles.filter(f=>f.unidad!=="general"),"whatsapp")],["WhatsApp general",sumar(metricas.filter(f=>f.unidad==="general"),"whatsapp")],["Solicitudes de crédito (total)",creditos],["Vendé tu auto (total)",ventas]].map(([titulo,n])=><div key={titulo} style={panel}><div style={{color:"#6b7280",fontSize:14}}>{titulo}</div><strong style={{fontSize:30}}>{numero(Number(n))}</strong></div>)}
      </div>
      <div style={{...panel,marginBottom:20}}><h2 style={{fontSize:20,fontWeight:700,marginBottom:12}}>Evolución diaria</h2><p style={{fontSize:13}}>Gris: visualizaciones · Rojo: clics WhatsApp de vehículos</p><div style={{overflowX:"auto"}}><div style={{display:"flex",gap:8,alignItems:"end",minWidth:Math.max(0,dias.length*34),height:180}}>{dias.map(d=><div key={d.fecha} style={{flex:1,textAlign:"center",fontSize:11}} title={d.fecha+": "+d.vistas+" vistas, "+d.clics+" clics"}><div style={{display:"flex",justifyContent:"center",alignItems:"end",gap:3,height:145}}><div style={{background:"#64748b",width:10,height:d.vistas/max*140}}/><div style={{background:"#c71930",width:10,height:d.clics/max*140}}/></div>{d.fecha.slice(8,10)}/{d.fecha.slice(5,7)}</div>)}</div></div>{!dias.length&&<p>Sin actividad registrada.</p>}</div>
      <div style={{...panel,marginBottom:20,overflowX:"auto"}}><h2 style={{fontSize:20,fontWeight:700,marginBottom:12}}>Ranking de vehículos</h2><label>Ordenar por <select value={orden} onChange={e=>setOrden(e.target.value as "vistas"|"clics")}><option value="clics">WhatsApp</option><option value="vistas">Visualizaciones</option></select></label><table style={{width:"100%",textAlign:"left",borderCollapse:"collapse",marginTop:16}}><thead><tr><th style={{width:45}}>Nº</th><th>Vehículo</th><th style={{width:90}}>Tipo</th><th>Vistas</th><th>WhatsApp</th></tr></thead><tbody>{ranking.map((r,i)=><tr key={r.clave} style={{borderBottom:"1px solid #eee"}}><td>{i+1}</td><td style={{padding:"10px 12px 10px 0"}}>{r.nombre}</td><td>{r.clave.startsWith("auto:")?"Auto":"Moto"}</td><td>{numero(r.vistas)}</td><td>{numero(r.clics)}</td></tr>)}</tbody></table>{!ranking.length&&<p>Sin registros.</p>}</div>
      <div style={{...panel,marginBottom:20}}><h2 style={{fontSize:20,fontWeight:700,marginBottom:12}}>Comparativa autos y motos</h2>{["auto","moto"].map(t=><p key={t}><strong>{t==="auto"?"Autos":"Motos"}:</strong> {numero(sumar(metricas.filter(f=>f.unidad.startsWith(t+":")),"visualizacion"))} vistas · {numero(sumar(metricas.filter(f=>f.unidad.startsWith(t+":")),"whatsapp"))} clics</p>)}</div>
      <div style={panel}><h2 style={{fontSize:20,fontWeight:700,marginBottom:12}}>Referidos (total)</h2><table style={{width:"100%",textAlign:"left"}}><thead><tr><th>Referido</th><th>Visitas</th><th>WhatsApp</th></tr></thead><tbody>{refs.map(r=><tr key={r.codigo}><td>{r.codigo}</td><td>{numero(r.visitas)}</td><td>{numero(r.clics)}</td></tr>)}</tbody></table>{!refs.length&&<p>Sin registros.</p>}</div>
    </>}
  </section>;
}
