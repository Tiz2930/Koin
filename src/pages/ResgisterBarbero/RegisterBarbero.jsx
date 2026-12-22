import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { supabase } from "../../lib/supabase";
import keyIcon from "../../assets/userLogin/key.svg";
import userIcon from "../../assets/userLogin/user.svg";
import logoBarberIcon from "../../assets/userLogin/logoBarber.svg";
import numberIcon from "../../assets/userLogin/number.svg";
import lockIcon from "../../assets/userLogin/lock.svg";
import "../Login/Login.css";
import "./RegisterBarbero.css";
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

function generarSlug(valor) {
    return valor
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-");
}

export default function RegisterBarbero() {
    useDocumentTitle("Activar barbería - Koin");

    const navigate = useNavigate();

    const [codigo, setCodigo] = useState("");
    const [usuario, setUsuario] = useState("");
    const [nombreBarberia, setNombreBarberia] = useState("");
    const [telefono, setTelefono] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [mostrarPassword, setMostrarPassword] = useState(false);
    const [loading, setLoading] = useState(false);

    const slugPreview = useMemo(
        () => generarSlug(nombreBarberia) || "tu-barberia",
        [nombreBarberia]
    );

    const handleTelefonoChange = (e) => {
        setTelefono(e.target.value.replace(/\D/g, ""));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const codigoLimpio = codigo.trim().toUpperCase();
        const usuarioLimpio = usuario
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9._-]/g, "");
        const barberiaLimpia = nombreBarberia.trim();
        const telefonoLimpio = telefono.replace(/\D/g, "");

        if (
            !codigoLimpio ||
            !usuarioLimpio ||
            !barberiaLimpia ||
            !telefonoLimpio ||
            !password
        ) {
            await mostrarAlerta(
                "Campos incompletos",
                "Completá todos los campos.",
                "warning"
            );
            return;
        }

        if (password !== confirmPassword) {
            await mostrarAlerta(
                "Contraseñas distintas",
                "Las contraseñas no coinciden.",
                "warning"
            );
            return;
        }

        if (password.length < 6) {
            await mostrarAlerta(
                "Contraseña corta",
                "La contraseña debe tener al menos 6 caracteres.",
                "warning"
            );
            return;
        }

        const emailTecnico = `u_${usuarioLimpio}@koin.local`;
        setLoading(true);

        try {
            // 1. Crea la cuenta en Supabase Auth
            const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
                email: emailTecnico,
                password,
                options: {
                    data: {
                        usuario: usuarioLimpio,
                        numero: telefonoLimpio,
                        rol: "barbero",
                    },
                },
            });

            if (signUpError) {
                await mostrarAlerta(
                    "No se pudo crear la cuenta",
                    signUpError.message,
                    "error"
                );
                return;
            }

            if (!signUpData.user?.id) {
                await mostrarAlerta(
                    "Confirmación pendiente",
                    "Revisá que 'Confirm email' esté desactivado en Supabase Auth.",
                    "info"
                );
                return;
            }

            // 2. Valida el código de activación, asigna rol 'barbero' y crea la barbería
            const { data: rpcData, error: rpcError } = await supabase.rpc(
                "activar_barberia",
                {
                    p_codigo: codigoLimpio,
                    p_usuario: usuarioLimpio,
                    p_numero: telefonoLimpio,
                    p_nombre_barberia: barberiaLimpia,
                }
            );

            if (rpcError) {
                await mostrarAlerta(
                    "Error al activar barbería",
                    rpcError.message,
                    "error"
                );
                return;
            }

            if (rpcData && typeof rpcData === "object" && rpcData.ok === false) {
                await mostrarAlerta(
                    "Código no válido",
                    rpcData.error || "No se pudo activar la barbería con ese código.",
                    "error"
                );
                return;
            }

            navigate("/panel-control", { replace: true });
        } catch (err) {
            console.error("Error en registro de barbero:", err);
            await mostrarAlerta(
                "Error inesperado",
                err?.message || "No se pudo activar la barbería.",
                "error"
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="panel-login panel-register-barbero">
            <div className="wrapper">
                <form onSubmit={handleSubmit} data-role="barbero">
                    <h1>
                        <span>K</span>OIN
                    </h1>
                    <h3>Activar Barbería</h3>

                    <div className="input-box">
                        <img src={keyIcon} alt="" />
                        <input
                            type="text"
                            id="codigo-activacion"
                            placeholder="Código de activación"
                            value={codigo}
                            onChange={(e) => setCodigo(e.target.value)}
                            autoComplete="off"
                            disabled={loading}
                            required
                        />
                    </div>

                    <div className="input-box">
                        <img src={userIcon} alt="" />
                        <input
                            type="text"
                            name="usuario"
                            placeholder="Nombre del barbero o dueño"
                            value={usuario}
                            onChange={(e) => setUsuario(e.target.value)}
                            autoComplete="username"
                            disabled={loading}
                            required
                        />
                    </div>

                    <div className="input-box">
                        <img src={logoBarberIcon} alt="" />
                        <input
                            type="text"
                            id="barberia-nombre"
                            placeholder="Nombre de la barbería"
                            value={nombreBarberia}
                            onChange={(e) => setNombreBarberia(e.target.value)}
                            disabled={loading}
                            required
                        />
                    </div>

                    <p className="slug-preview">
                        URL de tu barbería: <span>{slugPreview}</span>
                    </p>

                    <div className="input-box">
                        <img src={numberIcon} alt="" />
                        <input
                            type="tel"
                            name="telefono"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            placeholder="Número de teléfono"
                            value={telefono}
                            onChange={handleTelefonoChange}
                            autoComplete="tel"
                            disabled={loading}
                            required
                        />
                    </div>

                    <div className="input-box">
                        <img src={lockIcon} alt="" />
                        <input
                            type={mostrarPassword ? "text" : "password"}
                            placeholder="Contraseña"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="new-password"
                            disabled={loading}
                            required
                        />
                    </div>

                    <div className="input-box">
                        <img src={lockIcon} alt="" />
                        <input
                            type={mostrarPassword ? "text" : "password"}
                            placeholder="Confirmar contraseña"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            autoComplete="new-password"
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
                                ? "Ocultar contraseñas"
                                : "Mostrar contraseñas"}
                        </button>
                    </div>

                    <button className="btn" type="submit" disabled={loading}>
                        {loading ? "Activando..." : "Activar y crear barbería"}
                    </button>

                    <div className="registro">
                        <p>
                            ¿Aún no tenés tu plan? <Link to="/">Ver planes</Link>
                        </p>
                    </div>
                </form>
            </div>
        </div>
    );
}