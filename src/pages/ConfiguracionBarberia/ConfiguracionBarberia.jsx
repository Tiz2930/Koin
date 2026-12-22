import { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { supabase } from "../../lib/supabase";
import {
    confirmarYEliminarBarberia,
    confirmarYEliminarCliente,
    confirmarYEliminarCuenta,
} from "../../lib/cuentaAcciones";
import logoKoin from "../../assets/dashboard/logo.png";
import closeIcon from "../../assets/dashboard/close.svg";
import dashboardIcon from "../../assets/dashboard/dashboard.svg";
import pinIcon from "../../assets/dashboard/pin.svg";
import qrIcon from "../../assets/dashboard/qr.svg";
import settingsIcon from "../../assets/dashboard/settings.svg";
import logoutIcon from "../../assets/dashboard/logout.svg";
import menuIcon from "../../assets/dashboard/menu.svg";
import defaultBarberLogo from "../../assets/userLogin/default.webp";
import "../BarberoPanel/BarberoPanel.css";
import "../ConfiguracionCliente/ConfiguracionCliente.css";
import "./ConfiguracionBarberia.css";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";

const SWAL_BASE = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24",
};

const FORMATOS_PERMITIDOS = ["image/png", "image/jpeg", "image/webp"];
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const PRESETS_VENCIMIENTO = new Set(["", "30", "60", "90", "180"]);

