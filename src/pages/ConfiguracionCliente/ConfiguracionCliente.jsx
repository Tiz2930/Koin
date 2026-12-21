import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { supabase } from "../../lib/supabase";
import { confirmarYEliminarCuenta } from "../../lib/cuentaAcciones";
import logoKoin from "../../assets/dashboard/logo.png";
import closeIcon from "../../assets/dashboard/close.svg";
import dashboardIcon from "../../assets/dashboard/dashboard.svg";
import settingsIcon from "../../assets/dashboard/settings.svg";
import logoutIcon from "../../assets/dashboard/logout.svg";
import menuIcon from "../../assets/dashboard/menu.svg";
import defaultUserAvatar from "../../assets/userLogin/user.svg";
import "../BarberoPanel/BarberoPanel.css";
import "./ConfiguracionCliente.css";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";

const SWAL_BASE = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24",
};

const FORMATOS_PERMITIDOS = ["image/png", "image/jpeg", "image/webp"];
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export default function ConfiguracionUsuario() {
    useDocumentTitle("Configuración de perfil - Koin");
    const navigate = useNavigate();
    const previewUrlRef = useRef(null);

    const [menuOpen, setMenuOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [eliminando, setEliminando] = useState(false);

    const [userId, setUserId] = useState(null);
    const [perfilInicial, setPerfilInicial] = useState({
        usuario: "",
        numero: "",
        avatar_url: "",
    });

    const [usuario, setUsuario] = useState("");
    const [telefono, setTelefono] = useState("");
    const [archivoAvatar, setArchivoAvatar] = useState(null);
    const [previewAvatar, setPreviewAvatar] = useState(defaultUserAvatar);

    useEffect(() => {
        let active = true;

        async function cargarPerfil() {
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

                let dataPerfil = null;
                const conAvatar = await supabase
                    .from("perfiles")
                    .select("id, usuario, numero, rol, avatar_url")
                    .eq("id", uid)
                    .maybeSingle();

                if (!conAvatar.error) {
                    dataPerfil = conAvatar.data;
                } else {
                    const sinAvatar = await supabase
                        .from("perfiles")
                        .select("id, usuario, numero, rol")
                        .eq("id", uid)
                        .maybeSingle();
                    dataPerfil = sinAvatar.data;
                }

                const emailFallback = (session.user.email || "usuario")
                    .replace(/^u_/, "")
                    .replace(/@.*$/, "");

                const inicial = {
                    usuario: (dataPerfil?.usuario || emailFallback).trim(),
                    numero: (dataPerfil?.numero || "").trim(),
                    avatar_url: (dataPerfil?.avatar_url || "").trim(),
                };

                if (!active) return;
                setPerfilInicial(inicial);
                setUsuario(inicial.usuario);
                setTelefono(inicial.numero);
                setPreviewAvatar(inicial.avatar_url || defaultUserAvatar);
            } finally {
                if (active) setLoading(false);
            }
        }

        cargarPerfil();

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

    const handleAvatarChange = (e) => {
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

        if (file.size > MAX_AVATAR_BYTES) {
            Swal.fire({
                ...SWAL_BASE,
                title: "Imagen muy pesada",
                text: "La foto de perfil no puede superar los 2 MB.",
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
        setArchivoAvatar(file);
        setPreviewAvatar(tempUrl);
    };

    const subirAvatar = async (uid, file) => {
        const ext = (file.name.split(".").pop() || "png").toLowerCase();
        const ruta = `${uid}/avatar-${Date.now()}.${ext}`;

        const buckets = ["avatares-usuarios", "logos-barberias"];
        let ultimoError = null;

        for (const bucket of buckets) {
            const { error } = await supabase.storage
                .from(bucket)
                .upload(ruta, file, { cacheControl: "3600", upsert: true });

            if (!error) {
                const { data } = supabase.storage.from(bucket).getPublicUrl(ruta);
                if (data?.publicUrl) return data.publicUrl;
            }
            ultimoError = error;
        }

        throw new Error(ultimoError?.message || "No se pudo subir la foto de perfil.");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!userId) return;

        const usuarioLimpio = usuario
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9._-]/g, "");
        const telefonoLimpio = telefono.replace(/\D/g, "").trim();

        if (usuario.trim() !== "" && usuarioLimpio.length < 2) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "Nombre inválido",
                text: "Ingresá un nombre o usuario válido (mínimo 2 caracteres).",
                icon: "warning",
            });
            return;
        }

        if (telefonoLimpio !== "" && !/^\d{5,15}$/.test(telefonoLimpio)) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "Teléfono inválido",
                text: "Ingresá un número válido (entre 5 y 15 dígitos).",
                icon: "warning",
            });
            return;
        }

        const nombreFinal = usuarioLimpio || perfilInicial.usuario;
        const telefonoFinal = telefonoLimpio || perfilInicial.numero;

        const cambioNombre = nombreFinal !== perfilInicial.usuario;
        const cambioTelefono = telefonoFinal !== perfilInicial.numero;
        const cambioAvatar = Boolean(archivoAvatar);

        if (!cambioNombre && !cambioTelefono && !cambioAvatar) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "Sin cambios",
                text: "Modificá tu nombre, teléfono o foto de perfil antes de confirmar.",
                icon: "info",
            });
            return;
        }

        const confirmacion = await Swal.fire({
            ...SWAL_BASE,
            title: "¿Confirmar cambios?",
            text: "Se actualizarán tus datos en la base de datos.",
            icon: "question",
            showCancelButton: true,
            confirmButtonText: "Confirmar",
            cancelButtonText: "Cancelar",
        });

        if (!confirmacion.isConfirmed) return;

        setGuardando(true);
        try {
            let avatarUrlFinal = perfilInicial.avatar_url;

            if (cambioAvatar) {
                avatarUrlFinal = await subirAvatar(userId, archivoAvatar);
            }

            const payload = {};
            if (cambioNombre) payload.usuario = nombreFinal;
            if (cambioTelefono) payload.numero = telefonoFinal;
            if (cambioAvatar) payload.avatar_url = avatarUrlFinal;

            let { data: actualizada, error } = await supabase
                .from("perfiles")
                .update(payload)
                .eq("id", userId)
                .select()
                .maybeSingle();

            if (error && Object.prototype.hasOwnProperty.call(payload, "avatar_url")) {
                const sinAvatar = { ...payload };
                delete sinAvatar.avatar_url;
                if (Object.keys(sinAvatar).length > 0) {
                    const retry = await supabase
                        .from("perfiles")
                        .update(sinAvatar)
                        .eq("id", userId)
                        .select()
                        .maybeSingle();
                    if (retry.error) throw new Error(retry.error.message);
                    actualizada = retry.data;
                } else {
                    throw new Error(
                        "La columna avatar_url no existe en perfiles en Supabase."
                    );
                }
            } else if (error) {
                throw new Error(error.message);
            }

            if (!actualizada) {
                throw new Error(
                    "No se actualizó ninguna fila en perfiles (verificá políticas RLS)."
                );
            }

            const actualizado = {
                usuario: actualizada.usuario ?? nombreFinal,
                numero: actualizada.numero ?? telefonoFinal,
                avatar_url: actualizada.avatar_url ?? avatarUrlFinal,
            };

            setPerfilInicial(actualizado);
            setUsuario(actualizado.usuario);
            setTelefono(actualizado.numero);
            setPreviewAvatar(actualizado.avatar_url || defaultUserAvatar);
            setArchivoAvatar(null);

            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
                previewUrlRef.current = null;
            }

            await Swal.fire({
                ...SWAL_BASE,
                title: "Cambios confirmados",
                text: "Tus datos se actualizaron en la base de datos.",
                icon: "success",
            });
        } catch (err) {
            console.error("Error guardando configuración de usuario:", err);
            await Swal.fire({
                ...SWAL_BASE,
                title: "No se pudo guardar",
                text: err.message || "Ocurrió un error al actualizar el perfil.",
                icon: "error",
            });
        } finally {
            setGuardando(false);
        }
    };

    const handleEliminarCuenta = async () => {
        setEliminando(true);
        try {
            await confirmarYEliminarCuenta(navigate);
        } finally {
            setEliminando(false);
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
                            to="/cliente-panel"
                            className={({ isActive }) => (isActive ? "active" : undefined)}
                            onClick={() => setMenuOpen(false)}
                        >
                            <img src={dashboardIcon} alt="" />
                            <h3>Mis cortes</h3>
                        </NavLink>

                        <NavLink
                            to="/configuracion-user"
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

                        <div className="config-card centered-config-card">
                            <form id="form-config-usuario" onSubmit={handleSubmit}>
                                <div className="config-field config-logo-box">
                                    <img
                                        id="config-avatar-preview"
                                        src={previewAvatar}
                                        alt="Foto de perfil"
                                        className={
                                            loading
                                                ? "config-logo-preview skeleton"
                                                : "config-logo-preview"
                                        }
                                    />
                                    <div className="config-logo-controls">
                                        <label htmlFor="config-avatar-input">
                                            Foto de perfil (opcional)
                                        </label>
                                        <input
                                            type="file"
                                            id="config-avatar-input"
                                            accept="image/png, image/jpeg, image/webp"
                                            disabled={loading || guardando || eliminando}
                                            onChange={handleAvatarChange}
                                        />
                                        <small className="config-logo-hint">
                                            PNG, JPG o WEBP (máx. 2 MB).
                                        </small>
                                    </div>
                                </div>

                                <div className="config-field">
                                    <label htmlFor="config-usuario-nombre">Nombre</label>
                                    <input
                                        type="text"
                                        id="config-usuario-nombre"
                                        className={loading ? "skeleton" : undefined}
                                        value={usuario}
                                        disabled={loading || guardando || eliminando}
                                        placeholder="Dejá igual si no querés cambiarlo"
                                        onChange={(e) => setUsuario(e.target.value)}
                                    />
                                </div>

                                <div className="config-field">
                                    <label htmlFor="config-usuario-telefono">
                                        Número de teléfono
                                    </label>
                                    <input
                                        type="text"
                                        id="config-usuario-telefono"
                                        className={loading ? "skeleton" : undefined}
                                        inputMode="numeric"
                                        pattern="[0-9]*"
                                        maxLength={15}
                                        value={telefono}
                                        disabled={loading || guardando || eliminando}
                                        placeholder="Ej: 2284551234"
                                        autoComplete="tel"
                                        onChange={(e) =>
                                            setTelefono(e.target.value.replace(/\D/g, "").slice(0, 15))
                                        }
                                    />
                                </div>

                                <div className="section-actions">
                                    <button
                                        type="submit"
                                        className="koin-btn"
                                        id="btn-guardar-config-usuario"
                                        disabled={loading || guardando || eliminando}
                                    >
                                        {guardando ? "Guardando..." : "Confirmar cambios"}
                                    </button>
                                </div>
                            </form>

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
                                    Al eliminar tu cuenta se borrarán tu perfil, cortes y
                                    barberías vinculadas de forma permanente.
                                </p>
                                <button
                                    type="button"
                                    className="koin-btn"
                                    id="btn-eliminar-cuenta"
                                    disabled={loading || guardando || eliminando}
                                    onClick={handleEliminarCuenta}
                                    style={{
                                        backgroundColor: "#b91c1c",
                                        color: "#F8F6EF",
                                    }}
                                >
                                    {eliminando ? "Eliminando..." : "Eliminar cuenta"}
                                </button>
                            </div>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}