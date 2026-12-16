
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { crearSupabaseServer } from "@/lib/supabase-server";

export const runtime = "nodejs";

const CAMPOS = [
  "cedula_identificacion",
  "seguro_provisorio",
  "copia_titulo",
  "duplicado_llaves",
  "manuales",
  "verificacion_vehicular",
  "detalle_servicios",
] as const;

type Campo = (typeof CAMPOS)[number];


async function autorizar() {
  const supabase = await crearSupabaseServer();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  const { data: perfil, error: errorPerfil } = await supabase.from("usuarios_permisos")
    .select("rol, activo, codigo_referido").eq("user_id", user.id).maybeSingle();
  if (errorPerfil || !perfil?.activo) return null;
  if (perfil.rol === "administrador") {
    // Conserva la vía actual del administrador mientras se despliega la migración.
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: legado, error: errorLegado } = await admin.from("usuarios_admin")
      .select("user_id").eq("user_id", user.id).eq("rol", "administrador").eq("activo", true).maybeSingle();
    return !errorLegado && legado ? admin : null;
  }
  if (perfil.rol !== "vendedor" || !perfil.codigo_referido) return null;
  const { data: permiso } = await supabase.from("usuarios_modulos")
    .select("modulos").eq("user_id", user.id).maybeSingle();
  return permiso?.modulos?.includes("operaciones") ? supabase : null;
}

function validarId(valor: unknown): number | null {
  const id = Number(valor);

  return Number.isSafeInteger(id) && id > 0
    ? id
    : null;
}

export async function GET(request: NextRequest) {
  try {
    const cliente = await autorizar();
    if (!cliente) {
      return NextResponse.json(
        { error: "No autorizado." },
        { status: 401 }
      );
    }

    const operacionId = validarId(
      request.nextUrl.searchParams.get("operacion_id")
    );

    if (!operacionId) {
      return NextResponse.json(
        { error: "ID de operación inválido." },
        { status: 400 }
      );
    }

    const { data, error } = await cliente
      .from("documentacion_entrega_operacion")
      .select(
        "operacion_id, cedula_identificacion, seguro_provisorio, copia_titulo, duplicado_llaves, manuales, verificacion_vehicular, detalle_servicios, observaciones, documentacion_pendiente_permuta"
      )
      .eq("operacion_id", operacionId)
      .maybeSingle();

    if (error) throw error;

    return NextResponse.json({ data });
  } catch (error) {
    console.error("Error al consultar documentación:", error);

    return NextResponse.json(
      { error: "No se pudo consultar la documentación." },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const cliente = await autorizar();
    if (!cliente) {
      return NextResponse.json(
        { error: "No autorizado." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const operacionId = validarId(body?.operacion_id);

    if (!operacionId) {
      return NextResponse.json(
        { error: "ID de operación inválido." },
        { status: 400 }
      );
    }

    const registro: Record<string, boolean | number | string> = {
      operacion_id: operacionId,
    };

    for (const campo of CAMPOS) {
      const valor = body[campo as Campo];

      if (typeof valor !== "boolean") {
        return NextResponse.json(
          { error: `Valor inválido: ${campo}.` },
          { status: 400 }
        );
      }

      registro[campo] = valor;
    }

    if (
      typeof body.observaciones !== "string" ||
      body.observaciones.length > 2000
    ) {
      return NextResponse.json(
        { error: "Observaciones inválidas." },
        { status: 400 }
      );
    }

    registro.observaciones = body.observaciones;

    if (
      body.documentacion_pendiente_permuta !== undefined &&
      (typeof body.documentacion_pendiente_permuta !== "string" ||
        body.documentacion_pendiente_permuta.length > 2000)
    ) {
      return NextResponse.json(
        { error: "Documentación pendiente de permuta inválida." },
        { status: 400 }
      );
    }
    if (body.documentacion_pendiente_permuta !== undefined) {
      registro.documentacion_pendiente_permuta = body.documentacion_pendiente_permuta;
    }

    const admin = cliente;

    const { data: operacion, error: errorOperacion } =
      await admin
        .from("operaciones")
        .select("id")
        .eq("id", operacionId)
        .maybeSingle();

    if (errorOperacion) throw errorOperacion;

    if (!operacion) {
      return NextResponse.json(
        { error: "La operación no existe." },
        { status: 404 }
      );
    }

    const { data, error } = await admin
      .from("documentacion_entrega_operacion")
      .upsert(registro, {
        onConflict: "operacion_id",
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ data });
  } catch (error) {
    console.error("Error al guardar documentación:", error);

    return NextResponse.json(
      { error: "No se pudo guardar la documentación." },
      { status: 500 }
    );
  }
}

