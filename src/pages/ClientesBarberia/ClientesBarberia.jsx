import { useCallback, useEffect, useMemo, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { supabase } from "../../lib/supabase";
import { confirmarYEliminarCliente } from "../../lib/cuentaAcciones";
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
import "../BarberoPanel/BarberoPanel.css";
import "./ClientesBarberia.css";

const SWAL_BASE = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24",
};

export default function ClientesBarberia() {
    useDocumentTitle("Clientes de la barbería - Koin");
    const navigate = useNavigate();

    const [menuOpen, setMenuOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [busqueda, setBusqueda] = useState("");
    const [barberia, setBarberia] = useState(null);
    const [clientes, setClientes] = useState([]);
    const [eliminandoId, setEliminandoId] = useState(null);
    const [errorMsg, setErrorMsg] = useState("");

    const cargarClientes = useCallback(async (barberiaId) => {
        if (!barberiaId) {
            setClientes([]);
            return;
        }

        setErrorMsg("");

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
                    avatar_url: (r.avatar_url || "").trim(),
                    cortes: Number(r.cortes ?? 0),
                    total_cortes: Number(r.total_cortes ?? 0),
                    canjes: Number(r.canjes ?? 0),
                }))
            );
            return;
        }

        const [{ data: vinculos, error: errVinc }, { data: fidRows }] =
            await Promise.all([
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

        if (errVinc) {
            setErrorMsg(errVinc.message);
            setClientes([]);
            return;
        }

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

        let perfilesRows = [];
        const resAvatar = await supabase
            .from("perfiles")
            .select("id, usuario, numero, avatar_url")
            .in("id", ids);

        if (!resAvatar.error && Array.isArray(resAvatar.data)) {
            perfilesRows = resAvatar.data;
        } else {
            const resBase = await supabase
                .from("perfiles")
                .select("id, usuario, numero")
                .in("id", ids);
            perfilesRows = resBase.data || [];
        }

        const perfilMap = new Map(perfilesRows.map((p) => [p.id, p]));

        setClientes(
            ids.map((clienteId) => {
                const p = perfilMap.get(clienteId);
                const f = fidMap.get(clienteId);
                return {
                    cliente_id: clienteId,
                    usuario: (p?.usuario || `Cliente (${clienteId.slice(0, 6)})`).trim(),
                    numero: (p?.numero || "").trim(),
                    avatar_url: (p?.avatar_url || "").trim(),
                    cortes: Number(f?.cortes ?? 0),
                    total_cortes: Number(f?.total_cortes ?? 0),
                    canjes: Number(f?.canjes ?? 0),
                };
            })
        );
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

                const { data: barRow } = await supabase
                    .from("barberias")
                    .select("id, nombre, meta_cortes")
                    .eq("dueno_id", session.user.id)
                    .maybeSingle();

                if (!active) return;

                setBarberia(barRow || null);

                if (barRow?.id) {
                    await cargarClientes(barRow.id);
                }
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
    }, [cargarClientes, navigate]);

    const clientesFiltrados = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        if (!q) return clientes;
        return clientes.filter(
            (c) =>
                c.usuario.toLowerCase().includes(q) ||
                c.numero.toLowerCase().includes(q) ||
                c.cliente_id.toLowerCase().includes(q)
        );
    }, [busqueda, clientes]);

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

    const handleEliminarCliente = async (cliente) => {
        if (!barberia?.id || !cliente?.cliente_id) return;
        setEliminandoId(cliente.cliente_id);

        try {
            let ok = false;
            if (typeof confirmarYEliminarCliente === "function") {
                ok = await confirmarYEliminarCliente(
                    barberia.id,
                    cliente.cliente_id,
                    cliente.usuario
                );
            } else {
                const res = await Swal.fire({
                    ...SWAL_BASE,
                    title: `Quitar a ${cliente.usuario}?`,
                    text: "Se eliminará su vínculo y fidelidad en esta barbería.",
                    icon: "warning",
                    showCancelButton: true,
                    confirmButtonText: "Sí, eliminar",
                    cancelButtonText: "Cancelar",
                });
                if (!res.isConfirmed) return;

                await supabase
                    .from("fidelidad_clientes")
                    .delete()
                    .eq("barberia_id", barberia.id)
                    .eq("cliente_id", cliente.cliente_id);

                const { error } = await supabase
                    .from("cliente_barberias")
                    .delete()
                    .eq("barberia_id", barberia.id)
                    .eq("cliente_id", cliente.cliente_id);

                if (error) throw error;
                ok = true;
            }

            if (ok) {
                await cargarClientes(barberia.id);
            }
        } catch (err) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "No se pudo eliminar",
                text: err?.message || "Revisá las políticas RLS de Supabase.",
                icon: "error",
            });
        } finally {
            setEliminandoId(null);
        }
    };

    const metaRef = Number(barberia?.meta_cortes) || 10;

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

                <main className="dash-main clientes-barberia-main">
                    <div className="clientes-header">
                        <div>
                            <h1>Clientes de {barberia?.nombre || "tu barbería"}</h1>
                            <p className="clientes-subtitle">
                                Administrá los clientes vinculados y quitá los que ya no correspondan.
                            </p>
                        </div>
                        <span className="clientes-badge">
                            {loading ? "..." : `${clientes.length} clientes`}
                        </span>
                    </div>

                    <div className="clientes-toolbar">
                        <input
                            type="search"
                            className="clientes-search"
                            placeholder="Buscar por nombre o teléfono..."
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            disabled={loading}
                        />
                    </div>

                    {errorMsg && <p className="clientes-error">{errorMsg}</p>}

                    {loading ? (
                        <div className="clientes-list">
                            <div className="cliente-row skeleton" style={{ height: 72 }} />
                            <div className="cliente-row skeleton" style={{ height: 72 }} />
                        </div>
                    ) : clientesFiltrados.length === 0 ? (
                        <div className="clientes-empty">
                            {clientes.length === 0
                                ? "Todavía no hay clientes vinculados a esta barbería."
                                : "No hay clientes que coincidan con la búsqueda."}
                        </div>
                    ) : (
                        <div className="clientes-list">
                            {clientesFiltrados.map((cliente) => (
                                <article className="cliente-row" key={cliente.cliente_id}>
                                    <div className="cliente-info">
                                        <img
                                            src={cliente.avatar_url || defaultUserAvatar}
                                            alt={cliente.usuario}
                                            className="cliente-avatar"
                                        />
                                        <div>
                                            <strong className="cliente-nombre">
                                                {cliente.usuario}
                                            </strong>
                                            <div className="cliente-meta">
                                                Cortes: {cliente.cortes}/{metaRef} · Total:{" "}
                                                {cliente.total_cortes} · Canjes: {cliente.canjes}
                                                {cliente.numero ? ` · Tel: ${cliente.numero}` : ""}
                                            </div>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        className="btn-eliminar-cliente"
                                        disabled={
                                            Boolean(eliminandoId) &&
                                            eliminandoId !== cliente.cliente_id
                                        }
                                        onClick={() => handleEliminarCliente(cliente)}
                                    >
                                        {eliminandoId === cliente.cliente_id
                                            ? "Eliminando..."
                                            : "Eliminar"}
                                    </button>
                                </article>
                            ))}
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}