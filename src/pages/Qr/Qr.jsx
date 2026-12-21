import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { QRCodeCanvas } from "qrcode.react";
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
import "../BarberoPanel/BarberoPanel.css";
import "./Qr.css";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";

const SWAL_BASE = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24",
};

export default function QrBarberia() {
    useDocumentTitle("Código QR - Koin");
    const navigate = useNavigate();
    const qrWrapperRef = useRef(null);

    const [menuOpen, setMenuOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [barberia, setBarberia] = useState(null);

    useEffect(() => {
        let active = true;

        async function cargarBarberia() {
            try {
                const {
                    data: { session },
                } = await supabase.auth.getSession();

                if (!session?.user) {
                    navigate("/", { replace: true });
                    return;
                }

                const { data, error } = await supabase
                    .from("barberias")
                    .select("id, nombre, slug")
                    .eq("dueno_id", session.user.id)
                    .maybeSingle();

                if (error) {
                    console.error("Error cargando barbería para QR:", error.message);
                }

                if (active) {
                    setBarberia(data || null);
                }
            } finally {
                if (active) setLoading(false);
            }
        }

        cargarBarberia();

        const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
            if (event === "SIGNED_OUT") {
                navigate("/", { replace: true });
            }
        });

        return () => {
            active = false;
            authListener?.subscription?.unsubscribe();
        };
    }, [navigate]);

    const enlaceCliente = useMemo(() => {
        if (!barberia?.id) return "";
        const baseUrl = new URL("/cliente-panel", window.location.origin);
        baseUrl.searchParams.set("barberia", barberia.slug || barberia.id);
        return baseUrl.toString();
    }, [barberia]);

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

    const handleCopiarEnlace = async () => {
        if (!enlaceCliente) return;

        try {
            await navigator.clipboard.writeText(enlaceCliente);
            await Swal.fire({
                ...SWAL_BASE,
                title: "Enlace copiado",
                text: "Ya podés compartirlo con tus clientes.",
                icon: "success",
            });
        } catch {
            await Swal.fire({
                ...SWAL_BASE,
                title: "Enlace de la barbería",
                text: enlaceCliente,
                icon: "info",
            });
        }
    };

    const handleDescargarQr = () => {
        if (!barberia?.id) return;
        const canvas = qrWrapperRef.current?.querySelector("canvas");
        if (!canvas) return;

        const dataUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = `koin-qr-${barberia.slug || barberia.id}.png`;
        a.click();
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
                        <h1>Código QR de la barbería</h1>

                        <div className="insights centered-insights">
                            <div className="qr">
                                <img src={qrIcon} alt="" />
                                <div className="middle">
                                    <div className="left">
                                        <h3
                                            id="qr-nombre-barberia"
                                            className={loading ? "skeleton skeleton-line" : undefined}
                                        >
                                            {loading
                                                ? "QR de fidelización"
                                                : barberia?.nombre
                                                    ? `QR — ${barberia.nombre}`
                                                    : "Sin barbería configurada"}
                                        </h3>

                                        <div
                                            id="qr-canvas-box"
                                            ref={qrWrapperRef}
                                            className={
                                                loading ? "qr-canvas-box skeleton" : "qr-canvas-box"
                                            }
                                        >
                                            {!loading && enlaceCliente && (
                                                <QRCodeCanvas
                                                    value={enlaceCliente}
                                                    size={176}
                                                    bgColor="#F8F6EF"
                                                    fgColor="#000000"
                                                    level="M"
                                                />
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <p className="section-link-box">
                                    Enlace de clientes:{" "}
                                    <strong
                                        id="qr-url-texto"
                                        className={loading ? "skeleton skeleton-line" : undefined}
                                    >
                                        {loading
                                            ? "Cargando enlace..."
                                            : enlaceCliente ||
                                            "Completá el nombre de tu barbería en Configuración."}
                                    </strong>
                                </p>

                                <div className="section-actions">
                                    <button
                                        type="button"
                                        className="koin-btn"
                                        id="btn-copiar-qr"
                                        disabled={loading || !enlaceCliente}
                                        onClick={handleCopiarEnlace}
                                    >
                                        Copiar enlace
                                    </button>
                                    <button
                                        type="button"
                                        className="koin-btn-outline"
                                        id="btn-descargar-qr"
                                        disabled={loading || !enlaceCliente}
                                        onClick={handleDescargarQr}
                                    >
                                        Descargar QR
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