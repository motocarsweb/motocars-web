"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

function unidadDeRuta(path: string) {
  const auto = path.match(/^\/vehiculos\/([1-9][0-9]*)\/?$/);
  const moto = path.match(/^\/motos\/[^/]+\/([1-9][0-9]*)\/?$/);
  return auto ? "auto:" + auto[1] : moto ? "moto:" + moto[1] : "general";
}

async function registrar(evento: string, unidad: string) {
  try {
    const respuesta = await fetch("/api/metricas-comerciales", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ evento, unidad }), keepalive: true,
    });
    return respuesta.ok;
  } catch { return false; }
}

export default function CapturarMetricaComercial() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || /^\/admin(?:\/|$)/.test(pathname)) return;
    const unidad = unidadDeRuta(pathname);
    if (unidad !== "general") {
      const clave = "motocars_metrica_" + unidad;
      try {
        if (!sessionStorage.getItem(clave)) {
          sessionStorage.setItem(clave, "1");
          void registrar("visualizacion", unidad).then(ok => {
            if (!ok) sessionStorage.removeItem(clave);
          });
        }
      } catch { /* almacenamiento no disponible */ }
    }
    function click(e: MouseEvent) {
      const enlace = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(enlace instanceof HTMLAnchorElement)) return;
      const url = new URL(enlace.href);
      if (!["wa.me", "api.whatsapp.com", "web.whatsapp.com"].includes(url.hostname)) return;
      const tarjeta = enlace.closest("[data-metrica-unidad]");
      const unidadTarjeta = tarjeta?.getAttribute("data-metrica-unidad");
      void registrar("whatsapp", unidadTarjeta || unidadDeRuta(pathname!));
    }
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, [pathname]);
  return null;
}
