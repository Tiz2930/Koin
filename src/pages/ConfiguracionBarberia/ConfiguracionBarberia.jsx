import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { supabase } from "../../lib/supabase";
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

export default function ConfiguracionBarberia() {
    useDocumentTitle("Configuración de barbería - Koin");
    const navigate = useNavigate();
    const previewUrlRef = useRef(null);

    const [menuOpen, setMenuOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [guardando, setGuardando] = useState(false);

    const [userId, setUserId] = useState(null);
    const [barberia, setBarberia] = useState(null);
    const [nombreBarberoInicial, setNombreBarberoInicial] = useState("");

    const [nombreBarberia, setNombreBarberia] = useState("");
    const [nombreBarbero, setNombreBarbero] = useState("");
    const [metaCortes, setMetaCortes] = useState("10");
    const [archivoLogo, setArchivoLogo] = useState(null);
    const [previewLogo, setPreviewLogo] = useState(defaultBarberLogo);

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
                        .select("id, nombre, meta_cortes, logo_url")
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

                setBarberia(barActual);
                setNombreBarberoInicial(barbNombre);
                setNombreBarberia(barActual?.nombre || "");
                setNombreBarbero(barbNombre);
                setMetaCortes(String(metaValida));
                setPreviewLogo(barActual?.logo_url || defaultBarberLogo);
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
    }, [navigate]);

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

            const { error: errRpc } = await supabase.rpc("actualizar_config_barberia", {
                p_nombre_barberia: nombreBar,
                p_nombre_barbero: nombreBarb,
                p_meta_cortes: metaCortesNum,
            });

            if (errRpc) {
                const { error: errPerfil } = await supabase
                    .from("perfiles")
                    .update({ usuario: nombreBarb })
                    .eq("id", userId);

                if (errPerfil) {
                    throw new Error(errPerfil.message);
                }

                const { error: errBarFull } = await supabase
                    .from("barberias")
                    .update({
                        nombre: nombreBar,
                        meta_cortes: metaCortesNum,
                        logo_url: logoUrlFinal,
                    })
                    .eq("dueno_id", userId);

                if (errBarFull) {
                    const { error: errBarMeta } = await supabase
                        .from("barberias")
                        .update({ nombre: nombreBar, meta_cortes: metaCortesNum })
                        .eq("dueno_id", userId);

                    if (errBarMeta) {
                        const { error: errBarNombre } = await supabase
                            .from("barberias")
                            .update({ nombre: nombreBar })
                            .eq("dueno_id", userId);

                        if (errBarNombre) {
                            throw new Error(errBarNombre.message);
                        }
                    }
                }
            } else if (logoUrlFinal && logoUrlFinal !== barberia?.logo_url) {
                const { error: errLogoOnly } = await supabase
                    .from("barberias")
                    .update({ logo_url: logoUrlFinal })
                    .eq("dueno_id", userId);

                if (errLogoOnly) {
                    throw new Error(errLogoOnly.message);
                }
            }

            setBarberia((prev) => ({
                ...(prev || {}),
                nombre: nombreBar,
                meta_cortes: metaCortesNum,
                logo_url: logoUrlFinal,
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
                text: "Se actualizaron los datos de la barbería, el logo y del barbero.",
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
                                            disabled={loading || guardando}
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
                                        disabled={loading || guardando}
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
                                        disabled={loading || guardando}
                                        placeholder="Dejá igual si no querés cambiarlo"
                                        onChange={(e) => setNombreBarbero(e.target.value)}
                                    />
                                    {!loading && nombreBarberoInicial && nombreBarbero !== nombreBarberoInicial && (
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
                                        disabled={loading || guardando}
                                        placeholder="10"
                                        onChange={(e) => setMetaCortes(e.target.value)}
                                    />
                                </div>

                                <div className="section-actions">
                                    <button
                                        type="submit"
                                        className="koin-btn"
                                        id="btn-guardar-config-barberia"
                                        disabled={loading || guardando}
                                    >
                                        {guardando ? "Guardando..." : "Confirmar cambios"}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}