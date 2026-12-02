"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search, Printer, Eye } from "lucide-react";

import {
  listarRecibos,
  formatearNumeroRecibo,
  formatearImporteRecibo,
  type Recibo,
} from "@/lib/service/recibos";

const campo: React.CSSProperties = {
  padding: "10px 12px",
  border: "1px solid #d9d9d9",
  borderRadius: 8,
  background: "#fff",
  fontSize: 14,
  minHeight: 42,
  color: "#222",
};

const celda: React.CSSProperties = {
  padding: "14px 12px",
  borderBottom: "1px solid #eee",
  textAlign: "left",
  fontSize: 13,
};

export default function RecibosPage() {
  const [recibos, setRecibos] = useState<Recibo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [marca, setMarca] = useState("");
  const [moneda, setMoneda] = useState("");
  const [estado, setEstado] = useState("");

  useEffect(() => {
    let vigente = true;

    listarRecibos()
      .then((datos) => {
        if (vigente) setRecibos(datos);
      })
      .catch((e: Error) => {
        if (vigente) setError(e.message);
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });

    return () => {
      vigente = false;
    };
  }, []);

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();

    return recibos.filter((r) => {
      const coincideTexto =
        !texto ||
        [
          formatearNumeroRecibo(r.numero),
          r.nombre_cliente,
          r.documento_cliente,
          r.concepto,
        ].some((valor) =>
          String(valor ?? "").toLowerCase().includes(texto)
        );

      return (
        coincideTexto &&
        (!marca || r.marca === marca) &&
        (!moneda || r.moneda === moneda) &&
        (!estado || r.estado === estado)
      );
    });
  }, [recibos, busqueda, marca, moneda, estado]);

  return (
    <div style={{ padding: "28px", color: "#222" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div>
          <h1 style={{ fontSize: 28, margin: 0, fontWeight: 750 }}>
            Recibos
          </h1>
          <p style={{ color: "#777", margin: "6px 0 0", fontSize: 14 }}>
            Emision y registro de recibos de dinero.
          </p>
        </div>

        <Link
          href="/admin/recibos/nuevo"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "12px 18px",
            borderRadius: 8,
            background: "var(--mc-red, #c71930)",
            color: "#fff",
            fontWeight: 700,
            fontSize: 14,
            textDecoration: "none",
          }}
        >
          <Plus size={18} />
          Nuevo recibo
        </Link>
      </div>

      <div
        style={{
          background: "#fff",
          border: "1px solid #e5e5e5",
          borderRadius: 12,
          padding: 18,
          marginBottom: 20,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 12,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flex: "1 1 260px",
          }}
        >
          <Search size={18} color="#777" />
          <input
            style={{ ...campo, width: "100%" }}
            placeholder="Buscar recibo, cliente, DNI o concepto..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>

        <select
          style={campo}
          value={marca}
          onChange={(e) => setMarca(e.target.value)}
        >
          <option value="">Todas las marcas</option>
          <option value="motocars">MotoCars</option>
          <option value="motos">RVM Patagonia</option>
        </select>

        <select
          style={campo}
          value={moneda}
          onChange={(e) => setMoneda(e.target.value)}
        >
          <option value="">Todas las monedas</option>
          <option value="ARS">Pesos</option>
          <option value="USD">Dolares</option>
        </select>

        <select
          style={campo}
          value={estado}
          onChange={(e) => setEstado(e.target.value)}
        >
          <option value="">Todos los estados</option>
          <option value="emitido">Emitidos</option>
          <option value="anulado">Anulados</option>
        </select>
      </div>

      {error && (
        <div
          style={{
            padding: 16,
            background: "#fff0f0",
            color: "#b91c1c",
            borderRadius: 8,
            marginBottom: 16,
          }}
        >
          {error}
        </div>
      )}

      <div
        style={{
          background: "#fff",
          border: "1px solid #e5e5e5",
          borderRadius: 12,
          overflow: "hidden",
        }}
      >
        <div style={{ padding: "16px 18px", fontSize: 13, color: "#666" }}>
          {cargando
            ? "Cargando recibos..."
            : `${filtrados.length} recibos encontrados`}
        </div>

        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              minWidth: 1000,
            }}
          >
            <thead style={{ background: "#f7f7f7" }}>
              <tr>
                {[
                  "Numero",
                  "Fecha",
                  "Marca",
                  "Cliente",
                  "Concepto",
                  "Importe",
                  "Estado",
                  "Acciones",
                ].map((titulo) => (
                  <th
                    key={titulo}
                    style={{
                      ...celda,
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {titulo}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {filtrados.map((r) => (
                <tr key={r.id}>
                  <td style={{ ...celda, fontWeight: 700 }}>
                    {formatearNumeroRecibo(r.numero)}
                  </td>

                  <td style={{ ...celda, whiteSpace: "nowrap" }}>
                    {r.fecha.split("-").reverse().join("/")}
                  </td>

                  <td style={celda}>
                    {r.marca === "motocars"
                      ? "MotoCars"
                      : "RVM Patagonia"}
                  </td>

                  <td style={celda}>
                    <strong>{r.nombre_cliente}</strong>
                    <div style={{ color: "#888", fontSize: 12 }}>
                      {r.documento_cliente}
                    </div>
                  </td>

                  <td style={{ ...celda, maxWidth: 260 }}>
                    {r.concepto}
                  </td>

                  <td
                    style={{
                      ...celda,
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {formatearImporteRecibo(r.importe, r.moneda)}
                  </td>

                  <td style={celda}>
                    <span
                      style={{
                        display: "inline-block",
                        padding: "5px 9px",
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 700,
                        background:
                          r.estado === "emitido"
                            ? "#e8f5e9"
                            : "#fde8e8",
                        color:
                          r.estado === "emitido"
                            ? "#237a39"
                            : "#b91c1c",
                      }}
                    >
                      {r.estado === "emitido" ? "EMITIDO" : "ANULADO"}
                    </span>
                  </td>

                  <td style={celda}>
                    <div style={{ display: "flex", gap: 14 }}>
                      <Link
                        href={`/admin/recibos/${r.id}`}
                        title="Ver recibo"
                        aria-label="Ver recibo"
                        style={{ color: "#333" }}
                      >
                        <Eye size={19} />
                      </Link>

                      <Link
                        href={`/admin/recibos/${r.id}/imprimir`}
                        title="Imprimir recibo"
                        aria-label="Imprimir recibo"
                        style={{ color: "#333" }}
                      >
                        <Printer size={19} />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}

              {!cargando && !error && filtrados.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    style={{
                      padding: 48,
                      textAlign: "center",
                      color: "#888",
                    }}
                  >
                    No hay recibos para mostrar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
