import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { supabase } from "../../lib/supabase";
import {
    capturarBarberiaQrDesdeUrl,
    guardarAvisoQr,
    limpiarBarberiaQrPendiente,
    obtenerBarberiaQrPendiente,
} from "../../lib/qrBarberia";
import userIcon from "../../assets/userLogin/user.svg";
import numberIcon from "../../assets/userLogin/number.svg";
import lockIcon from "../../assets/userLogin/lock.svg";
import "../Login/Login.css";
import "./Register.css";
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

function normalizarTelefonoAr(valor) {
    let digitos = String(valor || "").replace(/\D/g, "");
    if (digitos.startsWith("00")) digitos = digitos.slice(2);
    if (digitos.startsWith("549") && digitos.length >= 12) {
        digitos = digitos.slice(3);
    } else if (digitos.startsWith("54") && digitos.length >= 12) {
        digitos = digitos.slice(2);
    }
    if (digitos.startsWith("0")) digitos = digitos.slice(1);
    return digitos.slice(0, 11);
}

function validarTelefonoReal(digitos) {
    if (!/^\d{10,11}$/.test(digitos)) {
        return "Ingresá un celular válido con código de área (10 dígitos, ej: 2284551234).";
    }
    if (/^(\d)\1+$/.test(digitos)) {
        return "El número de teléfono no parece real.";
    }
    if (digitos.startsWith("0") || digitos.startsWith("15")) {
        return "Escribí el celular sin 0 ni 15 (ej: 2284551234).";
    }
    const secuenciasInvalidas = ["1234567890", "0123456789", "9876543210"];
    if (secuenciasInvalidas.some((seq) => digitos.includes(seq))) {
        return "El número de teléfono no parece real.";
    }
    return null;
}

function traducirErrorDuplicado(err) {
    const msg = `${err?.message || ""} ${err?.details || ""}`.toLowerCase();
    if (err?.code === "23505" || msg.includes("duplicate key") || msg.includes("unique")) {
        if (msg.includes("numero") || msg.includes("telefono")) {
            return "Ese número de teléfono ya está registrado en otra cuenta.";
        }
        if (msg.includes("usuario")) {
            return "Ese nombre de usuario ya está en uso.";
        }
        return "Ya existe un perfil con ese usuario o número de teléfono.";
    }
    return null;
}

export default function Register() {
    useDocumentTitle("Crear cuenta - Koin");

    const navigate = useNavigate();

    const [usuario, setUsuario] = useState("");
    const [telefono, setTelefono] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [mostrarPassword, setMostrarPassword] = useState(false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        capturarBarberiaQrDesdeUrl();
    }, []);

    const handleTelefonoChange = (e) => {
        setTelefono(normalizarTelefonoAr(e.target.value));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const usuarioLimpio = usuario
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9._-]/g, "");
        const telefonoLimpio = normalizarTelefonoAr(telefono);

        if (!usuarioLimpio || !telefonoLimpio || !password) {
            await mostrarAlerta(
                "Campos incompletos",
                "Completá usuario, número y contraseña.",
                "warning"
            );
            return;
        }

        const errorTel = validarTelefonoReal(telefonoLimpio);
        if (errorTel) {
            await mostrarAlerta("Teléfono inválido", errorTel, "warning");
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
            const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
                email: emailTecnico,
                password,
                options: {
                    data: {
                        usuario: usuarioLimpio,
                        numero: telefonoLimpio,
                        rol: "cliente",
                    },
                },
            });

            if (signUpError) {
                const msgDup = traducirErrorDuplicado(signUpError);
                await mostrarAlerta(
                    "No se pudo registrar",
                    msgDup || signUpError.message,
                    "error"
                );
                return;
            }

            const userId = signUpData.user?.id;
            if (!userId) {
                await mostrarAlerta(
                    "Confirmación pendiente",
                    "Revisá que 'Confirm email' esté desactivado en Supabase Auth.",
                    "info"
                );
                return;
            }

            let sessionActiva = signUpData.session;
            if (!sessionActiva) {
                const { data: loginRes, error: loginErr } =
                    await supabase.auth.signInWithPassword({
                        email: emailTecnico,
                        password,
                    });
                if (loginErr || !loginRes?.session) {
                    await mostrarAlerta(
                        "Sesión no iniciada",
                        loginErr?.message ||
                        "Cuenta creada, pero no se pudo abrir sesión automática.",
                        "warning"
                    );
                    return;
                }
                sessionActiva = loginRes.session;
            }

            const { error: perfilError } = await supabase.from("perfiles").upsert(
                {
                    id: userId,
                    usuario: usuarioLimpio,
                    numero: telefonoLimpio,
                    rol: "cliente",
                },
                { onConflict: "id" }
            );

            if (perfilError) {
                const msgDup = traducirErrorDuplicado(perfilError);
                await mostrarAlerta(
                    "Perfil incompleto",
                    msgDup || "Cuenta creada, pero falló al guardar el perfil: " + perfilError.message,
                    "error"
                );
                return;
            }

            const codigoQr = obtenerBarberiaQrPendiente();
            if (codigoQr) {
                const { data: rpcData, error: rpcError } = await supabase.rpc(
                    "vincular_barberia_qr",
                    { p_codigo: codigoQr }
                );
                console.log("vincular_barberia_qr en Register:", {
                    codigoQr,
                    rpcData,
                    rpcError,
                });

                if (rpcError || !rpcData?.ok) {
                    await mostrarAlerta(
                        "Cuenta creada, QR pendiente",
                        rpcError?.message ||
                        rpcData?.error ||
                        "No se pudo vincular la barbería del QR todavía.",
                        "warning"
                    );
                } else {
                    limpiarBarberiaQrPendiente();
                    guardarAvisoQr({
                        barberiaId: rpcData.barberia_id,
                        nombre: rpcData.nombre || "la barbería",
                        yaEstaba: Boolean(rpcData.ya_vinculado),
                    });
                }
            }

            navigate("/cliente-panel", { replace: true });
        } catch (err) {
            console.error("Error en registro de cliente:", err);
            await mostrarAlerta(
                "Error inesperado",
                err?.message || "No se pudo completar el registro.",
                "error"
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="panel-login panel-register">
            <div className="wrapper">
                <form onSubmit={handleSubmit}>
                    <h1>
                        <span>K</span>OIN
                    </h1>
                    <h3>Registro</h3>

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
                        <img src={numberIcon} alt="" />
                        <input
                            type="tel"
                            name="telefono"
                            inputMode="numeric"
                            maxLength={11}
                            placeholder="Celular sin 0 ni 15 (ej: 2284551234)"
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
                            name="password"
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
                            name="confirmPassword"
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
                        {loading ? "Creando cuenta..." : "Crear cuenta"}
                    </button>

                    <div className="registro">
                        <p>
                            ¿Ya tenés cuenta?{" "}
                            <Link to={`/${window.location.search || ""}`}>
                                Iniciar sesión
                            </Link>
                        </p>
                    </div>
                </form>
            </div>
        </div>
    );
}