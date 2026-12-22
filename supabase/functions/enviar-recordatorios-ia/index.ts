import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

function jsonResponse(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
}

function mensajeFallback(nombreBarberia: string, usuario: string, dias: number) {
    return `Hola ${usuario}, desde ${nombreBarberia} te recordamos que pasaron ${dias} días desde tu última visita. Si querés reservar tu próximo turno, escribinos por acá.`;
}

async function redactarConIA(params: {
    barberia: string;
    usuario: string;
    dias: number;
    tono: string;
}) {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
        return mensajeFallback(params.barberia, params.usuario, params.dias);
    }

    const prompt = [
        "Escribí un recordatorio corto en español rioplatense (máx 260 caracteres) para WhatsApp.",
        `Barbería: ${params.barberia}`,
        `Cliente: ${params.usuario}`,
        `Días sin visita: ${params.dias}`,
        `Tono: ${params.tono}`,
        "No uses links inventados ni emojis excesivos. Solo el texto del mensaje.",
    ].join("\n");

    const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
            }),
        }
    );

    if (!res.ok) {
        return mensajeFallback(params.barberia, params.usuario, params.dias);
    }

    const data = await res.json();
    const texto = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return texto || mensajeFallback(params.barberia, params.usuario, params.dias);
}

async function enviarCanal(telefono: string, mensaje: string) {
    const webhookUrl = Deno.env.get("WHATSAPP_WEBHOOK_URL");
    const webhookToken = Deno.env.get("WHATSAPP_WEBHOOK_TOKEN");

    // Modo simulación si aún no conectaste proveedor externo (Twilio / WhatsApp Cloud API)
    if (!webhookUrl) {
        return { ok: true, canal: "simulado", detalle: `queued:${telefono}` };
    }

    const res = await fetch(webhookUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...(webhookToken ? { Authorization: `Bearer ${webhookToken}` } : {}),
        },
        body: JSON.stringify({ telefono, mensaje }),
    });

    if (!res.ok) {
        const errText = await res.text().catch(() => "error proveedor");
        return { ok: false, canal: "whatsapp", detalle: errText.slice(0, 300) };
    }

    return { ok: true, canal: "whatsapp", detalle: null };
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    if (req.method !== "POST") {
        return jsonResponse({ ok: false, error: "Método no permitido." }, 405);
    }

    const cronSecret = Deno.env.get("CRON_SECRET");
    const headerSecret = req.headers.get("x-cron-secret");
    if (cronSecret && headerSecret !== cronSecret) {
        return jsonResponse({ ok: false, error: "No autorizado." }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
        return jsonResponse({ ok: false, error: "Faltan variables de entorno." }, 500);
    }

    const body = await req.json().catch(() => ({}));
    const dryRun = Boolean(body?.dryRun);
    const limite = Number(body?.limite) > 0 ? Math.min(Number(body.limite), 200) : 100;

    const admin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: candidatos, error: errCand } = await admin.rpc(
        "obtener_candidatos_recordatorio_ia",
        { p_limite: limite }
    );

    if (errCand) {
        console.error("Error obteniendo candidatos:", errCand);
        return jsonResponse({ ok: false, error: "No se pudieron obtener candidatos." }, 500);
    }

    const lista = Array.isArray(candidatos) ? candidatos : [];
    const resultados = [];

    for (const c of lista) {
        const telefono = String(c.cliente_numero || "").replace(/\D/g, "");
        const mensaje = await redactarConIA({
            barberia: c.barberia_nombre || "Koin",
            usuario: c.cliente_usuario || "cliente",
            dias: Number(c.dias_sin_visita) || 21,
            tono: c.tono || "cercano",
        });

        if (dryRun) {
            resultados.push({
                barberia_id: c.barberia_id,
                cliente_id: c.cliente_id,
                telefono,
                mensaje,
                dryRun: true,
            });
            continue;
        }

        const envio = await enviarCanal(telefono, mensaje);
        const estado = envio.ok ? "enviado" : "error";

        const { error: errLog } = await admin.from("recordatorios_enviados").insert({
            barberia_id: c.barberia_id,
            cliente_id: c.cliente_id,
            canal: envio.canal,
            mensaje,
            estado,
            error_detalle: envio.detalle,
        });

        if (!errLog && envio.ok) {
            await admin
                .from("cliente_barberias")
                .update({ ultimo_recordatorio_en: new Date().toISOString() })
                .eq("barberia_id", c.barberia_id)
                .eq("cliente_id", c.cliente_id);
        }

        resultados.push({
            barberia_id: c.barberia_id,
            cliente_id: c.cliente_id,
            estado,
            canal: envio.canal,
        });
    }

    return jsonResponse({
        ok: true,
        dryRun,
        procesados: resultados.length,
        resultados,
    });
});