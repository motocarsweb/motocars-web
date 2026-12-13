import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function POST(request: NextRequest) {
  try {
    const origen = request.headers.get("origin");
    if (!origen || new URL(origen).host !== request.nextUrl.host)
      return NextResponse.json({ ok: false }, { status: 403 });
    const raw = await request.text();
    if (raw.length > 1024) return NextResponse.json({ ok: false }, { status: 413 });
    const { evento, unidad } = JSON.parse(raw);
    if (!["visualizacion", "whatsapp"].includes(evento) ||
        typeof unidad !== "string" || !/^(general|auto:[1-9][0-9]{0,14}|moto:[1-9][0-9]{0,14})$/.test(unidad) ||
        (evento === "visualizacion" && unidad === "general"))
      return NextResponse.json({ ok: false }, { status: 400 });
    const { error } = await supabaseAdmin.rpc("incrementar_metrica_comercial", {
      p_evento: evento, p_unidad: unidad,
    });
    return NextResponse.json({ ok: !error }, { status: error ? 503 : 200 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
