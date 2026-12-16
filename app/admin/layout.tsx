"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Car,
  BarChart3,
  CircleDollarSign,
  FileText,
  Receipt,
  Gauge,
  Images,
  Inbox,
  LayoutDashboard,
  Network,
  Users,
  LogOut,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  Wrench,
} from "lucide-react";

import { PermisosAdminContext } from "@/componentes/admin/PermisosAdminContext";
import { modulosValidos, tieneRutaVendedor, type ModuloEmpleado } from "@/lib/permisos-admin";
import { supabase } from "@/lib/supabase";

type MenuItem = {
  href: string;
  label: string;
  icon: ReactNode;
};

const menuItems: MenuItem[] = [
  {
    href: "/admin/permisos-empleados",
    label: "Permisos empleados",
    icon: <ShieldCheck size={19} strokeWidth={2} />,
  },
  {
    href: "/admin/dashboard",
    label: "Dashboard",
    icon: <LayoutDashboard size={19} strokeWidth={2} />,
  },
  {
    href: "/admin/estadisticas",
    label: "Estadísticas",
    icon: <BarChart3 size={19} strokeWidth={2} />,
  },
  {
    href: "/admin/referidos",
    label: "Referidos",
    icon: <Users size={19} strokeWidth={2} />,
  },
  {
    href: "/admin/red-comercial",
    label: "Red Comercial",
    icon: <Network size={19} strokeWidth={2} />,
  },
  {
    href: "/admin/vehiculos",
    label: "Vehículos",
    icon: <Car size={19} strokeWidth={2} />,
  },
  {
    href: "/admin/clientes",
    label: "Clientes",
    icon: <UserRound size={19} strokeWidth={2} />,
  },
  {
  href: "/admin/presupuestos",
  label: "Presupuestos",
  icon: <FileText size={19} strokeWidth={2} />,
},
  {
  href: "/admin/operaciones",
  label: "Operaciones",
  icon: <Gauge size={19} strokeWidth={2} />,
},
{
  href: "/admin/recibos",
  label: "Recibos",
  icon: <Receipt size={19} strokeWidth={2} />,
},
{
  href: "/admin/solicitudes-web",
  label: "Solicitudes WEB",
  icon: <Inbox size={19} strokeWidth={2} />,
},
{
  href: "/admin/creditos",
  label: "Créditos",
  icon: <CircleDollarSign size={19} strokeWidth={2} />,
},
  {
    href: "/admin/catalogos",
    label: "Catálogos",
    icon: <SlidersHorizontal size={19} strokeWidth={2} />,
  },
  {
    href: "/admin/documentos",
    label: "Documentos",
    icon: <FileText size={19} strokeWidth={2} />,
  },
  {
    href: "/admin/gestoria",
    label: "Gestoría",
    icon: <Wrench size={19} strokeWidth={2} />,
  },
  {
    href: "/admin/caja",
    label: "Caja",
    icon: <CircleDollarSign size={19} strokeWidth={2} />,
  },
  {
    href: "/admin/configuracion/salon",
    label: "Fotos",
    icon: <Images size={19} strokeWidth={2} />,
  },
  {
  href: "/admin/configuracion/portada",
  label: "Portada",
  icon: <Images size={19} strokeWidth={2} />,
},
  {
    href: "/admin/configuracion",
    label: "Configuración",
    icon: <Settings size={19} strokeWidth={2} />,
  },
];

