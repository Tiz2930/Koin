import { useCallback, useEffect, useMemo, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { supabase } from "../../lib/supabase";
import ColaWhatsAppManual from "../../components/ColaWhatsAppManual/ColaWhatsAppManual";
import logoKoin from "../../assets/dashboard/logo.png";
import closeIcon from "../../assets/dashboard/close.svg";
import dashboardIcon from "../../assets/dashboard/dashboard.svg";
import pinIcon from "../../assets/dashboard/pin.svg";
import qrIcon from "../../assets/dashboard/qr.svg";
import settingsIcon from "../../assets/dashboard/settings.svg";
import logoutIcon from "../../assets/dashboard/logout.svg";
import personasIcon from "../../assets/dashboard/personas.svg";
import menuIcon from "../../assets/dashboard/menu.svg";
import defaultUserAvatar from "../../assets/userLogin/user.svg";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import "./BarberoPanel.css";

const SWAL_BASE = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24",
};

function formatearFecha(fechaIso) {
    if (!fechaIso) return "-";
    const dObj = new Date(fechaIso);
    if (Number.isNaN(dObj.getTime())) return "-";
    const d = String(dObj.getDate()).padStart(2, "0");
    const m = String(dObj.getMonth() + 1).padStart(2, "0");
    const y = dObj.getFullYear();
    return `${d}-${m}-${y}`;
}

