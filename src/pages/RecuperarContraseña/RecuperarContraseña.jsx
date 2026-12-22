import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { supabase } from "../../lib/supabase";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import "../Login/Login.css";
import "./RecuperarContraseña.css";

const SWAL_BASE = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24",
};

function normalizarUsuario(valor) {
    return String(valor || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, "");
}

async function extraerErrorFunction(error, data) {
    if (data?.error) return String(data.error);

    if (error?.context) {
        try {
            const payload = await error.context.clone().json();
            if (payload?.error) return String(payload.error);
            if (payload?.message) return String(payload.message);
        } catch {
            try {
                const texto = await error.context.clone().text();
                if (texto) return texto;
            } catch {
                // Ignorar si el cuerpo ya fue consumido
            }
        }
    }

    return error?.message || "Verificá el código o que la Edge Function restablecer-password esté desplegada.";
}

export default function RecuperarPassword() {
    useDocumentTitle("Recuperar contraseña - Koin");
    const navigate = useNavigate();
    const location = useLocation();

    const [paso, setPaso] = useState("solicitar"); // "solicitar" | "cambiar"
    const [usuario, setUsuario] = useState(() =>
        normalizarUsuario(location.state?.usuario || "")
    );
    const [telefono, setTelefono] = useState("");
    const [codigo, setCodigo] = useState("");
    const [nuevaPassword, setNuevaPassword] = useState("");
    const [repetirPassword, setRepetirPassword] = useState("");
    const [mostrarPassword, setMostrarPassword] = useState(false);
    const [codigoDemo, setCodigoDemo] = useState("");
    const [enviando, setEnviando] = useState(false);

    const handleSolicitarCodigo = async (e) => {
        e.preventDefault();

        const usuarioLimpio = normalizarUsuario(usuario);
        const telLimpio = telefono.replace(/\D/g, "").trim();

        if (usuarioLimpio.length < 2) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "Usuario inválido",
                text: "Ingresá tu nombre de usuario.",
                icon: "warning",
            });
            return;
        }

        if (!/^\d{5,15}$/.test(telLimpio)) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "Teléfono inválido",
                text: "Ingresá el número registrado en tu perfil (5 a 15 dígitos).",
                icon: "warning",
            });
            return;
        }

        setEnviando(true);
        try {
            const { data, error } = await supabase.rpc(
                "solicitar_recuperacion_password",
                {
                    p_usuario: usuarioLimpio,
                    p_numero: telLimpio,
                }
            );

            if (error || !data?.ok) {
                await Swal.fire({
                    ...SWAL_BASE,
                    title: "No se pudo verificar",
                    text:
                        error?.message ||
                        data?.error ||
                        "Revisá que exista la función solicitar_recuperacion_password y coincidan tus datos.",
                    icon: "error",
                });
                return;
            }

            setUsuario(usuarioLimpio);
            setCodigo("");
            setCodigoDemo(data?.codigo_demo ? String(data.codigo_demo) : "");
            setPaso("cambiar");
        } finally {
            setEnviando(false);
        }
    };

    const handleCambiarPassword = async (e) => {
        e.preventDefault();

        const usuarioLimpio = normalizarUsuario(usuario);
        const codigoLimpio = codigo.replace(/\D/g, "").trim();

        if (!/^\d{6}$/.test(codigoLimpio)) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "Código inválido",
                text: "Ingresá el código de 6 dígitos.",
                icon: "warning",
            });
            return;
        }

        if (nuevaPassword.length < 6) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "Contraseña muy corta",
                text: "Usá al menos 6 caracteres.",
                icon: "warning",
            });
            return;
        }

        if (nuevaPassword !== repetirPassword) {
            await Swal.fire({
                ...SWAL_BASE,
                title: "No coinciden",
                text: "Las contraseñas no coinciden.",
                icon: "warning",
            });
            return;
        }

        setEnviando(true);
        try {
            const { data, error } = await supabase.functions.invoke(
                "restablecer-password",
                {
                    body: {
                        usuario: usuarioLimpio,
                        codigo: codigoLimpio,
                        nuevaPassword,
                    },
                }
            );

            if (error || !data?.ok) {
                const mensajeError = await extraerErrorFunction(error, data);
                await Swal.fire({
                    ...SWAL_BASE,
                    title: "No se pudo cambiar",
                    text: mensajeError,
                    icon: "error",
                });
                return;
            }

            await Swal.fire({
                ...SWAL_BASE,
                title: "Contraseña actualizada",
                text: "Ya podés iniciar sesión con tu nueva contraseña.",
                icon: "success",
            });

            navigate("/", { replace: true });
        } finally {
            setEnviando(false);
        }
    };

    return (
        <div className="panel-login recuperar-password-page">
            <div className="wrapper">
                {paso === "solicitar" ? (
                    <form onSubmit={handleSolicitarCodigo}>
                        <h1>
                            <span>K</span>OIN
                        </h1>
                        <h3>Recuperar contraseña</h3>
                        <p className="recuperar-subtitulo">
                            Verificá tu usuario y teléfono para generar un código de cambio.
                        </p>

                        <div className="input-box">
                            <input
                                type="text"
                                name="usuario"
                                placeholder="Nombre de usuario"
                                value={usuario}
                                onChange={(e) => setUsuario(e.target.value)}
                                autoComplete="username"
                                disabled={enviando}
                                required
                            />
                        </div>

                        <div className="input-box">
                            <input
                                type="text"
                                name="telefono"
                                placeholder="Teléfono registrado (ej: 2284551234)"
                                inputMode="numeric"
                                maxLength={15}
                                value={telefono}
                                onChange={(e) =>
                                    setTelefono(e.target.value.replace(/\D/g, "").slice(0, 15))
                                }
                                autoComplete="tel"
                                disabled={enviando}
                                required
                            />
                        </div>

                        <button className="btn" type="submit" disabled={enviando}>
                            {enviando ? "Verificando..." : "Generar código"}
                        </button>

                        <div className="registro">
                            <p>
                                ¿Ya la recordaste? <Link to="/">Volver al login</Link>
                            </p>
                        </div>
                    </form>
                ) : (
                    <form onSubmit={handleCambiarPassword}>
                        <h1>
                            <span>K</span>OIN
                        </h1>
                        <h3>Nueva contraseña</h3>
                        <p className="recuperar-subtitulo">
                            Cuenta: <b>{normalizarUsuario(usuario)}</b>
                        </p>

                        {codigoDemo && (
                            <div className="recuperar-aviso">
                                Código de prueba: <b>{codigoDemo}</b> (válido 15 min)
                            </div>
                        )}

                        <div className="input-box">
                            <input
                                type="text"
                                name="codigo"
                                placeholder="Código de 6 dígitos"
                                inputMode="numeric"
                                maxLength={6}
                                value={codigo}
                                onChange={(e) =>
                                    setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))
                                }
                                disabled={enviando}
                                required
                            />
                        </div>

                        <div className="input-box">
                            <input
                                type={mostrarPassword ? "text" : "password"}
                                name="nuevaPassword"
                                placeholder="Nueva contraseña (mín. 6)"
                                value={nuevaPassword}
                                onChange={(e) => setNuevaPassword(e.target.value)}
                                autoComplete="new-password"
                                disabled={enviando}
                                required
                            />
                        </div>

                        <div className="input-box">
                            <input
                                type={mostrarPassword ? "text" : "password"}
                                name="repetirPassword"
                                placeholder="Repetir nueva contraseña"
                                value={repetirPassword}
                                onChange={(e) => setRepetirPassword(e.target.value)}
                                autoComplete="new-password"
                                disabled={enviando}
                                required
                            />
                        </div>

                        <div className="password-actions">
                            <button
                                type="button"
                                className="toggle-password"
                                onClick={() => setMostrarPassword((prev) => !prev)}
                                disabled={enviando}
                            >
                                <i
                                    className={`bi ${
                                        mostrarPassword ? "bi-eye-slash" : "bi-eye"
                                    }`}
                                    aria-hidden="true"
                                />
                                <span>
                                    {mostrarPassword
                                        ? "Ocultar contraseñas"
                                        : "Mostrar contraseñas"}
                                </span>
                            </button>
                        </div>

                        <button className="btn" type="submit" disabled={enviando}>
                            {enviando ? "Guardando..." : "Cambiar contraseña"}
                        </button>

                        <div className="registro">
                            <p>
                                <a
                                    href="#"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        setPaso("solicitar");
                                    }}
                                >
                                    Volver atrás
                                </a>
                            </p>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}