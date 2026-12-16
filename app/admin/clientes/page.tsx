"use client";

import { usePermisosAdmin } from "@/componentes/admin/PermisosAdminContext";

import { useEffect, useMemo, useState } from "react";

import EmptyState from "@/componentes/admin/EmptyState";
import PageHeader from "@/componentes/admin/PageHeader";
import PrimaryButton from "@/componentes/admin/PrimaryButton";
import Link from "next/link";

import {
  listarClientes,
  eliminarCliente,
  type Cliente,
} from "@/lib/service/clientes";

function obtenerNombreCliente(cliente: Cliente) {
  if (cliente.tipo_persona === "juridica") {
    return cliente.razon_social || "Empresa sin razón social";
  }

  return (
    `${cliente.nombre ?? ""} ${cliente.apellido ?? ""}`.trim() ||
    "Cliente sin nombre"
  );
}

const comparadorClientes = new Intl.Collator("es-AR", {
  sensitivity: "base",
  numeric: true,
  ignorePunctuation: true,
});

function claveOrdenCliente(cliente: Cliente) {
  if (cliente.tipo_persona === "juridica") {
    return (cliente.razon_social || "").trim();
  }
  return [cliente.apellido, cliente.nombre]
    .map((valor) => (valor || "").trim())
    .filter(Boolean)
    .join(" ");
}

function nombreListadoCliente(cliente: Cliente) {
  if (cliente.tipo_persona === "juridica") {
    return cliente.razon_social || "Empresa sin razón social";
  }
  const apellido = (cliente.apellido || "").trim();
  const nombre = (cliente.nombre || "").trim();
  return apellido && nombre
    ? `${apellido}, ${nombre}`
    : apellido || nombre || "Cliente sin nombre";
}

export default function ClientesPage() {
  const { esAdministrador } = usePermisosAdmin();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const clientesOrdenados = useMemo(
    () => [...clientes].sort((a, b) =>
      comparadorClientes.compare(claveOrdenCliente(a), claveOrdenCliente(b)) ||
      a.id - b.id
    ),
    [clientes]
  );
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  async function confirmarEliminarCliente(cliente: Cliente) {
  const nombre = obtenerNombreCliente(cliente);

  const confirmado = window.confirm(
    `¿Estás seguro de que querés eliminar definitivamente a ${nombre}?\n\nEsta acción no se puede deshacer.`
  );

  if (!confirmado) return;

  try {
    await eliminarCliente(cliente.id);

    setClientes((anteriores) =>
      anteriores.filter((item) => item.id !== cliente.id)
    );
  } catch (errorDesconocido) {
    window.alert(
      errorDesconocido instanceof Error
        ? errorDesconocido.message
        : "No se pudo eliminar el cliente."
    );
  }
}

  useEffect(() => {
    let componenteActivo = true;

    async function cargarClientes() {
      setCargando(true);
      setError("");

      try {
        const clientesCargados = await listarClientes();

        if (componenteActivo) {
          setClientes(clientesCargados);
        }
      } catch (errorDesconocido) {
        if (componenteActivo) {
          setError(
            errorDesconocido instanceof Error
              ? errorDesconocido.message
              : "No se pudieron cargar los clientes."
          );
        }
      } finally {
        if (componenteActivo) {
          setCargando(false);
        }
      }
    }

    cargarClientes();

    return () => {
      componenteActivo = false;
    };
  }, []);

  return (
    <main className="p-6">
      <PageHeader
        titulo="Clientes"
        descripcion="Administración de clientes"
        acciones={
          <Link href="/admin/clientes/nuevo">
  <PrimaryButton>
    + Nuevo Cliente
  </PrimaryButton>
</Link>
        }
      />

      {cargando && (
        <p className="text-gray-500">
          Cargando clientes...
        </p>
      )}

      {!cargando && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
          {error}
        </div>
      )}

      {!cargando && !error && clientes.length === 0 && (
        <EmptyState
          titulo="No hay clientes"
          descripcion="Cuando registres el primer cliente aparecerá aquí."
        />
      )}

      {!cargando && !error && clientes.length > 0 && (
        <div className="overflow-hidden rounded-xl border">
          <table className="w-full border-collapse">
            <thead className="bg-gray-50">
              <tr>
                <th className="p-4 text-left">
                  Cliente
                </th>

                <th className="p-4 text-left">
                  Documento
                </th>

                <th className="p-4 text-left">
                  Teléfono
                </th>

                <th className="p-4 text-left">
                  Ciudad
                </th>

                <th className="p-4 text-left">
                  Estado
                </th>

                <th className="p-4 text-left">
                  Acciones
                </th>
              </tr>
            </thead>

            <tbody>
              {clientesOrdenados.map((cliente) => (
                <tr
                  key={cliente.id}
                  className="border-t"
                >
                  <td className="p-4 font-medium">
                    {nombreListadoCliente(cliente)}
                  </td>

                  <td className="p-4">
                    {cliente.tipo_persona === "juridica"
                      ? cliente.cuit || "—"
                      : cliente.dni || cliente.cuit || "—"}
                  </td>

                  <td className="p-4">
                    {cliente.whatsapp ||
                      cliente.telefono ||
                      "—"}
                  </td>

                  <td className="p-4">
                    {cliente.ciudad || "—"}
                  </td>

                  <td className="p-4">
                    {cliente.activo
                      ? "Activo"
                      : "Inactivo"}
                  </td>

                  <td className="p-4">
  <div className="flex items-center gap-2">
    <Link
      href={`/admin/clientes/${cliente.id}/editar`}
      className="inline-flex rounded-lg border px-3 py-2 text-sm font-medium hover:bg-gray-50"
    >
      Editar
    </Link>

    {esAdministrador && <button
      type="button"
      onClick={() => confirmarEliminarCliente(cliente)}
      className="inline-flex rounded-lg border border-red-300 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
    >
      Eliminar
    </button>}
  </div>
</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
