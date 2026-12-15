"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import EmptyState from "@/componentes/admin/EmptyState";
import PageHeader from "@/componentes/admin/PageHeader";
import PrimaryButton from "@/componentes/admin/PrimaryButton";

import {
  listarPresupuestos,
  type EstadoPresupuesto,
  type Presupuesto,
} from "@/lib/service/presupuestos";

import {
  obtenerVehiculos,
  type VehiculoSupabase,
} from "@/lib/supabase-vehicles";

function nombreVehiculo(
  vehiculo: VehiculoSupabase | undefined
) {
  if (!vehiculo) {
    return "Vehículo no encontrado";
  }

  return [
    vehiculo.marca,
    vehiculo.modelo,
    vehiculo.version,
    vehiculo.anio,
  ]
    .filter(Boolean)
    .join(" ");
}

function formatearImporte(valor: number) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(valor);
}

function formatearFecha(fecha: string | null) {
  if (!fecha) {
    return "—";
  }

  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${fecha.slice(0, 10)}T00:00:00Z`));
}

function textoEstado(
  estado: EstadoPresupuesto
) {
  switch (estado) {
    case "pendiente":
      return "Pendiente";

    case "contactado":
      return "Contactado";

    case "negociacion":
      return "En negociación";

    case "vendido":
      return "Vendido";

    case "descartado":
      return "Descartado";

    default:
      return estado;
  }
}

export default function PresupuestosPage() {
  const [presupuestos, setPresupuestos] =
    useState<Presupuesto[]>([]);

  const [vehiculos, setVehiculos] =
    useState<VehiculoSupabase[]>([]);

  const [cargando, setCargando] =
    useState(true);

  const [error, setError] =
    useState("");

  const [filtroEstado, setFiltroEstado] =
    useState<"todos" | EstadoPresupuesto>(
      "todos"
    );

  const [creando, setCreando] = useState(false);
  const [busquedaVehiculo, setBusquedaVehiculo] = useState("");
  const [vehiculoSeleccionado, setVehiculoSeleccionado] = useState("");

  useEffect(() => {
    let componenteActivo = true;

    async function cargarDatos() {
      setCargando(true);
      setError("");

      try {
        const [
          presupuestosCargados,
          vehiculosCargados,
        ] = await Promise.all([
          listarPresupuestos(),
          obtenerVehiculos(),
        ]);

        if (!componenteActivo) {
          return;
        }

        setPresupuestos(
          presupuestosCargados
        );

        setVehiculos(
          vehiculosCargados
        );
      } catch (errorDesconocido) {
        if (!componenteActivo) {
          return;
        }

        setError(
          errorDesconocido instanceof Error
            ? errorDesconocido.message
            : "No se pudieron cargar los presupuestos."
        );
      } finally {
        if (componenteActivo) {
          setCargando(false);
        }
      }
    }

    cargarDatos();

    return () => {
      componenteActivo = false;
    };
  }, []);

  const presupuestosFiltrados =
    useMemo(() => {
      if (filtroEstado === "todos") {
        return presupuestos;
      }

      return presupuestos.filter(
        (presupuesto) =>
          presupuesto.estado ===
          filtroEstado
      );
    }, [
      presupuestos,
      filtroEstado,
    ]);

  const vehiculosDisponibles = useMemo(() => {
    const consulta = busquedaVehiculo
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
    return vehiculos
      .filter((vehiculo) => "en_stock" in vehiculo && vehiculo.en_stock === true)
      .filter((vehiculo) => {
        const texto = [nombreVehiculo(vehiculo), vehiculo.dominio, vehiculo.color]
          .filter(Boolean)
          .join(" ")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase();
        return consulta.split(/\s+/).every((palabra) => texto.includes(palabra));
      })
      .sort((a, b) => nombreVehiculo(a).localeCompare(nombreVehiculo(b), "es-AR"));
  }, [vehiculos, busquedaVehiculo]);

  const vehiculoElegido = vehiculosDisponibles.find(
    (vehiculo) => String(vehiculo.id) === vehiculoSeleccionado
  );

  function buscarVehiculo(
    vehiculoId: number
  ) {
    return vehiculos.find(
      (vehiculo) =>
        vehiculo.id === vehiculoId
    );
  }

  return (
    <main className="p-6">
      <PageHeader
        titulo="Presupuestos"
        descripcion="Presupuestos emitidos y seguimiento comercial"
        acciones={
          <PrimaryButton
            type="button"
            aria-expanded={creando}
            style={{ padding: "10px 14px" }}
            onClick={() => {
              setCreando((anterior) => !anterior);
              setBusquedaVehiculo("");
              setVehiculoSeleccionado("");
            }}
          >
            + Nuevo presupuesto
          </PrimaryButton>
        }
      />

      {creando && (
        <section className="mb-6 rounded-xl border bg-white p-5">
          <h2 className="text-lg font-semibold">Seleccionar vehículo del stock</h2>
          {cargando ? (
            <p className="mt-3 text-sm text-gray-600">Cargando vehículos...</p>
          ) : (
            <>
              <label className="mt-3 block text-sm font-medium">
                Buscar vehículo
                <input
                  type="search"
                  className="mt-1 block w-full max-w-xl rounded-lg border px-3 py-2"
                  placeholder="Marca, modelo, año o dominio"
                  value={busquedaVehiculo}
                  onChange={(evento) => {
                    setBusquedaVehiculo(evento.target.value);
                    setVehiculoSeleccionado("");
                  }}
                />
              </label>
              <label className="mt-3 block text-sm font-medium">
                Vehículo
                <select
                  className="mt-1 block w-full max-w-3xl rounded-lg border bg-white px-3 py-2"
                  value={vehiculoSeleccionado}
                  onChange={(evento) => setVehiculoSeleccionado(evento.target.value)}
                >
                  <option value="">Seleccionar vehículo</option>
                  {vehiculosDisponibles.map((vehiculo) => (
                    <option key={vehiculo.id} value={String(vehiculo.id)}>
                      {nombreVehiculo(vehiculo)}
                      {vehiculo.dominio ? ` · ${vehiculo.dominio}` : vehiculo.color ? ` · ${vehiculo.color}` : ""}
                      {vehiculo.precio !== null ? ` · ${formatearImporte(vehiculo.precio)}` : ""}
                      {` · ID ${vehiculo.id}`}
                    </option>
                  ))}
                </select>
              </label>
              {vehiculosDisponibles.length === 0 && (
                <p className="mt-3 text-sm text-gray-600">No se encontraron vehículos en stock.</p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {vehiculoElegido ? (
                  <Link
                    href={`/admin/vehiculos/${vehiculoElegido.id}/presupuesto`}
                    className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
                  >
                    Continuar al presupuesto
                  </Link>
                ) : (
                  <span className="rounded-lg bg-gray-100 px-4 py-2 text-gray-500" aria-disabled="true">
                    Continuar al presupuesto
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setCreando(false)}
                  className="rounded-lg border px-4 py-2"
                >
                  Cancelar
                </button>
              </div>
            </>
          )}
        </section>
      )}

      <div className="mb-5 flex flex-wrap gap-2">
        {[
          {
            valor: "todos",
            etiqueta: "Todos",
          },
          {
            valor: "pendiente",
            etiqueta: "Pendientes",
          },
          {
            valor: "contactado",
            etiqueta: "Contactados",
          },
          {
            valor: "negociacion",
            etiqueta: "En negociación",
          },
          {
            valor: "vendido",
            etiqueta: "Vendidos",
          },
          {
            valor: "descartado",
            etiqueta: "Descartados",
          },
        ].map((opcion) => (
          <button
            key={opcion.valor}
            type="button"
            style={{ padding: "8px 14px" }}
            aria-pressed={filtroEstado === opcion.valor}
            onClick={() =>
              setFiltroEstado(
                opcion.valor as
                  | "todos"
                  | EstadoPresupuesto
              )
            }
            className={`rounded-lg border px-4 py-2 text-sm font-medium ${
              filtroEstado === opcion.valor
                ? "border-blue-600 bg-blue-600 text-white"
                : "bg-white text-gray-700"
            }`}
          >
            {opcion.etiqueta}
          </button>
        ))}
      </div>

      {cargando && (
        <p className="text-gray-500">
          Cargando presupuestos...
        </p>
      )}

      {!cargando && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
          {error}
        </div>
      )}

      {!cargando &&
        !error &&
        presupuestosFiltrados.length === 0 && (
          <EmptyState
            titulo="No hay presupuestos"
            descripcion="Los presupuestos guardados aparecerán aquí."
          />
        )}

      {!cargando &&
        !error &&
        presupuestosFiltrados.length > 0 && (
          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full table-fixed border-collapse" style={{ width: "100%", minWidth: 1280, borderCollapse: "collapse" }}>
              <colgroup>
                <col style={{ width: "11%" }} />
                <col style={{ width: "9%" }} />
                <col style={{ width: "13%" }} />
                <col style={{ width: "10%" }} />
                <col style={{ width: "20%" }} />
                <col style={{ width: "11%" }} />
                <col style={{ width: "10%" }} />
                <col style={{ width: "10%" }} />
                <col style={{ width: "6%" }} />
              </colgroup>
              <thead className="bg-gray-50">
                <tr>
                  <th className="p-4 text-left" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                    Presupuesto
                  </th>

                  <th className="p-4 text-left" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                    Fecha
                  </th>

                  <th className="p-4 text-left" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                    Interesado
                  </th>

                  <th className="p-4 text-left" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                    Teléfono
                  </th>

                  <th className="p-4 text-left" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                    Vehículo
                  </th>

                  <th className="p-4 text-right" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                    Total
                  </th>

                  <th className="p-4 text-left" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                    Estado
                  </th>

                  <th className="p-4 text-left" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                    Próximo seguimiento
                  </th>

                  <th className="p-4 text-center" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                    Acción
                  </th>
                </tr>
              </thead>

              <tbody>
                {presupuestosFiltrados.map(
                  (presupuesto) => {
                    const vehiculo =
                      buscarVehiculo(
                        presupuesto.vehiculo_id
                      );

                    return (
                      <tr
                        key={presupuesto.id}
                        className="border-t hover:bg-gray-50"
                      >
                        <td className="p-4 font-semibold whitespace-nowrap" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                          {presupuesto.numero ||
                            presupuesto.id}
                        </td>

                        <td className="p-4 whitespace-nowrap" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                          {formatearFecha(
                            presupuesto.fecha
                          )}
                        </td>

                        <td className="p-4 font-medium" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                          {
                            presupuesto.nombre_cliente
                          }
                        </td>

                        <td className="p-4 whitespace-nowrap" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                          {presupuesto.telefono ||
                            "—"}
                        </td>

                        <td className="p-4 break-words" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                          {nombreVehiculo(
                            vehiculo
                          )}
                        </td>

                        <td className="p-4 text-right font-medium whitespace-nowrap" style={{ padding: "12px 16px 12px 10px", verticalAlign: "middle", textAlign: "right" }}>
                          {formatearImporte(
                            presupuesto.total
                          )}
                        </td>

                        <td className="p-4 break-words" style={{ padding: "12px 10px", verticalAlign: "middle", borderLeft: "1px solid #e5e7eb" }}>
                          {textoEstado(
                            presupuesto.estado
                          )}
                        </td>

                        <td className="p-4 whitespace-nowrap" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                          {formatearFecha(
                            presupuesto.proximo_seguimiento
                          )}
                        </td>

                        <td className="p-4 text-center" style={{ padding: "12px 10px", verticalAlign: "middle" }}>
                          <Link
                            href={`/admin/presupuestos/${presupuesto.id}`}
                            className="inline-flex rounded-lg border px-3 py-2 text-sm font-semibold text-blue-600 hover:bg-blue-50"
                          >
                            Ver
                          </Link>
                        </td>
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </div>
        )}
    </main>
  );
}
