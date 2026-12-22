import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { supabase } from "../../lib/supabase";
import "./RecordatorioIA.css";

const SWAL_THEME = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24",
};

export default function RecordatoriosIA({ barberia, onActualizado }) {
    const esAvanzado = String(barberia?.plan || "").toLowerCase() === "avanzado";

    const [activo, setActivo] = useState(Boolean(barberia?.recordatorios_ia_activos));
    const [frecuencia, setFrecuencia] = useState(barberia?.recordatorios_frecuencia_dias ?? 21);
    const [tono, setTono] = useState(barberia?.recordatorios_tono || "cercano");
    const [guardando, setGuardando] = useState(false);

    const [historial, setHistorial] = useState([]);
    const [cargandoHistorial, setCargandoHistorial] = useState(false);

    useEffect(() => {
        setActivo(Boolean(barberia?.recordatorios_ia_activos));
        setFrecuencia(barberia?.recordatorios_frecuencia_dias ?? 21);
        setTono(barberia?.recordatorios_tono || "cercano");
    }, [barberia]);

    useEffect(() => {
        if (!barberia?.id) return;

        let cancelado = false;
        async function cargarHistorial() {
            setCargandoHistorial(true);
            const { data, error } = await supabase
                .from("recordatorios_enviados")
                .select("id, cliente_id, canal, estado, error_detalle, enviado_en")
                .eq("barberia_id", barberia.id)
                .order("enviado_en", { ascending: false })
                .limit(10);

            if (!cancelado) {
                if (!error && Array.isArray(data)) {
                    setHistorial(data);
                }
                setCargandoHistorial(false);
            }
        }

        cargarHistorial();
        return () => {
            cancelado = true;
        };
    }, [barberia?.id]);

    async function guardarConfig(e) {
        e.preventDefault();
        if (!barberia?.id) return;

        if (!esAvanzado) {
            await Swal.fire({
                ...SWAL_THEME,
                icon: "info",
                title: "Plan Avanzado requerido",
                text: "Los recordatorios automáticos con IA están disponibles para barberías en plan Avanzado.",
            });
            return;
        }

        setGuardando(true);
        try {
            const payload = {
                recordatorios_ia_activos: activo,
                recordatorios_frecuencia_dias: Number(frecuencia) || 21,
                recordatorios_tono: tono,
            };

            const { data, error } = await supabase
                .from("barberias")
                .update(payload)
                .eq("id", barberia.id)
                .select()
                .single();

            if (error) throw error;

            if (typeof onActualizado === "function") {
                onActualizado(data);
            }

            await Swal.fire({
                ...SWAL_THEME,
                icon: "success",
                title: "Configuración guardada",
                text: "Se actualizaron los recordatorios IA de tu barbería.",
            });
        } catch (err) {
            await Swal.fire({
                ...SWAL_THEME,
                icon: "error",
                title: "No se pudo guardar",
                text: err?.message || "Revisá los permisos de tu cuenta.",
            });
        } finally {
            setGuardando(false);
        }
    }

    return (
        <section className="koin-ia-card" aria-label="Recordatorios con IA">
            <div className="koin-ia-header">
                <div>
                    <span className="koin-ia-badge">
                        <i className="bi bi-stars" /> IA Automática
                    </span>
                    <h3 className="koin-ia-title">Recordatorios de retorno</h3>
                    <p className="koin-ia-subtitle">
                        Envío diario programado por cron para clientes que superan la frecuencia configurada.
                    </p>
                </div>

                <span className={`koin-ia-plan ${esAvanzado ? "is-avanzado" : "is-base"}`}>
                    {esAvanzado ? "Plan Avanzado" : `Plan ${barberia?.plan || "Básico"}`}
                </span>
            </div>

            {!esAvanzado ? (
                <div className="koin-ia-bloqueo">
                    <i className="bi bi-lock-fill" />
                    <div>
                        <strong>Función exclusiva del plan Avanzado</strong>
                        <p>
                            Actualizá el plan de la barbería a <code>avanzado</code> para habilitar los mensajes
                            automáticos.
                        </p>
                    </div>
                </div>
            ) : (
                <form className="koin-ia-form" onSubmit={guardarConfig}>
                    <label className="koin-ia-toggle">
                        <input
                            type="checkbox"
                            checked={activo}
                            onChange={(e) => setActivo(e.target.checked)}
                        />
                        <span>Activar recordatorios automáticos con IA</span>
                    </label>

                    <div className="koin-ia-grid">
                        <div className="koin-ia-field">
                            <label htmlFor="frecuencia-dias">Frecuencia (días)</label>
                            <select
                                id="frecuencia-dias"
                                value={frecuencia}
                                onChange={(e) => setFrecuencia(Number(e.target.value))}
                            >
                                <option value={14}>Cada 14 días</option>
                                <option value={21}>Cada 21 días</option>
                                <option value={30}>Cada 30 días</option>
                                <option value={45}>Cada 45 días</option>
                            </select>
                        </div>

                        <div className="koin-ia-field">
                            <label htmlFor="tono-ia">Tono del mensaje</label>
                            <select
                                id="tono-ia"
                                value={tono}
                                onChange={(e) => setTono(e.target.value)}
                            >
                                <option value="cercano">Cercano</option>
                                <option value="profesional">Profesional</option>
                                <option value="promo">Promocional</option>
                            </select>
                        </div>
                    </div>

                    <div className="koin-ia-actions">
                        <button type="submit" className="koin-ia-btn" disabled={guardando}>
                            <i className="bi bi-check2-circle" />
                            {guardando ? "Guardando..." : "Guardar configuración"}
                        </button>
                    </div>
                </form>
            )}

            <div className="koin-ia-historial">
                <div className="koin-ia-historial-head">
                    <h4>Últimos envíos registrados</h4>
                    <span>{historial.length}</span>
                </div>

                {cargandoHistorial ? (
                    <p className="koin-ia-muted">Cargando historial...</p>
                ) : historial.length === 0 ? (
                    <p className="koin-ia-muted">Todavía no hay recordatorios registrados.</p>
                ) : (
                    <div className="koin-ia-tabla-wrap">
                        <table className="koin-ia-tabla">
                            <thead>
                                <tr>
                                    <th>Canal</th>
                                    <th>Estado</th>
                                    <th>Fecha</th>
                                </tr>
                            </thead>
                            <tbody>
                                {historial.map((item) => (
                                    <tr key={item.id}>
                                        <td>{item.canal || "simulado"}</td>
                                        <td>
                                            <span className={`koin-estado estado-${item.estado || "pendiente"}`}>
                                                {item.estado || "pendiente"}
                                            </span>
                                        </td>
                                        <td>
                                            {item.enviado_en
                                                ? new Date(item.enviado_en).toLocaleString("es-AR")
                                                : "-"}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </section>
    );
}