export default function AdminLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const pathname = usePathname();
  const router = useRouter();
  const [rol, setRol] = useState<"administrador" | "vendedor" | null>(null);

  const [modulos, setModulos] = useState<ModuloEmpleado[]>([]);
  const [pendientesWeb, setPendientesWeb] = useState<number | null>(null);

  useEffect(() => {
    if (rol !== "administrador" && !modulos.includes("solicitudes-web")) return;
    let vigente = true;
    async function actualizarPendientes() {
      const { count, error } = await supabase.from("solicitudes_venta_web").select("id", { count: "exact", head: true }).eq("estado", "pendiente");
      if (vigente) setPendientesWeb(error ? null : count);
    }
    void actualizarPendientes();
    const intervalo = window.setInterval(actualizarPendientes, 60000);
    return () => { vigente = false; window.clearInterval(intervalo); };
  }, [rol, pathname, modulos]);

  useEffect(() => {
    if (pathname === "/admin/login") return;
    let vigente = true;
    async function verificarPerfil() {
      setRol(null);
      const { data: auth } = await supabase.auth.getUser();
      if (!vigente) return;
      if (!auth.user) {
        router.replace("/admin/login");
        return;
      }
      const { data: perfil, error } = await supabase
        .from("usuarios_permisos")
        .select("rol, activo, codigo_referido")
        .eq("user_id", auth.user.id)
        .maybeSingle();
      if (!vigente) return;
      if (error || !perfil?.activo ||
          (perfil.rol !== "administrador" &&
           !(perfil.rol === "vendedor" && perfil.codigo_referido))) {
        router.replace("/admin/login");
        return;
      }
      let autorizados: ModuloEmpleado[] = [];
      if (perfil.rol === "vendedor") {
        const { data: permiso } = await supabase.from("usuarios_modulos")
          .select("modulos").eq("user_id", auth.user.id).maybeSingle();
        if (!vigente) return;
        autorizados = modulosValidos(permiso?.modulos);
        if (!tieneRutaVendedor(pathname, autorizados)) {
          router.replace("/admin/referidos");
          return;
        }
      }
      setModulos(autorizados);
      setRol(perfil.rol as "administrador" | "vendedor");
    }
    void verificarPerfil();
    return () => { vigente = false; };
  }, [pathname, router]);

  if (pathname === "/admin/login") {
    return <>{children}</>;
  }

  async function cerrarSesion() {
    await supabase.auth.signOut();
    router.push("/admin/login");
    router.refresh();
  }

  function estaActivo(href: string) {
  if (href === "/admin/dashboard") {
    return pathname === href;
  }

  if (href === "/admin/operaciones") {
    return pathname.startsWith("/admin/operaciones");
  }

  if (href === "/admin/configuracion") {
    return pathname === "/admin/configuracion";
  }

  if (href === "/admin/configuracion/salon") {
    return pathname.startsWith("/admin/configuracion/salon");
  }

  return pathname.startsWith(href);
}

  return (
    <>
      <style jsx global>{`
        @media screen and (min-width: 901px) {
          .admin-layout {
            height: 100vh;
            min-height: 0 !important;
            overflow: hidden;
          }
          .admin-sidebar {
            height: 100vh;
            overflow-y: auto;
          }
          .admin-content {
            display: flex;
            flex-direction: column;
            height: 100vh;
            min-height: 0;
            overflow: hidden;
          }
          .admin-header {
            flex: 0 0 74px;
            position: relative;
            z-index: 2;
          }
          .admin-main {
            flex: 1 1 auto;
            min-height: 0;
            overflow-y: auto;
            overscroll-behavior: contain;
          }
        }
      `}</style>
    <div
    className="admin-layout"
      style={{
        display: "flex",
        minHeight: "100vh",
        backgroundColor: "#f5f5f5",
      }}
    >
      <aside
      className="admin-sidebar"
        style={{
          position: "sticky",
          top: 0,
          display: "flex",
          flexDirection: "column",
          flexShrink: 0,
          width: 270,
          height: "100vh",
          padding: "24px 18px",
          backgroundColor: "var(--mc-black)",
          color: "#ffffff",
          borderRight: "1px solid rgba(255,255,255,0.06)",
          overflowY: "auto",
        }}
      >
        <div
          style={{
            padding: "4px 8px 26px",
            borderBottom: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <Image
            src="/logos/Horizontal-3000px-blanco.png"
            alt="MotoCars"
            width={220}
            height={74}
            priority
            style={{
              display: "block",
              width: 190,
              height: "auto",
            }}
          />

          <div
            style={{
              marginTop: 10,
              color: "rgba(255,255,255,0.46)",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "1.8px",
              textTransform: "uppercase",
            }}
          >
            Gestión integral
          </div>
        </div>

        <nav
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            marginTop: 24,
          }}
        >
          {(rol === "administrador" ? menuItems : menuItems.filter((item) => tieneRutaVendedor(item.href, modulos))).map((item) => {
            const activo = estaActivo(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  minHeight: 46,
                  padding: "0 14px",
                  borderRadius: 9,
                  color: activo
                    ? "#ffffff"
                    : "rgba(255,255,255,0.68)",
                  backgroundColor: activo
                    ? "var(--mc-red)"
                    : "transparent",
                  textDecoration: "none",
                  fontSize: 14,
                  fontWeight: activo ? 700 : 600,
                  transition:
                    "background-color 150ms ease, color 150ms ease",
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: activo
                      ? "#ffffff"
                      : "rgba(255,255,255,0.6)",
                  }}
                >
                  {item.icon}
                </span>

                <span>{item.label}</span>
                {item.href === "/admin/solicitudes-web" && pendientesWeb !== null && pendientesWeb > 0 && <span aria-label={pendientesWeb + " pendientes"} style={{ marginLeft: "auto", background: activo ? "#fff" : "#c71930", color: activo ? "#c71930" : "#fff", borderRadius: 12, padding: "2px 8px", fontSize: 12, fontWeight: 700 }}>{pendientesWeb}</span>}
              </Link>
            );
          })}
        </nav>

        <div
          style={{
            marginTop: "auto",
            paddingTop: 20,
            borderTop: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <button
            type="button"
            onClick={cerrarSesion}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 11,
              width: "100%",
              minHeight: 44,
              padding: "0 14px",
              border: "none",
              borderRadius: 9,
              backgroundColor: "transparent",
              color: "rgba(255,255,255,0.68)",
              cursor: "pointer",
              fontFamily: "inherit",
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            <LogOut size={19} strokeWidth={2} />
            Cerrar sesión
          </button>
        </div>
      </aside>

      <div
      className="admin-content"
        style={{
          flex: 1,
          minWidth: 0,
        }}
      >
        <header
        className="admin-header"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            minHeight: 74,
            padding: "0 32px",
            borderBottom: "1px solid #e5e5e5",
            backgroundColor: "#ffffff",
          }}
        >
          <div>
            <div
              style={{
                color: "var(--mc-black)",
                fontSize: 14,
                fontWeight: 800,
              }}
            >
              MotoCars
            </div>

            <div
              style={{
                marginTop: 2,
                color: "#8a8a8a",
                fontSize: 12,
              }}
            >
              Sistema de gestión
            </div>
          </div>

          <div
            style={{
              width: 34,
              height: 34,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "50%",
              backgroundColor: "var(--mc-red)",
              color: "#ffffff",
              fontSize: 13,
              fontWeight: 800,
            }}
          >
            MC
          </div>
        </header>

        <main
        className="admin-main"
          style={{
            padding: "30px 32px 44px",
          }}
        >
          {rol ? <PermisosAdminContext.Provider value={{ esAdministrador: rol === "administrador", modulos }}>
            {children}
          </PermisosAdminContext.Provider> : <p role="status">Verificando acceso...</p>}
        </main>
      </div>
    </div>
    </>
  );
}
