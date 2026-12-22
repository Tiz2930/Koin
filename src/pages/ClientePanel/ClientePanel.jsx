import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { supabase } from "../../lib/supabase";
import {
    capturarBarberiaQrDesdeUrl,
    consumirAvisoQr,
    limpiarBarberiaQrPendiente,
    obtenerBarberiaQrPendiente,
} from "../../lib/qrBarberia";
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
import "./ClientePanel.css";

const SWAL_BASE = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24",
};

function formatearFecha(fechaIso) {
    const dObj = fechaIso ? new Date(fechaIso) : new Date();
    if (Number.isNaN(dObj.getTime())) return "-";
    const d = String(dObj.getDate()).padStart(2, "0");
    const m = String(dObj.getMonth() + 1).padStart(2, "0");
    const y = dObj.getFullYear();
    return `${d}-${m}-${y}`;
}

function formatearFechaHora(fechaIso) {
    if (!fechaIso) return "Sin registro";
    const dObj = new Date(fechaIso);
    if (Number.isNaN(dObj.getTime())) return String(fechaIso);
    return dObj.toLocaleString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function calcularVencimientoCortes(shop) {
    if (!shop) return null;
    const dias = Number(shop.vencimientoDias);
    if (!Number.isFinite(dias) || dias <= 0) {
        return {
            estado: "sin_vencimiento",
            texto: "Tus cortes no vencen en esta barbería.",
            badge: "Sin vencimiento",
        };
    }

    if (shop.cortes <= 0 || !shop.ultimoCorteEn) {
        return {
            estado: "inactivo",
            texto: `Regla de la barbería: los cortes vencen a los ${dias} días del último corte.`,
            badge: `Vence a los ${dias}d`,
        };
    }

    const baseDate = new Date(shop.ultimoCorteEn);
    if (Number.isNaN(baseDate.getTime())) {
        return {
            estado: "inactivo",
            texto: `Regla de la barbería: los cortes vencen a los ${dias} días del último corte.`,
            badge: `Vence a los ${dias}d`,
        };
    }

    const venceEn = new Date(baseDate.getTime() + dias * 24 * 60 * 60 * 1000);
    const msRestantes = venceEn.getTime() - Date.now();
    const diasRestantes = Math.ceil(msRestantes / (24 * 60 * 60 * 1000));
    const fechaFormateada = formatearFecha(venceEn.toISOString());

    if (diasRestantes <= 0) {
        return {
            estado: "vencido",
            texto: `Cortes vencidos (el plazo de ${dias} días terminó el ${fechaFormateada}).`,
            badge: "Vencido",
        };
    }

    if (diasRestantes <= 7) {
        return {
            estado: "proximo",
            texto: `Vencen en ${diasRestantes} ${diasRestantes === 1 ? "día" : "días"} (${fechaFormateada}).`,
            badge: `Vence en ${diasRestantes}d`,
        };
    }

    return {
        estado: "vigente",
        texto: `Vencen el ${fechaFormateada} (en ${diasRestantes} días, regla ${dias}d).`,
        badge: `Vence ${fechaFormateada}`,
    };
}

function escapeHtml(texto) {
    return String(texto ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function sumadoHoy(shop) {
    if (!shop?.ultimoCorteEn) return false;
    const hoyStr = new Date().toLocaleDateString("en-CA");
    const ultimoStr = new Date(shop.ultimoCorteEn).toLocaleDateString("en-CA");
    return hoyStr === ultimoStr;
}

function abrirModalDetalleOperacion(detalle) {
    const filas = [
        ["Operación", detalle.actividad || "-"],
        ["Barbería", detalle.barberia || "-"],
        ["Estado", detalle.estado || "-"],
        ["Fecha", detalle.fechaTexto || "-"],
        ["Vencimiento", detalle.vencimientoTexto || "-"],
        ["Cortes actuales", detalle.cortesTexto || "-"],
        ["Total acumulados", detalle.totalCortes ?? "-"],
        ["Canjes realizados", detalle.canjes ?? "-"],
        ["Código de canje", detalle.codigo || "No aplica"],
        ["Referencia / ID", detalle.referencia || "-"],
    ];

    const htmlFilas = filas
        .map(
            ([k, v]) => `
      <div style="display:flex; justify-content:space-between; gap:12px; padding:8px 0; border-bottom:1px solid #2C2A24; text-align:left;">
        <span style="color:#B6B1A5; font-size:0.9rem;">${escapeHtml(k)}</span>
        <strong style="color:#F8F6EF; font-size:0.9rem; word-break:break-word; text-align:right;">${escapeHtml(v)}</strong>
      </div>`
        )
        .join("");

    Swal.fire({
        ...SWAL_BASE,
        title: "Detalle de la operación",
        html: `<div style="margin-top:8px;">${htmlFilas}</div>`,
        confirmButtonText: "Cerrar",
    });
}

function leerCanjesLocales(uid) {
    if (!uid) return {};
    try {
        return JSON.parse(localStorage.getItem(`koin_canjes_${uid}`) || "{}");
    } catch {
        return {};
    }
}

function escribirCanjesLocales(uid, data) {
    if (!uid) return;
    localStorage.setItem(`koin_canjes_${uid}`, JSON.stringify(data));
}

export default function ClientePanel() {
    const navigate = useNavigate();
    const qrProcesadoRef = useRef(false);

    const [menuOpen, setMenuOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [sumandoPin, setSumandoPin] = useState(false);
    const [solicitandoCanje, setSolicitandoCanje] = useState(false);
    const [mostrarTodoHistorial, setMostrarTodoHistorial] = useState(false);

    const [userId, setUserId] = useState(null);
    const [perfil, setPerfil] = useState(null);
    const [barberiasMap, setBarberiasMap] = useState({});
    const [barberiaActivaId, setBarberiaActivaId] = useState("");
    const [barberiaCanjeId, setBarberiaCanjeId] = useState("");
    const [canjesPendientes, setCanjesPendientes] = useState({});
    const [historialExtra, setHistorialExtra] = useState([]);
    const [pinInput, setPinInput] = useState("");

    const cargarPerfil = useCallback(async (uid, emailFallback) => {
        let p = null;
        const conAvatar = await supabase
            .from("perfiles")
            .select("id, usuario, numero, rol, avatar_url")
            .eq("id", uid)
            .maybeSingle();

        if (!conAvatar.error) {
            p = conAvatar.data;
        } else {
            const sinAvatar = await supabase
                .from("perfiles")
                .select("id, usuario, numero, rol")
                .eq("id", uid)
                .maybeSingle();
            p = sinAvatar.data;
        }

        const fallbackUsuario = (emailFallback || "usuario")
            .replace(/^u_/, "")
            .replace(/@.*$/, "");

        let perfilResuelto = p;

        if (!perfilResuelto) {
            const { data: insertado } = await supabase
                .from("perfiles")
                .upsert(
                    {
                        id: uid,
                        usuario: fallbackUsuario,
                        numero: "",
                        rol: "cliente",
                    },
                    { onConflict: "id" }
                )
                .select("id, usuario, numero, rol")
                .maybeSingle();

            perfilResuelto = insertado || {
                id: uid,
                usuario: fallbackUsuario,
                numero: "",
                rol: "cliente",
                avatar_url: "",
            };
        }

        setPerfil(perfilResuelto);
        return perfilResuelto;
    }, []);

    const cargarBarberiasYFidelidad = useCallback(
        async (uid, canjesActuales, { omitirQr = false } = {}) => {
            await supabase.rpc("limpiar_cortes_vencidos", { p_barberia_id: null });

            const { data: vinculacionesPrevias, error: vinError } = await supabase
                .from("cliente_barberias")
                .select(
                    `
          barberia_id,
          creado_en,
          barberias (
            id,
            nombre,
            slug,
            meta_cortes,
            dueno_id,
            logo_url,
            vencimiento_cortes_dias
          )
        `
                )
                .eq("cliente_id", uid)
                .order("creado_en", { ascending: false });

            if (vinError) {
                console.error("Error cargando cliente_barberias:", vinError.message);
                return;
            }

            const idsYaVinculados = new Set(
                (vinculacionesPrevias || []).map((v) => v.barberia_id).filter(Boolean)
            );

            let resultadoQr = consumirAvisoQr();
            if (!resultadoQr && !omitirQr && !qrProcesadoRef.current) {
                const refQr = obtenerBarberiaQrPendiente();
                if (refQr) {
                    qrProcesadoRef.current = true;
                    const { data, error } = await supabase.rpc("vincular_barberia_qr", {
                        p_codigo: refQr,
                    });
                    console.log("vincular_barberia_qr en ClientePanel:", {
                        refQr,
                        data,
                        error,
                    });

                    if (error) {
                        resultadoQr = { ok: false, error: error.message };
                    } else if (!data?.ok) {
                        resultadoQr = { ok: false, error: data?.error || "QR no válido." };
                    } else {
                        limpiarBarberiaQrPendiente();
                        const yaEstaba =
                            Boolean(data?.ya_vinculado) ||
                            idsYaVinculados.has(data.barberia_id);

                        resultadoQr = {
                            ok: true,
                            barberiaId: data.barberia_id,
                            nombre: data.nombre || "la barbería",
                            yaEstaba,
                        };
                    }
                }
            } else if (resultadoQr) {
                resultadoQr = {
                    ok: true,
                    barberiaId: resultadoQr.barberiaId,
                    nombre: resultadoQr.nombre,
                    yaEstaba: Boolean(resultadoQr.yaEstaba),
                };
            }

            let vinculaciones = vinculacionesPrevias || [];
            if (resultadoQr?.ok) {
                const { data: vinculacionesFrescas } = await supabase
                    .from("cliente_barberias")
                    .select(
                        `
          barberia_id,
          creado_en,
          barberias (
            id,
            nombre,
            slug,
            meta_cortes,
            dueno_id,
            logo_url,
            vencimiento_cortes_dias
          )
        `
                    )
                    .eq("cliente_id", uid)
                    .order("creado_en", { ascending: false });

                if (Array.isArray(vinculacionesFrescas)) {
                    vinculaciones = vinculacionesFrescas;
                }
            }

            const barberiasVinculadas = vinculaciones
                .map((v) => v.barberias)
                .filter((b) => b && b.id);

            if (barberiasVinculadas.length === 0) {
                setBarberiasMap({});
                setBarberiaActivaId("");
                setBarberiaCanjeId("");
                if (resultadoQr && !resultadoQr.ok) {
                    Swal.fire({
                        ...SWAL_BASE,
                        title: "QR no válido",
                        text: resultadoQr.error,
                        icon: "warning",
                    });
                }
                return;
            }

            const { data: fidelidadRows } = await supabase
                .from("fidelidad_clientes")
                .select("barberia_id, cortes, total_cortes, canjes, ultimo_corte_en")
                .eq("cliente_id", uid);

            const fidPorBarberia = new Map(
                (fidelidadRows || []).map((row) => [row.barberia_id, row])
            );

            const mapa = {};
            for (const b of barberiasVinculadas) {
                const fid = fidPorBarberia.get(b.id);
                mapa[b.id] = {
                    id: b.id,
                    nombre: b.nombre,
                    slug: b.slug,
                    logoUrl: (b.logo_url || "").trim(),
                    vencimientoDias:
                        b.vencimiento_cortes_dias != null
                            ? Number(b.vencimiento_cortes_dias)
                            : null,
                    esPropia: Boolean(b.dueno_id && b.dueno_id === uid),
                    meta: Number(b.meta_cortes) > 0 ? Number(b.meta_cortes) : 10,
                    cortes: fid ? Number(fid.cortes) : 0,
                    totalCortes: fid ? Number(fid.total_cortes) : 0,
                    canjes: fid ? Number(fid.canjes) : 0,
                    ultimoCorteEn: fid?.ultimo_corte_en || null,
                };
            }

            const canjesDepurados = { ...canjesActuales };
            for (const id of Object.keys(canjesDepurados)) {
                const shop = mapa[id];
                if (!shop || shop.cortes < shop.meta) {
                    delete canjesDepurados[id];
                }
            }
            setCanjesPendientes(canjesDepurados);
            escribirCanjesLocales(uid, canjesDepurados);

            setBarberiasMap(mapa);

            const ids = Object.keys(mapa);
            let activaElegida = barberiaActivaId;
            if (
                resultadoQr?.ok &&
                resultadoQr.barberiaId &&
                mapa[resultadoQr.barberiaId]
            ) {
                activaElegida = resultadoQr.barberiaId;
                Swal.fire({
                    ...SWAL_BASE,
                    title: resultadoQr.yaEstaba
                        ? "Ya estás en esta barbería"
                        : "¡Te uniste a la barbería!",
                    text: resultadoQr.yaEstaba
                        ? `Ya estabas vinculado a ${mapa[resultadoQr.barberiaId].nombre}.`
                        : `Ahora estás vinculado a ${mapa[resultadoQr.barberiaId].nombre}. Ya podés sumar cortes con su PIN diario.`,
                    icon: resultadoQr.yaEstaba ? "info" : "success",
                });
            } else if (resultadoQr && !resultadoQr.ok) {
                Swal.fire({
                    ...SWAL_BASE,
                    title: "QR no válido",
                    text: resultadoQr.error,
                    icon: "warning",
                });
            }

            if (!activaElegida || !mapa[activaElegida]) {
                const noPropiaConCortes = ids.find(
                    (id) => !mapa[id].esPropia && mapa[id].cortes > 0
                );
                const primeraNoPropia = ids.find((id) => !mapa[id].esPropia);
                activaElegida = noPropiaConCortes || primeraNoPropia || ids[0];
            }

            setBarberiaActivaId(activaElegida);
            setBarberiaCanjeId((prev) =>
                prev && mapa[prev]
                    ? prev
                    : ids.find((id) => !mapa[id].esPropia && mapa[id].cortes >= mapa[id].meta) ||
                    activaElegida
            );
        },
        [barberiaActivaId]
    );

    useEffect(() => {
        let active = true;

        async function init() {
            try {
                const {
                    data: { session },
                } = await supabase.auth.getSession();

                if (!session?.user) {
                    capturarBarberiaQrDesdeUrl();
                    navigate("/", { replace: true });
                    return;
                }

                const uid = session.user.id;
                if (!active) return;
                setUserId(uid);

                const canjesLocales = leerCanjesLocales(uid);
                setCanjesPendientes(canjesLocales);

                await cargarPerfil(uid, session.user.email);
                await cargarBarberiasYFidelidad(uid, canjesLocales);
            } catch (err) {
                console.error("Error en ClientePanel:", err);
            } finally {
                if (active) setLoading(false);
            }
        }

        init();

        const { data: authListener } = supabase.auth.onAuthStateChange(
            async (event, nuevaSesion) => {
                if (event === "SIGNED_OUT" || !nuevaSesion?.user) {
                    navigate("/", { replace: true });
                    return;
                }

                const nuevoUid = nuevaSesion.user.id;
                setUserId((prevUid) => {
                    if (prevUid && prevUid !== nuevoUid) {
                        qrProcesadoRef.current = false;
                        const canjesNuevos = leerCanjesLocales(nuevoUid);
                        setCanjesPendientes(canjesNuevos);
                        setHistorialExtra([]);
                        cargarPerfil(nuevoUid, nuevaSesion.user.email).then(() =>
                            cargarBarberiasYFidelidad(nuevoUid, canjesNuevos)
                        );
                    }
                    return nuevoUid;
                });
            }
        );

        return () => {
            active = false;
            authListener?.subscription?.unsubscribe();
        };
    }, [cargarBarberiasYFidelidad, cargarPerfil, navigate]);

    const barberiasEntries = useMemo(
        () => Object.entries(barberiasMap),
        [barberiasMap]
    );

    const shopActiva = barberiaActivaId ? barberiasMap[barberiaActivaId] : null;
    const vencimientoActiva = useMemo(
        () => calcularVencimientoCortes(shopActiva),
        [shopActiva]
    );

    const shopCanje = barberiaCanjeId
        ? barberiasMap[barberiaCanjeId]
        : shopActiva;
    const pendienteCanje = shopCanje
        ? canjesPendientes[shopCanje.id] || null
        : null;

    useDocumentTitle(
        shopActiva?.nombre ? `${shopActiva.nombre} - Mis cortes | Koin` : "Mis cortes - Koin"
    );

    const porcentaje = shopActiva
        ? Math.min(100, Math.round((shopActiva.cortes / shopActiva.meta) * 100))
        : 0;
    const restantes = shopActiva
        ? Math.max(0, shopActiva.meta - shopActiva.cortes)
        : 10;

    const yaSumoHoy = shopActiva ? sumadoHoy(shopActiva) : false;
    const bloquearPin = !shopActiva || shopActiva.esPropia || yaSumoHoy;

    const historialBase = useMemo(() => {
        const registros = Object.values(barberiasMap).filter(
            (b) => b.totalCortes > 0 || b.canjes > 0 || canjesPendientes[b.id]
        );

        return registros.map((b) => {
            const pend = canjesPendientes[b.id];
            const venc = calcularVencimientoCortes(b);
            const estadoTexto = pend
                ? "Pendiente"
                : b.cortes >= b.meta
                    ? "Listo"
                    : "Sumado";
            const estadoClase = pend ? "warning" : "primary";

            return {
                key: `base-${b.id}`,
                actividad: pend
                    ? `Canje ${pend.codigo}`
                    : `Corte #${b.cortes} (Total: ${b.totalCortes})`,
                barberia: b.nombre,
                fechaIso: b.ultimoCorteEn || new Date().toISOString(),
                fechaTexto: formatearFechaHora(b.ultimoCorteEn),
                vencimientoTexto: venc?.texto || "Sin vencimiento",
                estado: estadoTexto,
                estadoClase,
                cortesTexto: `${b.cortes} / ${b.meta}`,
                totalCortes: b.totalCortes,
                canjes: b.canjes,
                codigo: pend?.codigo || "No aplica",
                referencia: b.id,
            };
        });
    }, [barberiasMap, canjesPendientes]);

    const historialVisible = useMemo(() => {
        const combinado = [...historialExtra, ...historialBase];
        return mostrarTodoHistorial ? combinado : combinado.slice(0, 6);
    }, [historialBase, historialExtra, mostrarTodoHistorial]);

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

    const handleSumarPin = async (e) => {
        e.preventDefault();
        if (!userId || !shopActiva) return;

        const pinLimpio = pinInput.trim();
        if (shopActiva.esPropia) {
            Swal.fire({
                ...SWAL_BASE,
                title: "Barbería propia",
                text: "No podés sumarte cortes en tu propia barbería.",
                icon: "warning",
            });
            return;
        }

        if (sumadoHoy(shopActiva)) {
            Swal.fire({
                ...SWAL_BASE,
                title: "Límite diario alcanzado",
                text: "Solo podés sumar 1 corte por día en esta barbería.",
                icon: "info",
            });
            return;
        }

        if (!/^\d{4}$/.test(pinLimpio)) {
            Swal.fire({
                ...SWAL_BASE,
                title: "PIN inválido",
                text: "Ingresá un PIN de 4 dígitos.",
                icon: "warning",
            });
            return;
        }

        setSumandoPin(true);
        try {
            const { data: rpcData, error: rpcError } = await supabase.rpc(
                "validar_pin_y_sumar_corte",
                {
                    p_barberia_id: shopActiva.id,
                    p_pin: pinLimpio,
                }
            );

            if (rpcError) {
                Swal.fire({
                    ...SWAL_BASE,
                    title: "No se pudo sumar",
                    text: rpcError.message,
                    icon: "error",
                });
                return;
            }

            const resultado = Array.isArray(rpcData) ? rpcData[0] : rpcData;
            setPinInput("");

            await cargarBarberiasYFidelidad(userId, canjesPendientes, {
                omitirQr: true,
            });

            const cortesActuales = Number(
                resultado?.cortes ?? shopActiva.cortes + 1
            );
            const fechaAhora = new Date().toISOString();

            setHistorialExtra((prev) => [
                {
                    key: `ev-${Date.now()}`,
                    actividad: `Corte #${cortesActuales}`,
                    barberia: shopActiva.nombre,
                    fechaIso: fechaAhora,
                    fechaTexto: formatearFechaHora(fechaAhora),
                    vencimientoTexto:
                        calcularVencimientoCortes({
                            ...shopActiva,
                            cortes: cortesActuales,
                            ultimoCorteEn: fechaAhora,
                        })?.texto || "Sin vencimiento",
                    estado: "Sumado",
                    estadoClase: "primary",
                    cortesTexto: `${cortesActuales} / ${shopActiva.meta}`,
                    totalCortes: shopActiva.totalCortes + 1,
                    canjes: shopActiva.canjes,
                    codigo: "No aplica",
                    referencia: shopActiva.id,
                },
                ...prev,
            ]);

            Swal.fire({
                ...SWAL_BASE,
                title: "¡Corte sumado!",
                text: `${shopActiva.nombre}: ${cortesActuales}/${shopActiva.meta} cortes.`,
                icon: "success",
            });
        } finally {
            setSumandoPin(false);
        }
    };

    const handleSolicitarCanje = async () => {
        if (!userId || !shopCanje || shopCanje.esPropia) return;
        if (shopCanje.cortes < shopCanje.meta) return;

        const confirmacion = await Swal.fire({
            ...SWAL_BASE,
            title: `¿Canjear en ${shopCanje.nombre}?`,
            text: "Se generará un código para que el barbero valide y descuente tus puntos en esta barbería.",
            icon: "question",
            showCancelButton: true,
            confirmButtonText: "Generar código",
            cancelButtonText: "Cancelar",
        });

        if (!confirmacion.isConfirmed) return;

        setSolicitandoCanje(true);
        try {
            const { data, error } = await supabase.rpc("solicitar_canje_cliente", {
                p_barberia_id: shopCanje.id,
            });

            if (error || !data?.ok) {
                await Swal.fire({
                    ...SWAL_BASE,
                    title: "No se pudo generar",
                    text: error?.message || data?.error || "Error al solicitar el canje.",
                    icon: "error",
                });
                return;
            }

            const actualizados = {
                ...canjesPendientes,
                [shopCanje.id]: { codigo: data.codigo, estado: "Pendiente" },
            };
            setCanjesPendientes(actualizados);
            escribirCanjesLocales(userId, actualizados);

            const fechaAhora = new Date().toISOString();
            setHistorialExtra((prev) => [
                {
                    key: `canje-${Date.now()}`,
                    actividad: `Canje ${data.codigo}`,
                    barberia: shopCanje.nombre,
                    fechaIso: fechaAhora,
                    fechaTexto: formatearFechaHora(fechaAhora),
                    vencimientoTexto:
                        calcularVencimientoCortes(shopCanje)?.texto || "Sin vencimiento",
                    estado: "Pendiente",
                    estadoClase: "warning",
                    cortesTexto: `${shopCanje.cortes} / ${shopCanje.meta}`,
                    totalCortes: shopCanje.totalCortes,
                    canjes: shopCanje.canjes,
                    codigo: data.codigo,
                    referencia: shopCanje.id,
                },
                ...prev,
            ]);

            await Swal.fire({
                ...SWAL_BASE,
                title: `Código ${data.codigo}`,
                text: `Mostralo en ${shopCanje.nombre} para que el barbero apruebe el canje.`,
                icon: "success",
            });
        } finally {
            setSolicitandoCanje(false);
        }
    };

    const nombreMostrar = (perfil?.usuario || "Usuario").trim();
    const telefonoMostrar = (perfil?.numero || "").trim();
    const avatarUrl = (perfil?.avatar_url || "").trim();

    return (
        <div className="panel-control-body cliente-panel-body">
            <div className="container">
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

                <main className="dash-main">
                    <h1
                        id="cliente-titulo-barberia"
                        className={loading ? "skeleton skeleton-line" : undefined}
                    >
                        {loading
                            ? "Cargando barbería..."
                            : shopActiva?.nombre || "Sin barberías vinculadas"}
                    </h1>

                    <div className="date cliente-controls-bar">
                        <select
                            id="select-barberia-activa"
                            className={
                                loading ? "cliente-select skeleton" : "cliente-select"
                            }
                            aria-label="Seleccionar barbería"
                            value={barberiaActivaId}
                            disabled={loading || barberiasEntries.length === 0}
                            onChange={(e) => setBarberiaActivaId(e.target.value)}
                        >
                            {barberiasEntries.length === 0 ? (
                                <option value="">
                                    {loading ? "Cargando barberías..." : "Sin barberías vinculadas"}
                                </option>
                            ) : (
                                barberiasEntries.map(([id, shop]) => (
                                    <option key={id} value={id}>
                                        {shop.nombre} ({shop.cortes}/{shop.meta})
                                        {shop.esPropia ? " (Tu barbería)" : ""}
                                    </option>
                                ))
                            )}
                        </select>

                        {!loading && vencimientoActiva && (
                            <span
                                className={`cliente-vencimiento-pill is-${vencimientoActiva.estado}`}
                                title={vencimientoActiva.texto}
                            >
                                {vencimientoActiva.badge}
                            </span>
                        )}
                    </div>

                    <div className="insights cliente-insights">
                        <div className="clientes">
                            <img
                                src={shopActiva?.logoUrl || personasIcon}
                                alt={shopActiva?.logoUrl ? `Logo de ${shopActiva.nombre}` : ""}
                                className={shopActiva?.logoUrl ? "barberia-logo-img" : undefined}
                            />
                            <div className="middle">
                                <div className="left">
                                    <h3>Cortes aquí</h3>
                                    <h1
                                        id="cliente-cortes-texto"
                                        className={loading ? "skeleton skeleton-line" : undefined}
                                    >
                                        {loading
                                            ? "-- / --"
                                            : shopActiva
                                                ? `${shopActiva.cortes} / ${shopActiva.meta}`
                                                : "0 / 10"}
                                    </h1>
                                </div>
                            </div>
                            <p
                                className={
                                    loading
                                        ? "section-helper skeleton skeleton-line"
                                        : "section-helper"
                                }
                                id="cliente-faltantes-texto"
                            >
                                {loading
                                    ? "Calculando progreso..."
                                    : !shopActiva
                                        ? "Escaneá el QR de una barbería para unirte."
                                        : shopActiva.cortes >= shopActiva.meta
                                            ? "Meta alcanzada en esta barbería."
                                            : `Faltan ${restantes} ${restantes === 1 ? "corte" : "cortes"} para el corte gratis.`}
                            </p>
                            {!loading && vencimientoActiva && (
                                <p
                                    className={`cliente-vencimiento-helper is-${vencimientoActiva.estado}`}
                                    id="cliente-vencimiento-texto"
                                >
                                    {vencimientoActiva.texto}
                                </p>
                            )}
                            <div className="progress-track" aria-hidden="true">
                                <div
                                    className={
                                        loading ? "progress-fill skeleton" : "progress-fill"
                                    }
                                    id="cliente-barra-progreso"
                                    style={{ width: loading ? "40%" : `${porcentaje}%` }}
                                />
                            </div>
                        </div>

                        <div className="pin">
                            <img src={pinIcon} alt="" />
                            <div className="middle">
                                <div className="left">
                                    <h3>Sumar con PIN</h3>
                                    <form className="cliente-pin-form" onSubmit={handleSumarPin}>
                                        <input
                                            type="text"
                                            id="input-pin-cliente"
                                            inputMode="numeric"
                                            pattern="[0-9]*"
                                            maxLength={4}
                                            placeholder="Ej: 4 2 0 6"
                                            autoComplete="off"
                                            value={pinInput}
                                            disabled={bloquearPin || sumandoPin}
                                            onChange={(e) =>
                                                setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))
                                            }
                                            required
                                        />
                                        <button
                                            type="submit"
                                            className="koin-btn"
                                            id="btn-sumar-pin"
                                            disabled={bloquearPin || sumandoPin}
                                        >
                                            {sumandoPin ? "Sumando..." : "Sumar"}
                                        </button>
                                    </form>
                                </div>
                            </div>
                            <p
                                className={
                                    loading
                                        ? "section-helper skeleton skeleton-line"
                                        : "section-helper"
                                }
                                id="estado-pin-diario"
                            >
                                {loading
                                    ? "Verificando estado del día..."
                                    : !shopActiva
                                        ? "Escaneá un QR para vincular tu primera barbería."
                                        : shopActiva.esPropia
                                            ? "No podés sumarte cortes en tu propia barbería."
                                            : yaSumoHoy
                                                ? `Ya sumaste hoy en ${shopActiva.nombre} (1 corte por día).`
                                                : `Ingresá el PIN del día en ${shopActiva.nombre} (1 corte por día).`}
                            </p>
                        </div>

                        <div className="qr">
                            <img src={qrIcon} alt="" />
                            <div className="middle">
                                <div className="left">
                                    <h3>Canjear gratis</h3>
                                    <h1
                                        id="cliente-recompensa-estado"
                                        className={loading ? "skeleton skeleton-line" : undefined}
                                    >
                                        {loading
                                            ? "..."
                                            : !shopCanje
                                                ? "0/10"
                                                : pendienteCanje
                                                    ? "Pendiente"
                                                    : !shopCanje.esPropia &&
                                                        shopCanje.cortes >= shopCanje.meta
                                                        ? "Listo"
                                                        : `${shopCanje.cortes}/${shopCanje.meta}`}
                                    </h1>
                                </div>
                            </div>

                            <select
                                id="select-barberia-canje"
                                className={
                                    loading ? "cliente-select skeleton" : "cliente-select"
                                }
                                aria-label="Barbería para canjear"
                                style={{ marginTop: "0.75rem" }}
                                value={shopCanje?.id || ""}
                                disabled={loading || barberiasEntries.length === 0}
                                onChange={(e) => setBarberiaCanjeId(e.target.value)}
                            >
                                {barberiasEntries.length === 0 ? (
                                    <option value="">
                                        {loading ? "Cargando..." : "Sin barberías vinculadas"}
                                    </option>
                                ) : (
                                    barberiasEntries.map(([id, shop]) => (
                                        <option key={id} value={id}>
                                            {shop.nombre} ({shop.cortes}/{shop.meta})
                                            {shop.cortes >= shop.meta ? " — Listo" : ""}
                                        </option>
                                    ))
                                )}
                            </select>

                            {pendienteCanje && (
                                <p className="section-link-box" id="cliente-codigo-canje-box">
                                    Código: <strong id="cliente-codigo-canje">{pendienteCanje.codigo}</strong>
                                </p>
                            )}

                            <div className="section-actions">
                                <button
                                    type="button"
                                    className="koin-btn"
                                    id="btn-solicitar-canje"
                                    disabled={
                                        loading ||
                                        solicitandoCanje ||
                                        !shopCanje ||
                                        Boolean(pendienteCanje) ||
                                        shopCanje.esPropia ||
                                        shopCanje.cortes < shopCanje.meta
                                    }
                                    onClick={handleSolicitarCanje}
                                >
                                    {!shopCanje
                                        ? "Sin barbería"
                                        : pendienteCanje
                                            ? "Esperando barbero"
                                            : shopCanje.esPropia
                                                ? "Barbería propia"
                                                : shopCanje.cortes >= shopCanje.meta
                                                    ? solicitandoCanje
                                                        ? "Generando..."
                                                        : "Canjear"
                                                    : `Faltan ${Math.max(0, shopCanje.meta - shopCanje.cortes)}`}
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="canjeos">
                        <h2>Historial</h2>
                        <table>
                            <thead>
                                <tr>
                                    <th>Actividad</th>
                                    <th>Barbería</th>
                                    <th>Fecha</th>
                                    <th>Estado</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody id="cliente-historial-body">
                                {loading ? (
                                    [0, 1, 2].map((i) => (
                                        <tr key={i}>
                                            <td><span className="skeleton skeleton-line">Cargando corte...</span></td>
                                            <td><span className="skeleton skeleton-line">Barbería</span></td>
                                            <td><span className="skeleton skeleton-line">--/--/----</span></td>
                                            <td><span className="skeleton skeleton-line">Estado</span></td>
                                            <td><span className="skeleton skeleton-line">...</span></td>
                                        </tr>
                                    ))
                                ) : historialVisible.length === 0 ? (
                                    <tr>
                                        <td colSpan="5">
                                            Todavía no tenés cortes registrados. Escaneá el QR de una
                                            barbería y sumá tu primer corte con su PIN.
                                        </td>
                                    </tr>
                                ) : (
                                    historialVisible.map((item) => (
                                        <tr key={item.key}>
                                            <td>{item.actividad}</td>
                                            <td>{item.barberia}</td>
                                            <td>{formatearFecha(item.fechaIso)}</td>
                                            <td className={item.estadoClase}>{item.estado}</td>
                                            <td className="primary">
                                                <button
                                                    type="button"
                                                    className="btn-ver-detalle"
                                                    onClick={() => abrirModalDetalleOperacion(item)}
                                                >
                                                    Ver
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>

                        <a
                            href="#"
                            id="cliente-ver-mas"
                            onClick={(e) => {
                                e.preventDefault();
                                setMostrarTodoHistorial((prev) => !prev);
                            }}
                        >
                            {mostrarTodoHistorial ? "Mostrar menos" : "Mostrar mas"}
                        </a>
                    </div>
                </main>

                <div className="right">
                    <div className="top">
                        <button
                            id="menu-btn"
                            type="button"
                            aria-label="Abrir menú"
                            onClick={() => setMenuOpen(true)}
                        >
                            <img src={menuIcon} alt="" />
                        </button>
                        <div className="profile">
                            <div className="info">
                                <p>
                                    Hola,{" "}
                                    <b className={loading ? "skeleton skeleton-line" : undefined}>
                                        {loading ? "Usuario" : nombreMostrar}
                                    </b>
                                </p>
                                <small
                                    className={
                                        loading
                                            ? "text-muted skeleton skeleton-line"
                                            : "text-muted"
                                    }
                                >
                                    {loading
                                        ? "Cliente"
                                        : telefonoMostrar
                                            ? `Tel: ${telefonoMostrar}`
                                            : "Cliente"}
                                </small>
                            </div>
                            <div className="profile-photo">
                                <img
                                    src={avatarUrl || defaultUserAvatar}
                                    alt={avatarUrl ? `Foto de ${nombreMostrar}` : ""}
                                    className={avatarUrl ? "barberia-logo-img" : undefined}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="recent-updates">
                        <h2>Barberías</h2>
                        <div className="updates" id="cliente-lista-barberias">
                            {loading ? (
                                [0, 1].map((i) => (
                                    <div className="update" key={i}>
                                        <div className="profile-photo skeleton" />
                                        <div className="message" style={{ width: "100%" }}>
                                            <p className="skeleton skeleton-line">Cargando barbería...</p>
                                        </div>
                                    </div>
                                ))
                            ) : barberiasEntries.length === 0 ? (
                                <div className="update">
                                    <div className="message">
                                        <p className="text-muted">
                                            Todavía no tenés barberías vinculadas. Escaneá un QR para
                                            sumar la primera.
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                barberiasEntries.map(([id, shop]) => {
                                    const vencShop = calcularVencimientoCortes(shop);
                                    return (
                                        <div
                                            key={id}
                                            className="update"
                                            style={{ cursor: "pointer" }}
                                            onClick={() => setBarberiaActivaId(id)}
                                        >
                                            <div className="profile-photo">
                                                <img
                                                    src={shop.logoUrl || defaultUserAvatar}
                                                    alt={shop.nombre}
                                                    className={shop.logoUrl ? "barberia-logo-img" : undefined}
                                                />
                                            </div>
                                            <div className="message">
                                                <p>
                                                    <b>{shop.nombre}</b> — {shop.cortes}/{shop.meta}
                                                </p>
                                                {vencShop && (
                                                    <small className="text-muted">
                                                        {vencShop.badge}
                                                    </small>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}