function formatearFechaHora(fechaIso) {
    if (!fechaIso) return "Sin registro";
    const dObj = new Date(fechaIso);
    if (Number.isNaN(dObj.getTime())) return String(fechaIso);
    return dObj.toLocaleString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function escapeHtml(texto) {
    return String(texto ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function abrirModalDetalleBarbero(detalle) {
    const filas = [
        ["Operación", detalle.actividad || "-"],
        ["Cliente", detalle.cliente || "-"],
        ["Teléfono", detalle.telefono || "No registrado"],
        ["Barbería", detalle.barberia || "-"],
        ["Estado", detalle.estado || "-"],
        ["Fecha", detalle.fechaTexto || "-"],
        ["Cortes actuales", detalle.cortesTexto || "-"],
        ["Total acumulados", detalle.totalCortes ?? "-"],
        ["Canjes realizados", detalle.canjes ?? "-"],
        ["Código de canje", detalle.codigo || "No aplica"],
        ["Cliente ID", detalle.clienteId || "-"],
    ];

    const htmlFilas = filas
        .map(
            ([k, v]) => `
      <div style="display:flex; justify-content:space-between; gap:12px; padding:8px 0; border-bottom:1px solid #2C2A24; text-align:left;">
        <span style="color:#B6B1A5; font-size:0.9rem;">${escapeHtml(k)}</span>
        <strong style="color:#F8F6EF; font-size:0.9rem; word-break:break-word; text-align:right;">${escapeHtml(v)}</strong>
      </div>`
        )
        .join("");

    Swal.fire({
        ...SWAL_BASE,
        title: "Detalle de la operación",
        html: `<div style="margin-top:8px;">${htmlFilas}</div>`,
        confirmButtonText: "Cerrar",
    });
}

export default function PanelControl() {
    const navigate = useNavigate();

    const [menuOpen, setMenuOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [validandoCanje, setValidandoCanje] = useState(false);
    const [mostrarTodosCanjeos, setMostrarTodosCanjeos] = useState(false);
    const [fechaFiltro, setFechaFiltro] = useState(() =>
        new Date().toLocaleDateString("en-CA")
    );

    const [nombreBarbero, setNombreBarbero] = useState("");
    const [barberia, setBarberia] = useState(null);
    const [clientesFidelidad, setClientesFidelidad] = useState([]);
    const [perfilesMap, setPerfilesMap] = useState({});
    const [canjesPorCliente, setCanjesPorCliente] = useState({});

    useDocumentTitle(
        barberia?.nombre ? `${barberia.nombre} - Panel | Koin` : "Panel de control - Koin"
    );

    const cargarClientesYCanjes = useCallback(async (barberiaId) => {
        if (!barberiaId) return;

        const { data: fidelidadRows } = await supabase
            .from("fidelidad_clientes")
            .select("cliente_id, cortes, total_cortes, canjes, ultimo_corte_en, actualizado_en")
            .eq("barberia_id", barberiaId)
            .order("actualizado_en", { ascending: false });

        const listaFidelidad = Array.isArray(fidelidadRows) ? fidelidadRows : [];
        setClientesFidelidad(listaFidelidad);

        if (listaFidelidad.length > 0) {
            const clienteIds = listaFidelidad.map((r) => r.cliente_id);
            let perfilesClientes = [];

            const resConAvatar = await supabase
                .from("perfiles")
                .select("id, usuario, numero, avatar_url")
                .in("id", clienteIds);

            if (!resConAvatar.error && Array.isArray(resConAvatar.data)) {
                perfilesClientes = resConAvatar.data;
            } else {
                const resBase = await supabase
                    .from("perfiles")
                    .select("id, usuario, numero")
                    .in("id", clienteIds);
                perfilesClientes = resBase.data || [];
            }

            const mapObj = {};
            for (const p of perfilesClientes) {
                mapObj[p.id] = p;
            }
            setPerfilesMap(mapObj);
        } else {
            setPerfilesMap({});
        }

        const { data: canjesPendRows } = await supabase
            .from("canjes_pendientes")
            .select("cliente_id, codigo, estado, creado_en, resuelto_en")
            .eq("barberia_id", barberiaId)
            .order("creado_en", { ascending: false });

        const canjeMap = {};
        for (const c of canjesPendRows || []) {
            if (!canjeMap[c.cliente_id]) {
                canjeMap[c.cliente_id] = c;
            }
        }
        setCanjesPorCliente(canjeMap);
    }, []);

    useEffect(() => {
        let active = true;

        async function init() {
            try {
                const {
                    data: { session },
                } = await supabase.auth.getSession();

                if (!session?.user) {
                    navigate("/", { replace: true });
                    return;
                }

                const userId = session.user.id;

                const { data: perfil } = await supabase
                    .from("perfiles")
                    .select("usuario, numero, rol")
                    .eq("id", userId)
                    .maybeSingle();

                if (perfil && perfil.rol !== "barbero") {
                    navigate("/cliente-panel", { replace: true });
                    return;
                }

                const nombreResuelto = (
                    perfil?.usuario ||
                    (session.user.email || "Barbero")
                        .replace(/^u_/, "")
                        .replace(/@.*$/, "")
                ).trim();

                const { data: rpcBarberia, error: barError } = await supabase.rpc(
                    "obtener_pin_diario"
                );
                const barberiaData = Array.isArray(rpcBarberia)
                    ? rpcBarberia[0]
                    : rpcBarberia;

                if (barError || !barberiaData) {
                    console.error("Error cargando barbería:", barError);
                    return;
                }

                const barberiaId = barberiaData.barberia_id || barberiaData.id;
                let metaCortesActual = 10;
                let slugActual = barberiaData.slug || null;
                let logoUrlActual = barberiaData.logo_url || null;
                let nombreBarberia = barberiaData.nombre || "Barbería";
                let planActual = barberiaData.plan || "basico";
                let iaActivosActual = Boolean(barberiaData.recordatorios_ia_activos);
                let frecuenciaActual = barberiaData.recordatorios_frecuencia_dias ?? 21;
                let tonoActual = barberiaData.recordatorios_tono || "cercano";

                if (barberiaId) {
                    const { data: detalleBar } = await supabase
                        .from("barberias")
                        .select(
                            "nombre, slug, meta_cortes, logo_url, plan, recordatorios_ia_activos, recordatorios_frecuencia_dias, recordatorios_tono"
                        )
                        .eq("id", barberiaId)
                        .maybeSingle();

                    if (detalleBar) {
                        if (detalleBar.nombre) nombreBarberia = detalleBar.nombre;
                        if (detalleBar.slug) slugActual = detalleBar.slug;
                        if (detalleBar.logo_url) logoUrlActual = detalleBar.logo_url;
                        if (detalleBar.plan) planActual = detalleBar.plan;
                        if (typeof detalleBar.recordatorios_ia_activos === "boolean") {
                            iaActivosActual = detalleBar.recordatorios_ia_activos;
                        }
                        if (detalleBar.recordatorios_frecuencia_dias != null) {
                            frecuenciaActual = detalleBar.recordatorios_frecuencia_dias;
                        }
                        if (detalleBar.recordatorios_tono) {
                            tonoActual = detalleBar.recordatorios_tono;
                        }
                        if (
                            Number(detalleBar.meta_cortes) >= 1 &&
                            Number(detalleBar.meta_cortes) <= 50
                        ) {
                            metaCortesActual = Number(detalleBar.meta_cortes);
                        }
                    }
                }

                if (!active) return;

                setNombreBarbero(nombreResuelto);
                setBarberia({
                    ...barberiaData,
                    id: barberiaId,
                    nombre: nombreBarberia,
                    slug: slugActual,
                    meta_cortes: metaCortesActual,
                    logo_url: logoUrlActual,
                    plan: planActual,
                    recordatorios_ia_activos: iaActivosActual,
                    recordatorios_frecuencia_dias: frecuenciaActual,
                    recordatorios_tono: tonoActual,
                });

                await cargarClientesYCanjes(barberiaId);
            } catch (err) {
                console.error("Error en PanelControl:", err);
            } finally {
                if (active) setLoading(false);
            }
        }

        init();

        const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
            if (event === "SIGNED_OUT") {
                navigate("/", { replace: true });
            }
        });

        return () => {
            active = false;
            authListener?.subscription?.unsubscribe();
        };
    }, [cargarClientesYCanjes, navigate]);

    const qrUrl = useMemo(() => {
        if (!barberia?.id) return "";
        const basePath = window.location.pathname.replace(/[^/]*$/, "");
        const paramBarberia = barberia.slug || barberia.id;
        const urlCliente = `${window.location.origin}${basePath}cliente-panel?barberia=${encodeURIComponent(paramBarberia)}`;
        return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(urlCliente)}`;
    }, [barberia]);

    const metaRef = barberia?.meta_cortes || 10;

    const filasCanjeos = useMemo(() => {
        if (!barberia) return [];
        const filtrados = clientesFidelidad.filter(
            (r) =>
                r.cortes >= metaRef ||
                r.canjes > 0 ||
                Boolean(canjesPorCliente[r.cliente_id])
        );
        const visibles = mostrarTodosCanjeos ? filtrados : filtrados.slice(0, 6);

        return visibles.map((r) => {
            const p = perfilesMap[r.cliente_id];
            const canjeInfo = canjesPorCliente[r.cliente_id];
            const nombreCliente = p?.usuario || "Cliente";
            const esPendiente = canjeInfo?.estado === "pendiente" || r.cortes >= metaRef;
            const estadoTexto = esPendiente ? "Pendiente" : "Canjeado";
            const fechaRef =
                canjeInfo?.resuelto_en ||
                canjeInfo?.creado_en ||
                r.ultimo_corte_en ||
                r.actualizado_en;

            return {
                clienteId: r.cliente_id,
                actividad: canjeInfo?.codigo
                    ? `Canje ${canjeInfo.codigo}`
                    : `Corte gratis (${r.cortes}/${metaRef})`,
                cliente: nombreCliente,
                telefono: p?.numero || "No registrado",
                barberia: barberia.nombre,
                estado: estadoTexto,
                esPendiente,
                fechaCorta: formatearFecha(fechaRef),
                fechaTexto: formatearFechaHora(fechaRef),
                cortesTexto: `${r.cortes} / ${metaRef}`,
                totalCortes: r.total_cortes,
                canjes: r.canjes,
                codigo: canjeInfo?.codigo || "No aplica",
            };
        });
    }, [
        barberia,
        canjesPorCliente,
        clientesFidelidad,
        metaRef,
        mostrarTodosCanjeos,
        perfilesMap,
    ]);

    const handleLogout = async (e) => {
        e.preventDefault();
        const res = await Swal.fire({
            ...SWAL_BASE,
            title: "¿Estás seguro?",
            text: "Se cerrará tu sesión actual.",
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Sí, cerrar sesión",
            cancelButtonText: "Cancelar",
        });

        if (res.isConfirmed) {
            await supabase.auth.signOut();
            navigate("/", { replace: true });
        }
    };

    const handleValidarCanje = async () => {
        if (!barberia?.id) return;

        const { value: codigoIngresado, isConfirmed } = await Swal.fire({
            ...SWAL_BASE,
            title: "Canjear corte de cliente",
            text: "Ingresá el código de canje que te muestra el cliente (ej. KJN-1234).",
            input: "text",
            inputPlaceholder: "KJN-0000",
            showCancelButton: true,
            confirmButtonText: "Confirmar canje",
            cancelButtonText: "Cancelar",
            inputValidator: (val) => {
                if (!val || !val.trim()) return "Ingresá un código válido.";
            },
        });

        if (!isConfirmed || !codigoIngresado) return;

        setValidandoCanje(true);
        try {
            const { data, error } = await supabase.rpc("canjear_con_codigo_cliente", {
                p_barberia_id: barberia.id,
                p_codigo: codigoIngresado.trim(),
            });

            if (error) throw new Error(error.message);
            if (!data?.ok) throw new Error(data?.error || "No se pudo validar el canje.");

            await cargarClientesYCanjes(barberia.id);

            await Swal.fire({
                ...SWAL_BASE,
                title: "¡Canje aprobado!",
                text: `Código ${data.codigo} validado. Los cortes del cliente quedaron en 0.`,
                icon: "success",
            });
        } catch (err) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "No se pudo canjear",
                text: err.message,
                icon: "error",
            });
        } finally {
            setValidandoCanje(false);
        }
    };

    const puedeUsarWhatsApp = !["basico", "basic"].includes(
        String(barberia?.plan || "basico").toLowerCase()
    );

    return (
        <div className="panel-control-body">
            <div className="container">
                <aside className={menuOpen ? "show-menu" : undefined}>
                    <div className="top">
                        <div className="logo">
                            <img src={logoKoin} alt="Logo Koin" />
                            <h2>
                                <span>K</span>OIN
                            </h2>
                        </div>
                        <div
                            className="close"
                            id="close-btn"
                            onClick={() => setMenuOpen(false)}
                        >
                            <img src={closeIcon} alt="Cerrar menú" />
                        </div>
                    </div>

                    <div className="sidebar">
                        <NavLink
                            to="/panel-control"
                            className={({ isActive }) => (isActive ? "active" : undefined)}
                            onClick={() => setMenuOpen(false)}
                        >
                            <img src={dashboardIcon} alt="" />
                            <h3>Dashboard</h3>
                        </NavLink>

                        <NavLink
                            to="/clientes"
                            className={({ isActive }) => (isActive ? "active" : undefined)}
                            onClick={() => setMenuOpen(false)}
                        >
                            <img src={personasIcon} alt="" />
                            <h3>Clientes</h3>
                        </NavLink>

                        <NavLink
                            to="/pin"
                            className={({ isActive }) => (isActive ? "active" : undefined)}
                            onClick={() => setMenuOpen(false)}
                        >
                            <img src={pinIcon} alt="" />
                            <h3>PIN</h3>
                        </NavLink>

                        <NavLink
                            to="/qr"
                            className={({ isActive }) => (isActive ? "active" : undefined)}
                            onClick={() => setMenuOpen(false)}
                        >
                            <img src={qrIcon} alt="" />
                            <h3>QR</h3>
                        </NavLink>

                        <NavLink
                            to="/configuracion"
                            className={({ isActive }) => (isActive ? "active" : undefined)}
                            onClick={() => setMenuOpen(false)}
                        >
                            <img src={settingsIcon} alt="" />
                            <h3>Configuración</h3>
                        </NavLink>

                        <a href="#" id="sesion-cerrar" onClick={handleLogout}>
                            <img src={logoutIcon} alt="" />
                            <h3>Cerrar sesión</h3>
                        </a>
                    </div>
                </aside>

                <main className="dash-main">
                    <h1 className={loading ? "skeleton skeleton-line" : undefined}>
                        {loading ? "" : barberia?.nombre || "Panel de control"}
                    </h1>

                    <div className="date">
                        <input
                            type="date"
                            value={fechaFiltro}
                            onChange={(e) => setFechaFiltro(e.target.value)}
                        />
                    </div>

                    <div className="insights">
                        <div className="clientes">
                            <img src={personasIcon} alt="" />
                            <div className="middle">
                                <div className="left">
                                    <h3>Clientes totales</h3>
                                    <h1 className={loading ? "skeleton skeleton-num" : undefined}>
                                        {loading ? "00" : clientesFidelidad.length}
                                    </h1>
                                </div>
                            </div>
                        </div>

                        <div className="pin">
                            <img src={pinIcon} alt="" />
                            <div className="middle">
                                <div className="left">
                                    <h3>PIN del día</h3>
                                    <h1 className={loading ? "skeleton skeleton-num" : undefined}>
                                        {loading ? "0000" : barberia?.pin_actual || "----"}
                                    </h1>
                                </div>
                            </div>
                        </div>

                        <div className="qr">
                            <img src={qrIcon} alt="" />
                            <div className="middle">
                                <div className="left">
                                    <h3>Código QR</h3>
                                    {loading || !qrUrl ? (
                                        <span className="skeleton skeleton-qr" aria-hidden="true" />
                                    ) : (
                                        <img
                                            src={qrUrl}
                                            alt={`QR de ${barberia?.nombre || "la barbería"}`}
                                        />
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="canjeos">
                        <div className="canjeos-header">
                            <h2>Canjeos recientes</h2>
                            <button
                                type="button"
                                id="btn-validar-canje-cliente"
                                className="btn-primary"
                                disabled={validandoCanje || loading}
                                onClick={handleValidarCanje}
                            >
                                {validandoCanje ? "Validando..." : "Validar canje de cliente"}
                            </button>
                        </div>

                        <table>
                            <thead>
                                <tr>
                                    <th>Canjeo</th>
                                    <th>Cliente</th>
                                    <th>Fecha</th>
                                    <th>Estado</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <>
                                        <tr>
                                            <td><span className="skeleton skeleton-row">Corte gratis</span></td>
                                            <td><span className="skeleton skeleton-row">Cliente</span></td>
                                            <td><span className="skeleton skeleton-row">00-00-0000</span></td>
                                            <td><span className="skeleton skeleton-row">Pendiente</span></td>
                                            <td><span className="skeleton skeleton-row">Ver</span></td>
                                        </tr>
                                        <tr>
                                            <td><span className="skeleton skeleton-row">Corte gratis</span></td>
                                            <td><span className="skeleton skeleton-row">Cliente</span></td>
                                            <td><span className="skeleton skeleton-row">00-00-0000</span></td>
                                            <td><span className="skeleton skeleton-row">Pendiente</span></td>
                                            <td><span className="skeleton skeleton-row">Ver</span></td>
                                        </tr>
                                    </>
                                ) : filasCanjeos.length === 0 ? (
                                    <tr>
                                        <td colSpan="5">
                                            Todavía no hay canjeos en {barberia?.nombre || "tu barbería"}.
                                        </td>
                                    </tr>
                                ) : (
                                    filasCanjeos.map((fila) => (
                                        <tr key={fila.clienteId}>
                                            <td>{fila.actividad}</td>
                                            <td>{fila.cliente}</td>
                                            <td>{fila.fechaCorta}</td>
                                            <td className={fila.esPendiente ? "warning" : "primary"}>
                                                {fila.estado}
                                            </td>
                                            <td className="primary">
                                                <button
                                                    type="button"
                                                    className="btn-ver-detalle"
                                                    onClick={() => abrirModalDetalleBarbero(fila)}
                                                >
                                                    Detalles
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>

                        <a
                            href="#"
                            onClick={(e) => {
                                e.preventDefault();
                                setMostrarTodosCanjeos((prev) => !prev);
                            }}
                        >
                            {mostrarTodosCanjeos ? "Mostrar menos" : "Mostrar mas"}
                        </a>
                    </div>

                    {!loading && barberia?.id && puedeUsarWhatsApp && (
                        <ColaWhatsAppManual barberia={barberia} />
                    )}
                </main>

                <div className="right">
                    <div className="top">
                        <button
                            id="menu-btn"
                            type="button"
                            aria-label="Abrir menú"
                            onClick={() => setMenuOpen(true)}
                        >
                            <img src={menuIcon} alt="" />
                        </button>
                        <div className="profile">
                            <div className="info">
                                <p>
                                    Hola,{" "}
                                    <b className={loading ? "skeleton skeleton-line" : undefined}>
                                        {loading ? "" : nombreBarbero}
                                    </b>
                                </p>
                                <small
                                    className={
                                        loading
                                            ? "text-muted skeleton skeleton-line"
                                            : "text-muted"
                                    }
                                >
                                    {loading
                                        ? "Barbero"
                                        : `${barberia?.nombre || "Barbero"}${barberia?.plan
                                            ? ` · Plan ${String(barberia.plan).toUpperCase()}`
                                            : ""
                                        }`}
                                </small>
                            </div>
                            <div className="profile-photo">
                                <img
                                    src={barberia?.logo_url || defaultUserAvatar}
                                    alt={barberia?.logo_url ? `Logo de ${barberia?.nombre || "la barbería"}` : ""}
                                    className={barberia?.logo_url ? "barberia-logo-img" : undefined}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="recent-updates">
                        <h2>Clientes recientes</h2>
                        <div className="updates">
                            {loading ? (
                                <>
                                    <div className="update">
                                        <div className="profile-photo skeleton"></div>
                                        <div className="message">
                                            <p className="skeleton skeleton-row">Cargando cliente...</p>
                                        </div>
                                    </div>
                                    <div className="update">
                                        <div className="profile-photo skeleton"></div>
                                        <div className="message">
                                            <p className="skeleton skeleton-row">Cargando cliente...</p>
                                        </div>
                                    </div>
                                </>
                            ) : clientesFidelidad.length === 0 ? (
                                <div className="update">
                                    <div className="message">
                                        <p>
                                            Aún no se unieron clientes a{" "}
                                            <b>{barberia?.nombre || "tu barbería"}</b>.
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                clientesFidelidad.slice(0, 6).map((r) => {
                                    const p = perfilesMap[r.cliente_id];
                                    const nombreCliente = p?.usuario || "Cliente";
                                    const avatarSrc =
                                        (p?.avatar_url || "").trim() || defaultUserAvatar;

                                    return (
                                        <div className="update" key={r.cliente_id}>
                                            <div className="profile-photo">
                                                <img
                                                    src={avatarSrc}
                                                    alt={nombreCliente}
                                                    className={p?.avatar_url ? "barberia-logo-img" : undefined}
                                                />
                                            </div>
                                            <div className="message">
                                                <p>
                                                    <b>{nombreCliente}</b> — {r.cortes}/{metaRef} cortes
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}