import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { supabase } from "../../lib/supabase";
import {
    armarMensajeRecordatorio,
    construirUrlWhatsApp,
    normalizarTelefonoAr,
} from "../../utils/whatsappLink";
import "../RecordatoriosIA/RecordatorioIA.css";

const SWAL_THEME = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24",
};

export default function ColaWhatsAppManual({ barberia }) {
    const [clientes, setClientes] = useState([]);
    const [cargando, setCargando] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");
    const [mostrarTodos, setMostrarTodos] = useState(true);

    const diasFrecuencia = Number(barberia?.recordatorios_frecuencia_dias) || 21;
    const tono = barberia?.recordatorios_tono || "cercano";

    useEffect(() => {
        if (!barberia?.id) return;

        let cancelado = false;

        async function cargar() {
            setCargando(true);
            setErrorMsg("");

            const { data: vinculos, error } = await supabase
                .from("cliente_barberias")
                .select("cliente_id, acepta_recordatorios, ultimo_turno_en, ultimo_recordatorio_en")
                .eq("barberia_id", barberia.id);

            if (cancelado) return;

            if (error) {
                console.error("ColaWhatsAppManual vinculos error:", error);
                setErrorMsg(`cliente_barberias: ${error.message}`);
                setClientes([]);
                setCargando(false);
                return;
            }

            const rows = Array.isArray(vinculos) ? vinculos : [];
            if (rows.length === 0) {
                setClientes([]);
                setCargando(false);
                return;
            }

            const ids = rows.map((v) => v.cliente_id);
            const { data: perfilesRows, error: errPerfiles } = await supabase
                .from("perfiles")
                .select("id, usuario, numero")
                .in("id", ids);

            if (cancelado) return;

            if (errPerfiles) {
                console.error("ColaWhatsAppManual perfiles error:", errPerfiles);
                setErrorMsg(`perfiles: ${errPerfiles.message}`);
            }

            const perfilesMap = {};
            for (const p of perfilesRows || []) {
                perfilesMap[p.id] = p;
            }

            const ahora = Date.now();
            const limiteMs = diasFrecuencia * 24 * 60 * 60 * 1000;

            const lista = rows.map((row) => {
                const perfil = perfilesMap[row.cliente_id];
                const tel = normalizarTelefonoAr(perfil?.numero);
                const refFecha = row.ultimo_recordatorio_en || row.ultimo_turno_en;
                const refMs = refFecha ? new Date(refFecha).getTime() : 0;
                const diasTranscurridos = refMs
                    ? Math.floor((ahora - refMs) / 86400000)
                    : diasFrecuencia;
                const acepta = row.acepta_recordatorios !== false;
                const cumpleFrecuencia = !refMs || ahora - refMs >= limiteMs;

                return {
                    cliente_id: row.cliente_id,
                    usuario: perfil?.usuario || "Cliente",
                    telefono: tel,
                    diasTranscurridos,
                    acepta,
                    cumple: acepta && tel.length >= 10 && cumpleFrecuencia,
                };
            });

            setClientes(lista);
            setCargando(false);
        }

        cargar();
        return () => {
            cancelado = true;
        };
    }, [barberia?.id, diasFrecuencia]);

    const visibles = mostrarTodos ? clientes : clientes.filter((c) => c.cumple);

    async function copiarTexto(texto) {
        await navigator.clipboard.writeText(texto);
        await Swal.fire({
            ...SWAL_THEME,
            icon: "success",
            title: "Copiado",
            text: "Mensaje listo para pegar en WhatsApp.",
            timer: 1300,
            showConfirmButton: false,
        });
    }

    async function marcarEnviado(cand, texto) {
        const { error: errLog } = await supabase.from("recordatorios_enviados").insert({
            barberia_id: barberia.id,
            cliente_id: cand.cliente_id,
            canal: "whatsapp_manual",
            estado: "enviado",
            mensaje: texto,
        });

        if (errLog) {
            await Swal.fire({
                ...SWAL_THEME,
                icon: "error",
                title: "No se pudo registrar",
                text: errLog.message,
            });
            return;
        }

        await supabase
            .from("cliente_barberias")
            .update({ ultimo_recordatorio_en: new Date().toISOString() })
            .eq("barberia_id", barberia.id)
            .eq("cliente_id", cand.cliente_id);

        setClientes((prev) =>
            prev.map((item) =>
                item.cliente_id === cand.cliente_id
                    ? { ...item, diasTranscurridos: 0, cumple: false }
                    : item
            )
        );
    }

    if (!barberia?.id) return null;

    return (
        <section
            className="koin-ia-card"
            style={{ marginTop: 16, display: "block", opacity: 1, visibility: "visible" }}
        >
            <div className="koin-ia-header">
                <div>
                    <span className="koin-ia-badge">
                        <i className="bi bi-whatsapp" /> Atajo rápido
                    </span>
                    <h3 className="koin-ia-title">Enviar por WhatsApp (1 clic)</h3>
                    <p className="koin-ia-subtitle">
                        Abre el chat con el texto ya escrito para clientes con {diasFrecuencia}+ días sin corte.
                    </p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span className="koin-ia-plan is-avanzado">{visibles.length} listos</span>
                    <button
                        type="button"
                        className="koin-ia-btn"
                        style={{ background: "#2C2A24", color: "#F8F6EF", padding: "6px 12px", fontSize: 12 }}
                        onClick={() => setMostrarTodos((prev) => !prev)}
                    >
                        {mostrarTodos ? "Solo pendientes" : `Ver todos (${clientes.length})`}
                    </button>
                </div>
            </div>

            {errorMsg ? (
                <p className="koin-ia-muted" style={{ color: "#fca5a5" }}>
                    Error cargando cola: {errorMsg}
                </p>
            ) : cargando ? (
                <p className="koin-ia-muted">Buscando clientes...</p>
            ) : visibles.length === 0 ? (
                <p className="koin-ia-muted">
                    No hay clientes con este filtro. Tocá <strong>Ver todos</strong>.
                </p>
            ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {visibles.map((cand) => {
                        const mensaje = armarMensajeRecordatorio({
                            nombreBarberia: barberia.nombre || "tu barbería",
                            nombreCliente: cand.usuario,
                            diasSinTurno: cand.diasTranscurridos,
                            tono,
                        });
                        const href = construirUrlWhatsApp(cand.telefono, mensaje);

                        return (
                            <div
                                key={cand.cliente_id}
                                style={{
                                    display: "flex",
                                    flexWrap: "wrap",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    gap: 10,
                                    padding: 12,
                                    borderRadius: 10,
                                    background: "#18181b",
                                    border: "1px solid rgba(212, 175, 55, 0.2)",
                                }}
                            >
                                <div>
                                    <strong>{cand.usuario}</strong>
                                    <div className="koin-ia-muted">
                                        {cand.telefono ? `+${cand.telefono}` : "Sin teléfono"} · {cand.diasTranscurridos} días
                                    </div>
                                </div>

                                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                    {href ? (
                                        <a
                                            href={href}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="koin-ia-btn"
                                            style={{ textDecoration: "none" }}
                                        >
                                            <i className="bi bi-whatsapp" /> Abrir wsp
                                        </a>
                                    ) : (
                                        <span className="koin-ia-muted">Cargá número en perfil</span>
                                    )}
                                    <button
                                        type="button"
                                        className="koin-ia-btn"
                                        style={{ background: "#2C2A24", color: "#F8F6EF" }}
                                        onClick={() => copiarTexto(mensaje)}
                                    >
                                        Copiar
                                    </button>
                                    <button
                                        type="button"
                                        className="koin-ia-btn"
                                        style={{ background: "#1f3a29", color: "#86efac" }}
                                        onClick={() => marcarEnviado(cand, mensaje)}
                                    >
                                        Marcar enviado
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}