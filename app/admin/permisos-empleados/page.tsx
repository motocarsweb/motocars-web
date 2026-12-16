"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { MODULOS_EMPLEADOS, modulosValidos, type ModuloEmpleado } from "@/lib/permisos-admin";
import { usePermisosAdmin } from "@/componentes/admin/PermisosAdminContext";

type Empleado = { user_id: string; nombre: string | null; codigo_referido: string | null; activo: boolean; modulos: ModuloEmpleado[] };

export default function PermisosEmpleadosPage() {
  const { esAdministrador } = usePermisosAdmin();
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [seleccion, setSeleccion] = useState("");
  const [modulos, setModulos] = useState<ModuloEmpleado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    if (!esAdministrador) return;
    let vigente = true;
    async function cargar() {
      const [usuarios, permisos] = await Promise.all([
        supabase.from("usuarios_permisos").select("user_id,nombre,codigo_referido,activo").eq("rol", "vendedor").order("nombre"),
        supabase.from("usuarios_modulos").select("user_id,modulos"),
      ]);
      if (!vigente) return;
      if (usuarios.error || permisos.error) {
        setError("No se pudieron consultar los permisos. Verificá que la migración esté aplicada.");
      } else {
        setEmpleados((usuarios.data ?? []).map(u => ({
          ...u, modulos: modulosValidos(permisos.data?.find(p => p.user_id === u.user_id)?.modulos),
        })));
      }
      setCargando(false);
    }
    void cargar();
    return () => { vigente = false; };
  }, [esAdministrador]);

  function elegir(id: string) {
    setSeleccion(id);
    setModulos(empleados.find(e => e.user_id === id)?.modulos ?? []);
    setError("");
    setMensaje("");
  }

  async function guardar() {
    if (!esAdministrador || !seleccion || guardando) return;
    setGuardando(true); setError(""); setMensaje("");
    try {
      const { data, error } = await supabase.from("usuarios_modulos")
        .upsert({ user_id: seleccion, modulos }, { onConflict: "user_id" }).select("modulos").single();
      if (error || !data) throw new Error(error?.message || "No se confirmaron los cambios.");
      const guardados = modulosValidos(data.modulos);
      setEmpleados(prev => prev.map(e => e.user_id === seleccion ? { ...e, modulos: guardados } : e));
      setMensaje("Permisos guardados correctamente.");
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudieron guardar los permisos."); }
    finally { setGuardando(false); }
  }

  if (!esAdministrador) return null;
  const empleado = empleados.find(e => e.user_id === seleccion);
  const completos = ["vehiculos", "clientes", "operaciones"].every(m => modulos.includes(m as ModuloEmpleado));
  return (
    <section className="mx-auto grid max-w-3xl gap-5">
      <header>
        <h1 className="text-2xl font-bold">Permisos empleados</h1>
        <p className="text-gray-600">Elegí qué módulos puede utilizar cada vendedor sin convertirlo en administrador.</p>
      </header>
      {cargando ? <p role="status">Cargando empleados...</p> : (
        <div className="grid gap-5 rounded-xl border bg-white p-6">
          <label className="grid gap-2 font-medium">
            Empleado
            <select value={seleccion} disabled={guardando} onChange={e => elegir(e.target.value)} className="rounded-lg border p-3">
              <option value="">Seleccionar empleado</option>
              {empleados.map(e => <option value={e.user_id} key={e.user_id}>{e.nombre || e.codigo_referido || "Vendedor"} ({e.codigo_referido || "sin código"}){!e.activo ? " — Inactivo" : ""}</option>)}
            </select>
          </label>
          {empleado && <>
            {!empleado.activo && <p className="text-amber-700">El empleado está inactivo. Los permisos no le darán acceso hasta que se reactive su cuenta.</p>}
            <fieldset className="grid gap-3" disabled={guardando}>
              <legend className="mb-3 font-semibold">Módulos autorizados</legend>
              {MODULOS_EMPLEADOS.map(m => <label key={m.id} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3">
                <input type="checkbox" checked={modulos.includes(m.id)} onChange={e => { setModulos(prev => e.target.checked ? [...prev, m.id] : prev.filter(id => id !== m.id)); setMensaje(""); }} />
                {m.label}
              </label>)}
            </fieldset>
            <p className="text-sm text-gray-600">Los permisos permiten consultar, crear y editar según el módulo, y emitir documentos. Las anulaciones, eliminaciones, catálogos y créditos quedan reservados al administrador. Referidos y Red Comercial conservan sus accesos habituales.</p>
            {!completos && modulos.some(m => ["operaciones","presupuestos","recibos"].includes(m)) && <p className="text-sm text-amber-700">Algunos formularios necesitan consultar vehículos, clientes u operaciones. Si no autorizás esos módulos, las funciones que dependen de ellos pueden quedar limitadas.</p>}
            <button type="button" onClick={guardar} disabled={guardando} className="justify-self-start rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50">{guardando ? "Guardando..." : "Guardar permisos"}</button>
          </>}
        </div>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {mensaje && <p role="status" className="text-green-700">{mensaje}</p>}
    </section>
  );
}
