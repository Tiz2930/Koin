import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { supabase } from "../../lib/supabase";
import { capturarBarberiaQrDesdeUrl } from "../../lib/qrBarberia";
import userIcon from "../../assets/userLogin/user.svg";
import lockIcon from "../../assets/userLogin/lock.svg";
import "./Login.css";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";

const SWAL_BASE = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24",
};

function mostrarAlerta(titulo, texto, icon = "error") {
    return Swal.fire({
        ...SWAL_BASE,
        title: titulo,
        text: texto,
        icon,
        confirmButtonText: "Aceptar",
    });
}

function normalizarUsuario(valor) {
    return String(valor || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, "");
}

export default function Login() {
    useDocumentTitle("Iniciar sesión - Koin");

    const navigate = useNavigate();

    const [usuario, setUsuario] = useState("");
    const [password, setPassword] = useState("");
    const [mostrarPassword, setMostrarPassword] = useState(false);
    const [recordar, setRecordar] = useState(false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        capturarBarberiaQrDesdeUrl();

        const guardado = localStorage.getItem("koin_recordar_usuario");
        if (guardado) {
            setUsuario(guardado);
            setRecordar(true);
        }
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();

        const usuarioLimpio = normalizarUsuario(usuario);

        if (!usuarioLimpio || !password) {
            await mostrarAlerta(
                "Campos incompletos",
                "Completá tu usuario y contraseña.",
                "warning"
            );
            return;
        }

        const emailTecnico = `u_${usuarioLimpio}@koin.local`;
        setLoading(true);

        try {
            const { data: authData, error: authError } =
                await supabase.auth.signInWithPassword({
                    email: emailTecnico,
                    password,
                });

            if (authError || !authData?.user) {
                await mostrarAlerta(
                    "Acceso denegado",
                    "Usuario o contraseña incorrectos.",
                    "error"
                );
                return;
            }

            const userId = authData.user.id;

            let { data: perfil, error: perfilError } = await supabase
                .from("perfiles")
                .select("id, usuario, rol")
                .eq("id", userId)
                .maybeSingle();

            if (perfilError) {
                console.error("Error leyendo perfiles:", perfilError);
                await mostrarAlerta(
                    "Error de perfil",
                    "Error al consultar el perfil: " + perfilError.message,
                    "error"
                );
                return;
            }

            if (!perfil) {
                const { data: barberiaPropia } = await supabase
                    .from("barberias")
                    .select("id")
                    .eq("dueno_id", userId)
                    .maybeSingle();

                const rolInferido = barberiaPropia
                    ? "barbero"
                    : authData.user.user_metadata?.rol === "barbero"
                        ? "barbero"
                        : "cliente";

                const { data: insertado, error: insertErr } = await supabase
                    .from("perfiles")
                    .upsert(
                        {
                            id: userId,
                            usuario: usuarioLimpio,
                            numero: authData.user.user_metadata?.numero || "",
                            rol: rolInferido,
                        },
                        { onConflict: "id" }
                    )
                    .select("id, usuario, rol")
                    .single();

                if (insertErr || !insertado) {
                    console.error("Error creando perfil en login:", insertErr);
                    await mostrarAlerta(
                        "Perfil no disponible",
                        "No se encontró ni pudo crearse tu perfil: " +
                            (insertErr?.message || "sin detalle"),
                        "error"
                    );
                    return;
                }

                perfil = insertado;
            }

            if (recordar) {
                localStorage.setItem("koin_recordar_usuario", usuarioLimpio);
            } else {
                localStorage.removeItem("koin_recordar_usuario");
            }

            if (perfil.rol === "barbero") {
                navigate("/panel-control", { replace: true });
            } else {
                navigate("/cliente-panel", { replace: true });
            }
        } catch (err) {
            console.error("Error inesperado en login:", err);
            await mostrarAlerta(
                "Error inesperado",
                err?.message || "Ocurrió un problema al iniciar sesión.",
                "error"
            );
        } finally {
            setLoading(false);
        }
    };

    const usuarioNormalizado = normalizarUsuario(usuario);

    return (
        <div className="panel-login">
            <div className="wrapper">
                <form onSubmit={handleSubmit}>
                    <h1>
                        <span>K</span>OIN
                    </h1>
                    <h3>Login</h3>

                    <div className="input-box">
                        <img src={userIcon} alt="" />
                        <input
                            type="text"
                            name="usuario"
                            placeholder="Nombre de usuario"
                            value={usuario}
                            onChange={(e) => setUsuario(e.target.value)}
                            autoComplete="username"
                            disabled={loading}
                            required
                        />
                    </div>

                    <div className="input-box">
                        <img src={lockIcon} alt="" />
                        <input
                            type={mostrarPassword ? "text" : "password"}
                            name="password"
                            placeholder="Contraseña"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="current-password"
                            disabled={loading}
                            required
                        />
                    </div>

                    <div className="password-actions">
                        <button
                            type="button"
                            className="toggle-password"
                            onClick={() => setMostrarPassword((prev) => !prev)}
                            disabled={loading}
                            aria-pressed={mostrarPassword}
                        >
                            {mostrarPassword
                                ? "Ocultar contraseña"
                                : "Mostrar contraseña"}
                        </button>
                    </div>

                    <div className="recordar">
                        <label>
                            <input
                                type="checkbox"
                                checked={recordar}
                                disabled={loading}
                                onChange={(e) => setRecordar(e.target.checked)}
                            />
                            Recordar
                        </label>
                        <Link
                            to="/recuperar-password"
                            state={{ usuario: usuarioNormalizado }}
                        >
                            Te olvidaste la contraseña?
                        </Link>
                    </div>

                    <button className="btn" type="submit" disabled={loading}>
                        {loading ? "Ingresando..." : "Iniciar sesion"}
                    </button>

                    <div className="registro">
                        <p>
                            No tenes cuenta?{" "}
                            <Link to={`/register${window.location.search || ""}`}>
                                Registrarse
                            </Link>
                        </p>
                    </div>
                </form>
            </div>
        </div>
    );
}