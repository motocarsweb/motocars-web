import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { listarClientes, type Cliente } from "@/lib/service/clientes";
import type { Operacion } from "@/lib/service/operaciones";
import {
  garanteDesdeCliente,
  garanteVacio,
  textoGestoriaHabitual,
  type DatosBoletoVenta as Datos,
  type ModeloBoletoVenta,
} from "@/lib/service/datos-boleto-venta";

const campo = "mt-1 w-full rounded-lg border px-3 py-2 text-sm";
const normalizar = (valor: string) => valor.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();

export default function DatosBoletoVenta({
  operacion,
  comprador,
  modelo,
  onSaved,
}: {
  operacion: Operacion;
  comprador: Cliente;
  modelo: ModeloBoletoVenta;
  onSaved: (datos: Datos | null) => void;
}) {
  const habitual = textoGestoriaHabitual(modelo, operacion.inscripcion_a_cargo_de);
  const [incluirGarante, setIncluirGarante] = useState(Boolean(operacion.datos_boleto_venta?.garante));
  const [garante, setGarante] = useState(() => operacion.datos_boleto_venta?.garante ?? garanteVacio());
  const [gestoria, setGestoria] = useState(operacion.datos_boleto_venta?.clausula_gestoria ?? habitual);
  const [clientes, setClientes] = useState<Cliente[] | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [cargandoClientes, setCargandoClientes] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const candidatos = (clientes ?? []).filter((cliente) => {
    const datos = garanteDesdeCliente(cliente);
    const filtro = busqueda.trim().toLowerCase();
    return cliente.id !== comprador.id
      && (!filtro || [datos.nombre, datos.documento].some((valor) => valor.toLowerCase().includes(filtro)));
  });

  async function cargarClientes() {
    if (clientes !== null || cargandoClientes) return;
    setCargandoClientes(true);
    setError("");
    try {
      setClientes(await listarClientes());
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar los clientes.");
    } finally {
      setCargandoClientes(false);
    }
  }

  async function guardar() {
    if (guardando || operacion.estado === "cancelada") return;
    setError("");
    setMensaje("");
    const nombre = garante.nombre.trim();
    const documento = garante.documento.trim();
    const documentoNormalizado = normalizar(documento);
    if (incluirGarante && (!nombre || !documentoNormalizado || !garante.domicilio.trim())) {
      setError("Completá nombre, DNI/CUIT y domicilio del garante.");
      return;
    }
    if (incluirGarante && (
      garante.cliente_id === comprador.id ||
      [comprador.dni, comprador.cuit].some((valor) => valor && normalizar(valor) === documentoNormalizado)
    )) {
      setError("El garante debe ser una persona distinta del comprador.");
      return;
    }
    const nuevaGestoria = gestoria.trim();
    const datos: Datos = {
      garante: incluirGarante ? {
        ...garante,
        nombre,
        documento,
        domicilio: garante.domicilio.trim(),
        clausula: garante.clausula.trim(),
      } : null,
      clausula_gestoria: nuevaGestoria && nuevaGestoria !== habitual ? nuevaGestoria : null,
    };
    const valor = datos.garante || datos.clausula_gestoria ? datos : null;
    if (["boleto_firmado", "entregada", "finalizada"].includes(operacion.estado)
      && !window.confirm("Esta operación ya fue confirmada. Los cambios afectarán las próximas impresiones del boleto, no las copias ya firmadas. ¿Guardar los cambios?")) return;
    setGuardando(true);
    try {
      const { data, error: errorGuardar } = await supabase
        .from("operaciones")
        .update({ datos_boleto_venta: valor })
        .eq("id", operacion.id)
        .eq("tipo_operacion", "venta")
        .eq("estado", operacion.estado)
        .select("id")
        .single();
      if (errorGuardar || !data) throw new Error(errorGuardar?.message ?? "No se actualizó la operación.");
      onSaved(valor);
      setMensaje("Datos del boleto guardados. Ya podés volver a imprimirlo.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron guardar los datos del boleto.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="rounded-xl border bg-white p-5">
      <h2 className="text-lg font-semibold">Datos del boleto de venta</h2>
      <p className="mt-1 text-sm text-gray-600">Se guardan en esta operación y se incluyen al imprimir el boleto.</p>
      {!Object.prototype.hasOwnProperty.call(operacion, "datos_boleto_venta") ? (
        <p className="mt-3 text-sm text-amber-700">Esta mejora estará disponible cuando se actualice la base de datos.</p>
      ) : (
        <fieldset disabled={guardando || operacion.estado === "cancelada"} className="mt-4 space-y-4">
          <label className="flex items-center gap-2 font-medium">
            <input type="checkbox" checked={incluirGarante} onChange={(e) => {
              setIncluirGarante(e.target.checked);
              setMensaje("");
            }} />
            Incluir garante (segundo firmante)
          </label>
          {incluirGarante && (
            <div className="space-y-3 rounded-lg border p-3">
              <button type="button" onClick={cargarClientes} disabled={cargandoClientes} className="rounded-lg border px-3 py-2 text-sm">
                {cargandoClientes ? "Cargando clientes..." : "Buscar garante en Clientes"}
              </button>
              {clientes !== null && (
                <div className="space-y-2">
                  <input aria-label="Buscar cliente por nombre o documento" className={campo} placeholder="Buscar por nombre o DNI/CUIT" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
                  <select aria-label="Seleccionar garante" className={campo} value="" onChange={(e) => {
                    const elegido = clientes.find((cliente) => cliente.id === Number(e.target.value));
                    if (elegido) {
                      setGarante((anterior) => ({ ...garanteDesdeCliente(elegido), clausula: anterior.clausula }));
                      setMensaje("");
                    }
                  }}>
                    <option value="">Seleccionar cliente ({candidatos.length})</option>
                    {candidatos.map((cliente) => {
                      const datos = garanteDesdeCliente(cliente);
                      return <option key={cliente.id} value={cliente.id}>{datos.nombre} — {datos.documento || "Sin documento"}</option>;
                    })}
                  </select>
                </div>
              )}
              <div className="grid gap-3 md:grid-cols-2">
                <label className="text-sm font-medium">Nombre y apellido / razón social
                  <input className={campo} maxLength={120} value={garante.nombre} onChange={(e) => { setGarante((g) => ({ ...g, cliente_id: null, nombre: e.target.value })); setMensaje(""); }} />
                </label>
                <label className="text-sm font-medium">DNI/CUIT
                  <input className={campo} maxLength={25} value={garante.documento} onChange={(e) => { setGarante((g) => ({ ...g, cliente_id: null, documento: e.target.value })); setMensaje(""); }} />
                </label>
                <label className="text-sm font-medium md:col-span-2">Domicilio
                  <input className={campo} maxLength={180} value={garante.domicilio} onChange={(e) => { setGarante((g) => ({ ...g, domicilio: e.target.value })); setMensaje(""); }} />
                </label>
              </div>
              <label className="block text-sm font-medium">Cláusula del garante (opcional)
                <textarea className={campo} rows={3} maxLength={600} value={garante.clausula} onChange={(e) => { setGarante((g) => ({ ...g, clausula: e.target.value })); setMensaje(""); }} placeholder="Detallar las obligaciones garantizadas y las condiciones acordadas." />
              </label>
              <p className="text-xs text-gray-600">Verificá el alcance de la garantía antes de firmar. Los datos del garante quedan guardados en el boleto, sin modificar su ficha de cliente. Se copiarán a un nuevo crédito automático; si el crédito ya existe, revisá su garante por separado.</p>
            </div>
          )}
          <label className="block text-sm font-medium">
            {modelo === "moto" ? "Condiciones de gestoría" : "Cláusula de gestoría"}
            <textarea className={campo} rows={4} maxLength={900} value={gestoria} onChange={(e) => { setGestoria(e.target.value); setMensaje(""); }} placeholder={modelo === "moto" ? "Añadir las condiciones acordadas de gestoría." : "Si queda vacío se imprime el texto habitual."} />
          </label>
          {modelo === "usado" && <p className="text-xs text-gray-600">Si personalizás la cláusula, el boleto remitirá a esas condiciones en lugar de afirmar que la transferencia ya se inició.</p>}
          <p className="text-xs text-gray-600">Los importes de gestoría siguen siendo los registrados en la operación.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={guardar} className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{guardando ? "Guardando..." : "Guardar datos del boleto"}</button>
            <button type="button" onClick={() => { setGestoria(habitual); setMensaje(""); }} className="rounded-lg border px-4 py-2 text-sm">Restablecer texto habitual</button>
          </div>
        </fieldset>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {mensaje && <p role="status" className="mt-2 text-sm text-green-700">{mensaje}</p>}
    </section>
  );
}
