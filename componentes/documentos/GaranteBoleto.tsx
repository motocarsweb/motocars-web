import type { GaranteBoleto } from "@/lib/service/datos-boleto-venta";

export function DatosGaranteBoleto({ garante }: { garante: GaranteBoleto | null | undefined }) {
  if (!garante) return null;
  return (
    <p style={{ margin: "5px 0", fontSize: "inherit", lineHeight: 1.25, overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>
      <strong>GARANTE:</strong>{" "}{garante.nombre} · DNI/CUIT {garante.documento} · Domicilio: {garante.domicilio}.
      {garante.clausula && <>{" "}{garante.clausula}</>}
    </p>
  );
}

export function FirmaGaranteBoleto({ garante, clase, moto = false }: { garante: GaranteBoleto | null | undefined; clase: string; moto?: boolean }) {
  if (!garante) return null;
  return (
    <div className={clase} style={{ minWidth: 0, overflowWrap: "anywhere" }}>
      {moto && <div className="linea-firma-moto" />}
      <span>EL GARANTE</span>
      {moto ? <span>{garante.nombre}</span> : <><br />{garante.nombre}<br /></>}
      <span>DNI/CUIT {garante.documento}</span>
    </div>
  );
}