export default function ConfiguracionBarberia() {
    useDocumentTitle("Configuración de barbería - Koin");
    const navigate = useNavigate();
    const previewUrlRef = useRef(null);

    const [menuOpen, setMenuOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [eliminandoBarberia, setEliminandoBarberia] = useState(false);
    const [eliminandoCuenta, setEliminandoCuenta] = useState(false);
    const [eliminandoClienteId, setEliminandoClienteId] = useState(null);

    const [userId, setUserId] = useState(null);
    const [barberia, setBarberia] = useState(null);
    const [clientes, setClientes] = useState([]);
    const [nombreBarberoInicial, setNombreBarberoInicial] = useState("");

    const [nombreBarberia, setNombreBarberia] = useState("");
    const [nombreBarbero, setNombreBarbero] = useState("");
    const [metaCortes, setMetaCortes] = useState("10");
    const [vencimientoPreset, setVencimientoPreset] = useState("");
    const [vencimientoPersonalizado, setVencimientoPersonalizado] = useState("45");
    const [archivoLogo, setArchivoLogo] = useState(null);
    const [previewLogo, setPreviewLogo] = useState(defaultBarberLogo);

    const ocupado =
        guardando ||
        eliminandoBarberia ||
        eliminandoCuenta ||
        Boolean(eliminandoClienteId);

    const cargarClientesBarberia = useCallback(async (barberiaId) => {
        if (!barberiaId) {
            setClientes([]);
            return;
        }

        const { data: rpcRows, error: rpcError } = await supabase.rpc(
            "listar_clientes_mi_barberia",
            { p_barberia_id: barberiaId }
        );

        if (!rpcError && Array.isArray(rpcRows)) {
            setClientes(
                rpcRows.map((r) => ({
                    cliente_id: r.cliente_id,
                    usuario: (r.usuario || "Cliente").trim(),
                    numero: (r.numero || "").trim(),
                    cortes: Number(r.cortes ?? 0),
                    total_cortes: Number(r.total_cortes ?? 0),
                    canjes: Number(r.canjes ?? 0),
                }))
            );
            return;
        }

        const [{ data: vinculos }, { data: fidRows }] = await Promise.all([
            supabase
                .from("cliente_barberias")
                .select("cliente_id, creado_en")
                .eq("barberia_id", barberiaId)
                .order("creado_en", { ascending: false }),
            supabase
                .from("fidelidad_clientes")
                .select("cliente_id, cortes, total_cortes, canjes")
                .eq("barberia_id", barberiaId),
        ]);

        const fidMap = new Map((fidRows || []).map((f) => [f.cliente_id, f]));
        const ids = [
            ...new Set([
                ...(vinculos || []).map((v) => v.cliente_id).filter(Boolean),
                ...(fidRows || []).map((f) => f.cliente_id).filter(Boolean),
            ]),
        ];

        if (ids.length === 0) {
            setClientes([]);
            return;
        }

        const { data: perfilesRows } = await supabase
            .from("perfiles")
            .select("id, usuario, numero")
            .in("id", ids);

        const perfilMap = new Map((perfilesRows || []).map((p) => [p.id, p]));

        setClientes(
            ids.map((clienteId) => {
                const p = perfilMap.get(clienteId);
                const f = fidMap.get(clienteId);
                return {
                    cliente_id: clienteId,
                    usuario: (p?.usuario || `Cliente (${clienteId.slice(0, 6)})`).trim(),
                    numero: (p?.numero || "").trim(),
                    cortes: Number(f?.cortes ?? 0),
                    total_cortes: Number(f?.total_cortes ?? 0),
                    canjes: Number(f?.canjes ?? 0),
                };
            })
        );
    }, []);

    useEffect(() => {
        let active = true;

        async function cargarDatos() {
            try {
                const {
                    data: { session },
                } = await supabase.auth.getSession();

                if (!session?.user) {
                    navigate("/", { replace: true });
                    return;
                }

                const uid = session.user.id;
                if (active) setUserId(uid);

                const [{ data: barRow }, { data: perfilRow }] = await Promise.all([
                    supabase
                        .from("barberias")
                        .select("id, nombre, meta_cortes, logo_url, vencimiento_cortes_dias")
                        .eq("dueno_id", uid)
                        .maybeSingle(),
                    supabase
                        .from("perfiles")
                        .select("usuario")
                        .eq("id", uid)
                        .maybeSingle(),
                ]);

                if (!active) return;

                const barActual = barRow || null;
                const barbNombre = (perfilRow?.usuario || "").trim();
                const metaNum = Number(barActual?.meta_cortes);
                const metaValida =
                    Number.isInteger(metaNum) && metaNum >= 1 && metaNum <= 50
                        ? metaNum
                        : 10;

                const vencRaw = barActual?.vencimiento_cortes_dias;
                if (vencRaw == null) {
                    setVencimientoPreset("");
                } else {
                    const strVenc = String(vencRaw);
                    if (PRESETS_VENCIMIENTO.has(strVenc)) {
                        setVencimientoPreset(strVenc);
                    } else {
                        setVencimientoPreset("custom");
                        setVencimientoPersonalizado(strVenc);
                    }
                }

                setBarberia(barActual);
                setNombreBarberoInicial(barbNombre);
                setNombreBarberia(barActual?.nombre || "");
                setNombreBarbero(barbNombre);
                setMetaCortes(String(metaValida));
                setPreviewLogo(barActual?.logo_url || defaultBarberLogo);

                if (barActual?.id) {
                    await supabase.rpc("limpiar_cortes_vencidos", {
                        p_barberia_id: barActual.id,
                    });
                    await cargarClientesBarberia(barActual.id);
                } else {
                    setClientes([]);
                }
            } finally {
                if (active) setLoading(false);
            }
        }

        cargarDatos();

        const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
            if (event === "SIGNED_OUT") {
                navigate("/", { replace: true });
            }
        });

        return () => {
            active = false;
            authListener?.subscription?.unsubscribe();
            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
            }
        };
    }, [cargarClientesBarberia, navigate]);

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

    const handleLogoChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!FORMATOS_PERMITIDOS.includes(file.type)) {
            Swal.fire({
                ...SWAL_BASE,
                title: "Formato no válido",
                text: "Subí una imagen en formato PNG, JPG o WEBP.",
                icon: "warning",
            });
            e.target.value = "";
            return;
        }

        if (file.size > MAX_LOGO_BYTES) {
            Swal.fire({
                ...SWAL_BASE,
                title: "Imagen muy pesada",
                text: "El logo no puede superar los 2 MB.",
                icon: "warning",
            });
            e.target.value = "";
            return;
        }

        if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
        }

        const tempUrl = URL.createObjectURL(file);
        previewUrlRef.current = tempUrl;
        setArchivoLogo(file);
        setPreviewLogo(tempUrl);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!userId) return;

        const nombreBar = nombreBarberia.trim();
        const nombreBarb = nombreBarbero
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9._-]/g, "");
        const metaCortesNum = Number(metaCortes || 10);

        let vencimientoFinal = null;
        if (vencimientoPreset === "custom") {
            const diasCustom = Number(vencimientoPersonalizado);
            if (!Number.isInteger(diasCustom) || diasCustom < 7 || diasCustom > 730) {
                await Swal.fire({
                    ...SWAL_BASE,
                    title: "Plazo inválido",
                    text: "El vencimiento personalizado debe estar entre 7 y 730 días.",
                    icon: "warning",
                });
                return;
            }
            vencimientoFinal = diasCustom;
        } else if (vencimientoPreset !== "") {
            vencimientoFinal = Number(vencimientoPreset);
        }

        if (nombreBar.length < 2) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "Nombre inválido",
                text: "Ingresá el nombre de tu barbería (mínimo 2 caracteres).",
                icon: "warning",
            });
            return;
        }

        if (nombreBarb.length < 2) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "Nombre de barbero inválido",
                text: "Ingresá un nombre de barbero válido (mínimo 2 caracteres).",
                icon: "warning",
            });
            return;
        }

        if (!Number.isInteger(metaCortesNum) || metaCortesNum < 1 || metaCortesNum > 50) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "Meta inválida",
                text: "Los cortes requeridos deben estar entre 1 y 50.",
                icon: "warning",
            });
            return;
        }

        setGuardando(true);
        try {
            let logoUrlFinal = barberia?.logo_url || null;

            if (archivoLogo) {
                const ext = (archivoLogo.name.split(".").pop() || "png").toLowerCase();
                const rutaArchivo = `${userId}/logo-${Date.now()}.${ext}`;

                const { error: uploadError } = await supabase.storage
                    .from("logos-barberias")
                    .upload(rutaArchivo, archivoLogo, {
                        cacheControl: "3600",
                        upsert: true,
                    });

                if (uploadError) {
                    throw new Error(`No se pudo subir el logo: ${uploadError.message}`);
                }

                const { data: publicUrlData } = supabase.storage
                    .from("logos-barberias")
                    .getPublicUrl(rutaArchivo);

                logoUrlFinal = publicUrlData?.publicUrl || logoUrlFinal;
            }

            const { error: errPerfil } = await supabase
                .from("perfiles")
                .update({ usuario: nombreBarb })
                .eq("id", userId);

            if (errPerfil) {
                throw new Error(errPerfil.message);
            }

            const { error: errBar } = await supabase
                .from("barberias")
                .update({
                    nombre: nombreBar,
                    meta_cortes: metaCortesNum,
                    logo_url: logoUrlFinal,
                    vencimiento_cortes_dias: vencimientoFinal,
                })
                .eq("dueno_id", userId);

            if (errBar) {
                throw new Error(errBar.message);
            }

            if (barberia?.id && vencimientoFinal !== null) {
                await supabase.rpc("limpiar_cortes_vencidos", {
                    p_barberia_id: barberia.id,
                });
                await cargarClientesBarberia(barberia.id);
            }

            setBarberia((prev) => ({
                ...(prev || {}),
                nombre: nombreBar,
                meta_cortes: metaCortesNum,
                logo_url: logoUrlFinal,
                vencimiento_cortes_dias: vencimientoFinal,
            }));
            setNombreBarberoInicial(nombreBarb);
            setArchivoLogo(null);

            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
                previewUrlRef.current = null;
            }
            if (logoUrlFinal) {
                setPreviewLogo(logoUrlFinal);
            }

            await Swal.fire({
                ...SWAL_BASE,
                title: "Configuración guardada",
                text: "Se actualizaron los datos, el vencimiento de cortes y el logo.",
                icon: "success",
            });
        } catch (err) {
            console.error("Error guardando configuración:", err);
            await Swal.fire({
                ...SWAL_BASE,
                title: "No se pudo guardar",
                text: err.message || "Revisá la consola para más detalles.",
                icon: "error",
            });
        } finally {
            setGuardando(false);
        }
    };

    const handleEliminarCliente = async (cliente) => {
        if (!barberia?.id || !cliente?.cliente_id) return;
        setEliminandoClienteId(cliente.cliente_id);
        try {
            const ok = await confirmarYEliminarCliente(
                barberia.id,
                cliente.cliente_id,
                cliente.usuario
            );
            if (ok) {
                await cargarClientesBarberia(barberia.id);
            }
        } finally {
            setEliminandoClienteId(null);
        }
    };

    const handleEliminarBarberia = async () => {
        if (!barberia?.id) return;
        setEliminandoBarberia(true);
        try {
            const ok = await confirmarYEliminarBarberia(barberia.id, barberia.nombre);
            if (ok) {
                setBarberia(null);
                setClientes([]);
                setNombreBarberia("");
                setPreviewLogo(defaultBarberLogo);
                navigate("/panel-control", { replace: true });
            }
        } finally {
            setEliminandoBarberia(false);
        }
    };

    const handleEliminarCuenta = async () => {
        setEliminandoCuenta(true);
        try {
            await confirmarYEliminarCuenta(navigate);
        } finally {
            setEliminandoCuenta(false);
        }
    };

    return (
        <div className="panel-control-body page-centered-section">
            <div className="container single-panel-layout">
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

                <div className="mobile-topbar">
                    <button
                        id="menu-btn"
                        type="button"
                        aria-label="Abrir menú"
                        onClick={() => setMenuOpen(true)}
                    >
                        <img src={menuIcon} alt="" />
                    </button>
                </div>

                <main className="dash-main">
                    <div className="centered-view">
                        <h1>Configuración</h1>

                        <div className="config-card centered-config-card config-barberia-card">
                            <form id="form-config-barberia" onSubmit={handleSubmit}>
                                <div className="config-field config-logo-box">
                                    <img
                                        id="config-logo-preview"
                                        src={previewLogo}
                                        alt="Logo de la barbería"
                                        className={
                                            loading
                                                ? "config-logo-preview skeleton"
                                                : "config-logo-preview"
                                        }
                                    />
                                    <div className="config-logo-controls">
                                        <label htmlFor="config-logo-input">
                                            Logo de la barbería (opcional)
                                        </label>
                                        <input
                                            type="file"
                                            id="config-logo-input"
                                            accept="image/png, image/jpeg, image/webp"
                                            disabled={loading || ocupado}
                                            onChange={handleLogoChange}
                                        />
                                        <small className="config-logo-hint">
                                            PNG, JPG o WEBP (máx. 2 MB).
                                        </small>
                                    </div>
                                </div>

                                <div className="config-field">
                                    <label htmlFor="config-nombre-barberia">
                                        Nombre de la barbería
                                    </label>
                                    <input
                                        type="text"
                                        id="config-nombre-barberia"
                                        className={loading ? "skeleton" : undefined}
                                        value={nombreBarberia}
                                        disabled={loading || ocupado}
                                        placeholder="Dejá igual si no querés cambiarlo"
                                        onChange={(e) => setNombreBarberia(e.target.value)}
                                    />
                                </div>

                                <div className="config-field">
                                    <label htmlFor="config-barbero">Nombre del barbero</label>
                                    <input
                                        type="text"
                                        id="config-barbero"
                                        className={loading ? "skeleton" : undefined}
                                        value={nombreBarbero}
                                        disabled={loading || ocupado}
                                        placeholder="Dejá igual si no querés cambiarlo"
                                        onChange={(e) => setNombreBarbero(e.target.value)}
                                    />
                                    {!loading &&
                                        nombreBarberoInicial &&
                                        nombreBarbero !== nombreBarberoInicial && (
                                            <small className="config-barberia-error-inline">
                                                Si cambiás el usuario, recordá usar el nuevo al iniciar sesión.
                                            </small>
                                        )}
                                </div>

                                <div className="config-field">
                                    <label htmlFor="config-meta-cortes">
                                        Cortes requeridos para corte gratis
                                    </label>
                                    <input
                                        type="number"
                                        id="config-meta-cortes"
                                        className={loading ? "skeleton" : undefined}
                                        value={metaCortes}
                                        min={1}
                                        max={50}
                                        disabled={loading || ocupado}
                                        placeholder="10"
                                        onChange={(e) => setMetaCortes(e.target.value)}
                                    />
                                </div>

                                <div className="config-field">
                                    <label htmlFor="config-vencimiento-cortes">
                                        Vencimiento de cortes acumulados
                                    </label>
                                    <select
                                        id="config-vencimiento-cortes"
                                        className={loading ? "skeleton" : undefined}
                                        value={vencimientoPreset}
                                        disabled={loading || ocupado}
                                        onChange={(e) => setVencimientoPreset(e.target.value)}
                                    >
                                        <option value="">No vencen nunca</option>
                                        <option value="30">Cada 30 días</option>
                                        <option value="60">Cada 60 días</option>
                                        <option value="90">Cada 90 días (3 meses)</option>
                                        <option value="180">Cada 180 días (6 meses)</option>
                                        <option value="custom">Personalizado (días)</option>
                                    </select>
                                    {vencimientoPreset === "custom" && (
                                        <input
                                            type="number"
                                            min={7}
                                            max={730}
                                            value={vencimientoPersonalizado}
                                            disabled={loading || ocupado}
                                            placeholder="Ej: 45"
                                            style={{ marginTop: "0.5rem" }}
                                            onChange={(e) =>
                                                setVencimientoPersonalizado(e.target.value)
                                            }
                                        />
                                    )}
                                    <small className="config-logo-hint">
                                        Si el cliente no vuelve en ese plazo, su contador vuelve a 0
                                        (se conserva el historial).
                                    </small>
                                </div>

                                <div className="section-actions">
                                    <button
                                        type="submit"
                                        className="koin-btn"
                                        id="btn-guardar-config-barberia"
                                        disabled={loading || ocupado}
                                    >
                                        {guardando ? "Guardando..." : "Confirmar cambios"}
                                    </button>
                                </div>
                            </form>

                            {barberia?.id && (
                                <div
                                    style={{
                                        marginTop: "2rem",
                                        paddingTop: "1.25rem",
                                        borderTop: "1px solid #2C2A24",
                                    }}
                                >
                                    <h3 style={{ marginBottom: "0.4rem" }}>
                                        Clientes vinculados ({clientes.length})
                                    </h3>
                                    <p
                                        className="config-logo-hint"
                                        style={{ marginBottom: "0.85rem" }}
                                    >
                                        Podés quitar clientes de tu barbería y borrar su fidelidad
                                        asociada en ella.
                                    </p>

                                    {clientes.length === 0 ? (
                                        <p className="config-logo-hint">
                                            No hay clientes vinculados todavía.
                                        </p>
                                    ) : (
                                        <div
                                            style={{
                                                display: "flex",
                                                flexDirection: "column",
                                                gap: "0.6rem",
                                            }}
                                        >
                                            {clientes.map((cliente) => (
                                                <div
                                                    key={cliente.cliente_id}
                                                    style={{
                                                        display: "flex",
                                                        justifyContent: "space-between",
                                                        alignItems: "center",
                                                        gap: "0.75rem",
                                                        padding: "0.7rem 0.9rem",
                                                        borderRadius: "8px",
                                                        border: "1px solid #2C2A24",
                                                        backgroundColor: "#17171a",
                                                    }}
                                                >
                                                    <div>
                                                        <strong>{cliente.usuario}</strong>
                                                        <div className="config-logo-hint">
                                                            Cortes: {cliente.cortes} · Total:{" "}
                                                            {cliente.total_cortes} · Canjes:{" "}
                                                            {cliente.canjes}
                                                            {cliente.numero
                                                                ? ` · Tel: ${cliente.numero}`
                                                                : ""}
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="btn-ver-detalle"
                                                        disabled={
                                                            loading ||
                                                            ocupado ||
                                                            eliminandoClienteId ===
                                                                cliente.cliente_id
                                                        }
                                                        onClick={() => handleEliminarCliente(cliente)}
                                                        style={{
                                                            backgroundColor: "#7f1d1d",
                                                            color: "#F8F6EF",
                                                        }}
                                                    >
                                                        {eliminandoClienteId === cliente.cliente_id
                                                            ? "Quitando..."
                                                            : "Eliminar"}
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            <div
                                style={{
                                    marginTop: "2rem",
                                    paddingTop: "1.25rem",
                                    borderTop: "1px solid #2C2A24",
                                }}
                            >
                                <h3 style={{ color: "#ff6b6b", marginBottom: "0.4rem" }}>
                                    Zona peligrosa
                                </h3>
                                <p
                                    className="config-logo-hint"
                                    style={{ marginBottom: "1rem" }}
                                >
                                    Estas acciones eliminan datos de forma permanente en Supabase.
                                </p>

                                <div
                                    style={{
                                        display: "flex",
                                        flexWrap: "wrap",
                                        gap: "0.75rem",
                                    }}
                                >
                                    {barberia?.id && (
                                        <button
                                            type="button"
                                            className="koin-btn"
                                            id="btn-eliminar-barberia"
                                            disabled={loading || ocupado}
                                            onClick={handleEliminarBarberia}
                                            style={{
                                                backgroundColor: "#991b1b",
                                                color: "#F8F6EF",
                                            }}
                                        >
                                            {eliminandoBarberia
                                                ? "Eliminando barbería..."
                                                : "Eliminar barbería"}
                                        </button>
                                    )}

                                    <button
                                        type="button"
                                        className="koin-btn"
                                        id="btn-eliminar-cuenta-barbero"
                                        disabled={loading || ocupado}
                                        onClick={handleEliminarCuenta}
                                        style={{
                                            backgroundColor: "#b91c1c",
                                            color: "#F8F6EF",
                                        }}
                                    >
                                        {eliminandoCuenta
                                            ? "Eliminando cuenta..."
                                            : "Eliminar cuenta"}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}