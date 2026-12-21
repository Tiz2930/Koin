import { useEffect, useState } from "react";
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
import "../BarberoPanel/BarberoPanel.css";
import "../Qr/Qr.css";
import "./Pin.css";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";

const SWAL_BASE = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24",
};

export default function PinBarberia() {
    useDocumentTitle("PIN diario - Koin");

    const navigate = useNavigate();

    const [menuOpen, setMenuOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [generando, setGenerando] = useState(false);
    const [userId, setUserId] = useState(null);
    const [barberia, setBarberia] = useState(null);

    useEffect(() => {
        let active = true;

        async function cargarPin() {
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

                const { data: rpcData, error: rpcError } = await supabase.rpc(
                    "obtener_pin_diario"
                );
                const filaRpc = Array.isArray(rpcData) ? rpcData[0] : rpcData;

                if (!rpcError && filaRpc) {
                    if (active) {
                        setBarberia({
                            id: filaRpc.barberia_id || filaRpc.id,
                            nombre: filaRpc.nombre || "Barbería",
                            pin_actual: filaRpc.pin_actual || "----",
                            pin_fecha: filaRpc.pin_fecha || null,
                        });
                    }
                    return;
                }

                const { data: barRow, error: barError } = await supabase
                    .from("barberias")
                    .select("id, nombre, pin_actual, pin_fecha")
                    .eq("dueno_id", uid)
                    .maybeSingle();

                if (barError) {
                    console.error("Error cargando PIN de barbería:", barError.message);
                }

                if (active) {
                    setBarberia(barRow || null);
                }
            } finally {
                if (active) setLoading(false);
            }
        }

        cargarPin();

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

    const handleGenerarPin = async () => {
        if (!barberia?.id || !userId) return;

        setGenerando(true);
        try {
            let pinNuevo = null;
            let fechaNueva = new Date().toLocaleDateString("en-CA");

            const { data: rotada, error: errRotar } = await supabase.rpc(
                "rotar_pin_diario"
            );
            const filaRotada = Array.isArray(rotada) ? rotada[0] : rotada;

            if (!errRotar && filaRotada?.pin_actual) {
                pinNuevo = filaRotada.pin_actual;
                fechaNueva = filaRotada.pin_fecha || fechaNueva;
            } else {
                const candidato = String(Math.floor(1000 + Math.random() * 9000));
                const { data: actualizada, error: errPin } = await supabase
                    .from("barberias")
                    .update({
                        pin_actual: candidato,
                        pin_fecha: fechaNueva,
                    })
                    .eq("id", barberia.id)
                    .eq("dueno_id", userId)
                    .select("pin_actual, pin_fecha")
                    .single();

                if (errPin) {
                    throw new Error(errPin.message);
                }

                pinNuevo = actualizada?.pin_actual || candidato;
                fechaNueva = actualizada?.pin_fecha || fechaNueva;
            }

            setBarberia((prev) => ({
                ...prev,
                pin_actual: pinNuevo,
                pin_fecha: fechaNueva,
            }));

            await Swal.fire({
                ...SWAL_BASE,
                title: "Nuevo PIN generado",
                text: `El PIN activo de ${barberia.nombre} ahora es ${pinNuevo}.`,
                icon: "success",
            });
        } catch (err) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "Error al generar PIN",
                text: err.message || "No se pudo actualizar el PIN.",
                icon: "error",
            });
        } finally {
            setGenerando(false);
        }
    };

    const handleCopiarPin = async () => {
        const pinTexto = (barberia?.pin_actual || "").trim();
        if (!pinTexto || pinTexto === "----") return;

        try {
            await navigator.clipboard.writeText(pinTexto);
            await Swal.fire({
                ...SWAL_BASE,
                title: "PIN copiado",
                text: `Código ${pinTexto} copiado al portapapeles.`,
                icon: "success",
                timer: 1400,
                showConfirmButton: false,
            });
        } catch {
            await Swal.fire({
                ...SWAL_BASE,
                title: "PIN activo",
                text: `Tu PIN actual es ${pinTexto}.`,
                icon: "info",
            });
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
                        <h1>Gestión de PIN</h1>

                        <div className="insights centered-insights">
                            <div className="pin">
                                <img src={pinIcon} alt="" />
                                <div className="middle">
                                    <div className="left">
                                        <h3>PIN activo hoy</h3>
                                        <h1
                                            id="pin-actual"
                                            className={loading ? "skeleton skeleton-num" : undefined}
                                        >
                                            {loading ? "0000" : barberia?.pin_actual || "----"}
                                        </h1>
                                    </div>
                                </div>

                                {!loading && barberia?.pin_fecha && (
                                    <p className="pin-fecha-meta">
                                        Vigente: <strong>{barberia.pin_fecha}</strong>
                                    </p>
                                )}

                                <p className="pin-card-helper">
                                    Los clientes usan este código en el local para sumar su corte
                                    del día (1 por jornada).
                                </p>

                                <div className="section-actions">
                                    <button
                                        type="button"
                                        className="koin-btn"
                                        id="btn-generar-pin"
                                        disabled={loading || generando || !barberia?.id}
                                        onClick={handleGenerarPin}
                                    >
                                        {generando ? "Generando..." : "Generar nuevo PIN"}
                                    </button>
                                    <button
                                        type="button"
                                        className="koin-btn-outline"
                                        id="btn-copiar-pin"
                                        disabled={
                                            loading ||
                                            !barberia?.pin_actual ||
                                            barberia.pin_actual === "----"
                                        }
                                        onClick={handleCopiarPin}
                                    >
                                        Copiar PIN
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