import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function sha256Hex(texto: string): Promise<string> {
  const bytes = new TextEncoder().encode(texto);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Método no permitido." }, 405);
  }

  try {
    let payload: {
      usuario?: unknown;
      codigo?: unknown;
      nuevaPassword?: unknown;
    };

    try {
      payload = await req.json();
    } catch {
      return jsonResponse({ ok: false, error: "JSON inválido." }, 400);
    }

    const usuarioLimpio = String(payload.usuario || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "");
    const codigoLimpio = String(payload.codigo || "").trim();
    const passLimpia = String(payload.nuevaPassword || "");

    if (
      usuarioLimpio.length < 2 ||
      !/^\d{6}$/.test(codigoLimpio) ||
      passLimpia.length < 6
    ) {
      return jsonResponse(
        {
          ok: false,
          error: "Datos inválidos para restablecer la contraseña.",
        },
        400
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey =
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
      Deno.env.get("SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      console.error("Faltan variables de entorno SUPABASE_URL o SERVICE_ROLE_KEY");
      return jsonResponse(
        { ok: false, error: "Error de configuración en el servidor." },
        500
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const codigoHash = await sha256Hex(codigoLimpio);

    const { data: fila, error: errBusca } = await admin
      .from("recuperacion_password")
      .select("id, user_id, expira_en, usado")
      .eq("usuario", usuarioLimpio)
      .eq("codigo_hash", codigoHash)
      .eq("usado", false)
      .order("creado_en", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (errBusca) {
      console.error("Error consultando recuperacion_password:", errBusca);
      return jsonResponse(
        { ok: false, error: "No se pudo validar el código." },
        500
      );
    }

    if (!fila) {
      return jsonResponse(
        { ok: false, error: "Código inválido o ya utilizado." },
        400
      );
    }

    if (new Date(fila.expira_en).getTime() < Date.now()) {
      return jsonResponse(
        { ok: false, error: "El código venció. Solicitá uno nuevo." },
        400
      );
    }

    const { error: errAuth } = await admin.auth.admin.updateUserById(
      fila.user_id,
      { password: passLimpia }
    );

    if (errAuth) {
      console.error("Error actualizando contraseña en Auth:", errAuth);
      return jsonResponse({ ok: false, error: errAuth.message }, 500);
    }

    const { error: errUpdate } = await admin
      .from("recuperacion_password")
      .update({ usado: true })
      .eq("id", fila.id);

    if (errUpdate) {
      console.error("Error marcando código como usado:", errUpdate);
    }

    return jsonResponse({ ok: true }, 200);
  } catch (err) {
    console.error("Error inesperado en restablecer-password:", err);
    return jsonResponse(
      { ok: false, error: (err as Error)?.message || "Error interno." },
      500
    );
  }
});