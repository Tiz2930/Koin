document.addEventListener("DOMContentLoaded", async () => {
    const swalBase = {
        background: "#121214",
        color: "#F8F6EF",
        confirmButtonColor: "#E5B84B",
        cancelButtonColor: "#2C2A24"
    };

    const QR_STORAGE_KEY = "koin_qr_barberia";

    // =========================================================================
    // 1. UTILIDADES UI, SKELETONS Y MODAL DE DETALLE
    // =========================================================================
    function quitarSkeleton(el) {
        if (!el) return;
        el.classList.remove("skeleton", "skeleton-line");
        el.removeAttribute("aria-busy");
    }

    function formatearFecha(fechaIso) {
        const dObj = fechaIso ? new Date(fechaIso) : new Date();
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
            minute: "2-digit"
        });
    }

    function escapeHtml(texto) {
        return String(texto ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function abrirModalDetalleOperacion(detalle) {
        const filas = [
            ["Operación", detalle.actividad || "-"],
            ["Barbería", detalle.barberia || "-"],
            ["Estado", detalle.estado || "-"],
            ["Fecha", detalle.fechaTexto || "-"],
            ["Cortes actuales", detalle.cortesTexto || "-"],
            ["Total acumulados", detalle.totalCortes ?? "-"],
            ["Canjes realizados", detalle.canjes ?? "-"],
            ["Código de canje", detalle.codigo || "No aplica"],
            ["Referencia / ID", detalle.referencia || "-"]
        ];

        const htmlFilas = filas.map(([k, v]) => `
            <div style="display:flex; justify-content:space-between; gap:12px; padding:8px 0; border-bottom:1px solid #2C2A24; text-align:left;">
                <span style="color:#B6B1A5; font-size:0.9rem;">${escapeHtml(k)}</span>
                <strong style="color:#F8F6EF; font-size:0.9rem; word-break:break-word; text-align:right;">${escapeHtml(v)}</strong>
            </div>
        `).join("");

        Swal.fire({
            ...swalBase,
            title: "Detalle de la operación",
            html: `<div style="margin-top:8px;">${htmlFilas}</div>`,
            confirmButtonText: "Cerrar"
        });
    }

    function sumadoHoy(shop) {
        if (!shop?.ultimoCorteEn) return false;
        const hoyStr = new Date().toLocaleDateString("en-CA");
        const ultimoStr = new Date(shop.ultimoCorteEn).toLocaleDateString("en-CA");
        return hoyStr === ultimoStr;
    }

    // =========================================================================
    // 2. NAVEGACIÓN, MENÚ MÓVIL Y CIERRE DE SESIÓN
    // =========================================================================
    const sideMenu = document.querySelector("aside");
    const menuBtn = document.querySelector("#menu-btn");
    const closeBtn = document.querySelector("#close-btn");

    menuBtn?.addEventListener("click", () => sideMenu?.classList.add("show-menu"));
    closeBtn?.addEventListener("click", () => sideMenu?.classList.remove("show-menu"));

    const sidebarLinks = document.querySelectorAll(".sidebar a");
    sidebarLinks.forEach((link) => {
        link.addEventListener("click", () => {
            sidebarLinks.forEach((item) => item.classList.remove("active"));
            link.classList.add("active");
        });
    });

    const logoutBtn = document.getElementById("sesion-cerrar");
    logoutBtn?.addEventListener("click", (e) => {
        e.preventDefault();
        Swal.fire({
            ...swalBase,
            title: "¿Estás seguro?",
            text: "Se cerrará tu sesión actual.",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#E5B84B",
            cancelButtonColor: "#2C2A24",
            confirmButtonText: "Sí, cerrar sesión",
            cancelButtonText: "Cancelar"
        }).then(async (result) => {
            if (result.isConfirmed) {
                if (typeof supabaseClient !== "undefined") {
                    await supabaseClient.auth.signOut();
                }
                window.location.href = "./index.html";
            }
        });
    });

    if (typeof supabaseClient === "undefined") return;

    // =========================================================================
    // 3. REFERENCIAS DEL DOM (PANEL CLIENTE + CONFIGURACIÓN USUARIO)
    // =========================================================================
    const formConfigUsuario = document.getElementById("form-config-usuario");
    const inputAvatarUsuario = document.getElementById("config-avatar-input");
    const previewAvatarUsuario = document.getElementById("config-avatar-preview");
    const inputNombreUsuario = document.getElementById("config-usuario-nombre");
    const inputTelefonoUsuario = document.getElementById("config-usuario-telefono");
    const btnGuardarConfigUsuario = document.getElementById("btn-guardar-config-usuario");
    const headerAvatarImgEl = document.querySelector(".right .top .profile .profile-photo img");

    const tituloBarberiaEl = document.getElementById("cliente-titulo-barberia");
    const selectBarberiaActiva = document.getElementById("select-barberia-activa");
    const selectBarberiaCanje = document.getElementById("select-barberia-canje");
    const cortesTextoEl = document.getElementById("cliente-cortes-texto");
    const faltantesTextoEl = document.getElementById("cliente-faltantes-texto");
    const barraProgresoEl = document.getElementById("cliente-barra-progreso");
    const recompensaEstadoEl = document.getElementById("cliente-recompensa-estado");
    const codigoCanjeBoxEl = document.getElementById("cliente-codigo-canje-box");
    const codigoCanjeEl = document.getElementById("cliente-codigo-canje");
    const btnSolicitarCanje = document.getElementById("btn-solicitar-canje");
    const estadoPinDiarioEl = document.getElementById("estado-pin-diario");
    const formSumarPin = document.getElementById("form-sumar-pin");
    const inputPinCliente = document.getElementById("input-pin-cliente");
    const btnSumarPin = document.getElementById("btn-sumar-pin");
    const historialBody = document.getElementById("cliente-historial-body");
    const listaBarberiasEl = document.getElementById("cliente-lista-barberias");

    // =========================================================================
    // 4. ESTADO DE SESIÓN, PERFIL Y CANJES LOCALES
    // =========================================================================
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session?.user) {
        const paramsIniciales = new URLSearchParams(window.location.search);
        const barQr = paramsIniciales.get("barberia");
        if (barQr) {
            try { sessionStorage.setItem(QR_STORAGE_KEY, barQr); } catch { }
        }
        window.location.href = "./index.html";
        return;
    }

    let userId = session.user.id;
    let perfil = null;
    let barberiasMap = {};
    let barberiaActivaId = null;
    let canjesPendientes = {};
    let archivoAvatarSeleccionado = null;
    let urlPreviewAvatarTemporal = null;

    function cargarCanjesLocales(uid) {
        const key = `koin_canjes_${uid}`;
        try {
            canjesPendientes = JSON.parse(localStorage.getItem(key) || "{}");
        } catch {
            canjesPendientes = {};
        }
    }

    function guardarCanjesPendientes() {
        localStorage.setItem(`koin_canjes_${userId}`, JSON.stringify(canjesPendientes));
    }

    function aplicarDatosClienteEnUI() {
        const nombreMostrar = (perfil?.usuario || "Usuario").trim();
        const telefonoMostrar = (perfil?.numero || "").trim();
        const avatarUrl = (perfil?.avatar_url || "").trim();

        document.querySelectorAll(".right .top .profile .info p b, #cliente-nombre-header").forEach((el) => {
            el.textContent = nombreMostrar;
            quitarSkeleton(el);
        });

        document.querySelectorAll(".right .top .profile .info small, #cliente-telefono-header").forEach((el) => {
            el.textContent = telefonoMostrar ? `Tel: ${telefonoMostrar}` : "Cliente";
            quitarSkeleton(el);
        });

        if (headerAvatarImgEl) {
            if (avatarUrl) {
                headerAvatarImgEl.src = avatarUrl;
                headerAvatarImgEl.alt = `Foto de ${nombreMostrar}`;
                headerAvatarImgEl.classList.add("barberia-logo-img");
            } else {
                headerAvatarImgEl.src = "./img/userLogin/user.svg";
                headerAvatarImgEl.alt = "";
                headerAvatarImgEl.classList.remove("barberia-logo-img");
            }
            quitarSkeleton(headerAvatarImgEl);
        }

        if (previewAvatarUsuario) {
            previewAvatarUsuario.src = avatarUrl || "./img/userLogin/user.svg";
            quitarSkeleton(previewAvatarUsuario);
        }

        if (inputNombreUsuario) {
            inputNombreUsuario.value = perfil?.usuario || "";
            quitarSkeleton(inputNombreUsuario);
        }

        if (inputTelefonoUsuario) {
            inputTelefonoUsuario.value = perfil?.numero || "";
            quitarSkeleton(inputTelefonoUsuario);
        }
    }

    async function cargarPerfilActual(sesionActual = null) {
        let p = null;
        const conAvatar = await supabaseClient
            .from("perfiles")
            .select("id, usuario, numero, rol, avatar_url")
            .eq("id", userId)
            .maybeSingle();

        if (!conAvatar.error) {
            p = conAvatar.data;
        } else {
            const sinAvatar = await supabaseClient
                .from("perfiles")
                .select("id, usuario, numero, rol")
                .eq("id", userId)
                .maybeSingle();
            p = sinAvatar.data;
        }

        const emailBase = sesionActual?.user?.email || session.user.email || "usuario";
        const fallbackUsuario = emailBase.replace(/^u_/, "").replace(/@.*$/, "");

        perfil = p || {
            id: userId,
            usuario: fallbackUsuario,
            numero: "",
            rol: "cliente",
            avatar_url: ""
        };

        aplicarDatosClienteEnUI();
    }

    async function guardarPerfilEnBaseDeDatos(uid, payload) {
        let { data: actualizada, error } = await supabaseClient
            .from("perfiles")
            .update(payload)
            .eq("id", uid)
            .select()
            .maybeSingle();

        if (error && Object.prototype.hasOwnProperty.call(payload, "avatar_url")) {
            const payloadSinAvatar = { ...payload };
            delete payloadSinAvatar.avatar_url;

            if (Object.keys(payloadSinAvatar).length > 0) {
                const retry = await supabaseClient
                    .from("perfiles")
                    .update(payloadSinAvatar)
                    .eq("id", uid)
                    .select()
                    .maybeSingle();

                if (retry.error) {
                    throw new Error(retry.error.message);
                }
                actualizada = retry.data;
                console.warn("Columna avatar_url no existe en perfiles; se guardaron los demás campos.");
            } else {
                throw new Error("La columna avatar_url no existe en la tabla perfiles. Ejecutá el ALTER TABLE en Supabase.");
            }
        } else if (error) {
            throw new Error(error.message);
        }

        if (!actualizada) {
            throw new Error("No se actualizó ninguna fila en perfiles (verificá las políticas RLS en Supabase).");
        }

        return actualizada;
    }

    async function subirAvatarUsuario(archivo) {
        const ext = (archivo.name.split(".").pop() || "png").toLowerCase();
        const rutaArchivo = `${userId}/avatar-${Date.now()}.${ext}`;

        const bucketsCandidatos = ["avatares-usuarios", "logos-barberias"];
        let ultimoError = null;

        for (const bucket of bucketsCandidatos) {
            const { error: uploadError } = await supabaseClient.storage
                .from(bucket)
                .upload(rutaArchivo, archivo, {
                    cacheControl: "3600",
                    upsert: true
                });

            if (!uploadError) {
                const { data: publicUrlData } = supabaseClient.storage
                    .from(bucket)
                    .getPublicUrl(rutaArchivo);
                if (publicUrlData?.publicUrl) {
                    return publicUrlData.publicUrl;
                }
            }
            ultimoError = uploadError;
        }

        throw new Error(ultimoError?.message || "No se pudo subir la foto de perfil.");
    }

    // =========================================================================
    // 5. UNIÓN POR QR (RPC), CARGA DESDE cliente_barberias E HISTORIAL
    // =========================================================================
    function obtenerBarberiaQrPendiente() {
        const params = new URLSearchParams(window.location.search);
        const desdeUrl = params.get("barberia");
        if (desdeUrl) return desdeUrl.trim();

        try {
            const desdeSession = sessionStorage.getItem(QR_STORAGE_KEY);
            return desdeSession ? desdeSession.trim() : null;
        } catch {
            return null;
        }
    }

    function limpiarBarberiaQrPendiente() {
        try {
            sessionStorage.removeItem(QR_STORAGE_KEY);
        } catch { }

        const url = new URL(window.location.href);
        if (url.searchParams.has("barberia")) {
            url.searchParams.delete("barberia");
            window.history.replaceState({}, "", url.toString());
        }
    }

    async function procesarQrPendienteSiExiste() {
        const refQr = obtenerBarberiaQrPendiente();
        if (!refQr) return null;

        const { data, error } = await supabaseClient.rpc("vincular_barberia_qr", {
            p_codigo: refQr
        });

        limpiarBarberiaQrPendiente();

        if (error) {
            console.warn("Error vinculando QR:", error.message);
            return { ok: false, error: error.message };
        }

        if (!data?.ok) {
            return { ok: false, error: data?.error || "QR no válido." };
        }

        return {
            ok: true,
            barberiaId: data.barberia_id,
            nombre: data.nombre || "la barbería"
        };
    }

    async function consultarBarberiasVinculadas() {
        const { data: vinculaciones, error: resVinculadasError } = await supabaseClient
            .from("cliente_barberias")
            .select(`
                barberia_id,
                creado_en,
                barberias (
                    id,
                    nombre,
                    slug,
                    meta_cortes,
                    dueno_id,
                    logo_url
                )
            `)
            .eq("cliente_id", userId)
            .order("creado_en", { ascending: false });

        if (resVinculadasError) {
            console.error("Error cargando cliente_barberias:", resVinculadasError.message);
            return [];
        }

        return (vinculaciones || [])
            .map((v) => v.barberias)
            .filter((b) => b && b.id);
    }

    function crearFilaHistorialHtml(detalle) {
        const payload = encodeURIComponent(JSON.stringify(detalle));
        return `
            <tr data-detalle="${payload}">
                <td>${escapeHtml(detalle.actividad)}</td>
                <td>${escapeHtml(detalle.barberia)}</td>
                <td>${escapeHtml(formatearFecha(detalle.fechaIso))}</td>
                <td class="${escapeHtml(detalle.estadoClase)}">${escapeHtml(detalle.estado)}</td>
                <td class="primary"><button type="button" class="btn-ver-detalle" style="background:none;border:none;color:inherit;font:inherit;cursor:pointer;padding:0;">Ver</button></td>
            </tr>
        `;
    }

    function agregarFilaHistorial(actividad, barberiaNombre, fechaIso, estadoClase, estadoTexto, extra = {}) {
        if (!historialBody) return;
        const filaVacia = historialBody.querySelector("tr[data-empty]");
        if (filaVacia) filaVacia.remove();

        const detalle = {
            actividad,
            barberia: barberiaNombre,
            fechaIso,
            fechaTexto: formatearFechaHora(fechaIso),
            estado: estadoTexto,
            estadoClase,
            cortesTexto: extra.cortesTexto || "-",
            totalCortes: extra.totalCortes ?? "-",
            canjes: extra.canjes ?? "-",
            codigo: extra.codigo || "No aplica",
            referencia: extra.referencia || "-"
        };

        historialBody.insertAdjacentHTML("afterbegin", crearFilaHistorialHtml(detalle));
    }

    function renderizarHistorialInicial() {
        if (!historialBody) return;
        const registros = Object.values(barberiasMap).filter((b) => b.totalCortes > 0 || b.canjes > 0 || canjesPendientes[b.id]);

        if (registros.length === 0) {
            historialBody.innerHTML = `
                <tr data-empty="true">
                    <td colspan="5">Todavía no tenés cortes registrados. Escaneá el QR de una barbería y sumá tu primer corte con su PIN.</td>
                </tr>
            `;
            return;
        }

        historialBody.innerHTML = registros.map((b) => {
            const pend = canjesPendientes[b.id];
            const estadoTexto = pend ? "Pendiente" : (b.cortes >= b.meta ? "Listo" : "Sumado");
            const estadoClase = pend ? "warning" : "primary";
            return crearFilaHistorialHtml({
                actividad: pend ? `Canje ${pend.codigo}` : `Corte #${b.cortes} (Total: ${b.totalCortes})`,
                barberia: b.nombre,
                fechaIso: b.ultimoCorteEn || new Date().toISOString(),
                fechaTexto: formatearFechaHora(b.ultimoCorteEn),
                estado: estadoTexto,
                estadoClase,
                cortesTexto: `${b.cortes} / ${b.meta}`,
                totalCortes: b.totalCortes,
                canjes: b.canjes,
                codigo: pend?.codigo || "No aplica",
                referencia: b.id
            });
        }).join("");
    }

    historialBody?.addEventListener("click", (e) => {
        const tr = e.target.closest("tr[data-detalle]");
        if (!tr) return;
        try {
            const detalle = JSON.parse(decodeURIComponent(tr.dataset.detalle));
            abrirModalDetalleOperacion(detalle);
        } catch (err) {
            console.error("Error leyendo detalle:", err);
        }
    });

    async function cargarBarberiasYFidelidad({ omitirQr = false } = {}) {
        const resultadoQr = omitirQr ? null : await procesarQrPendienteSiExiste();

        const barberiasVinculadas = await consultarBarberiasVinculadas();

        if (barberiasVinculadas.length === 0) {
            barberiasMap = {};
            barberiaActivaId = null;
            renderizarHistorialInicial();

            if (resultadoQr && !resultadoQr.ok) {
                Swal.fire({
                    ...swalBase,
                    title: "QR no válido",
                    text: resultadoQr.error,
                    icon: "warning"
                });
            }
            return;
        }

        const { data: fidelidadRows } = await supabaseClient
            .from("fidelidad_clientes")
            .select("barberia_id, cortes, total_cortes, canjes, ultimo_corte_en")
            .eq("cliente_id", userId);

        const fidPorBarberia = new Map(
            (fidelidadRows || []).map((row) => [row.barberia_id, row])
        );

        barberiasMap = {};
        for (const b of barberiasVinculadas) {
            const fid = fidPorBarberia.get(b.id);
            barberiasMap[b.id] = {
                id: b.id,
                nombre: b.nombre,
                slug: b.slug,
                logoUrl: (b.logo_url || "").trim(),
                esPropia: Boolean(b.dueno_id && b.dueno_id === userId),
                meta: Number(b.meta_cortes) > 0 ? Number(b.meta_cortes) : 10,
                cortes: fid ? Number(fid.cortes) : 0,
                totalCortes: fid ? Number(fid.total_cortes) : 0,
                canjes: fid ? Number(fid.canjes) : 0,
                ultimoCorteEn: fid?.ultimo_corte_en || null
            };
        }

        for (const id of Object.keys(canjesPendientes)) {
            const shop = barberiasMap[id];
            if (!shop || shop.cortes < shop.meta) {
                delete canjesPendientes[id];
            }
        }
        guardarCanjesPendientes();

        renderizarHistorialInicial();

        const ids = Object.keys(barberiasMap);
        if (resultadoQr?.ok && resultadoQr.barberiaId && barberiasMap[resultadoQr.barberiaId]) {
            barberiaActivaId = resultadoQr.barberiaId;
            Swal.fire({
                ...swalBase,
                title: "¡Te uniste a la barbería!",
                text: `Ahora estás vinculado a ${barberiasMap[resultadoQr.barberiaId].nombre}. Ya podés sumar cortes con su PIN diario.`,
                icon: "success"
            });
        } else if (resultadoQr && !resultadoQr.ok) {
            Swal.fire({
                ...swalBase,
                title: "QR no válido",
                text: resultadoQr.error,
                icon: "warning"
            });
        }

        if (!barberiaActivaId || !barberiasMap[barberiaActivaId]) {
            const noPropiaConCortes = ids.find((id) => !barberiasMap[id].esPropia && barberiasMap[id].cortes > 0);
            const primeraNoPropia = ids.find((id) => !barberiasMap[id].esPropia);
            barberiaActivaId = noPropiaConCortes || primeraNoPropia || ids[0];
        }
    }

    function refrescarSelectoresBarberias() {
        const entries = Object.entries(barberiasMap);

        quitarSkeleton(selectBarberiaActiva);
        quitarSkeleton(selectBarberiaCanje);
        quitarSkeleton(listaBarberiasEl);

        if (entries.length === 0) {
            if (selectBarberiaActiva) selectBarberiaActiva.innerHTML = `<option value="">Sin barberías vinculadas</option>`;
            if (selectBarberiaCanje) selectBarberiaCanje.innerHTML = `<option value="">Sin barberías vinculadas</option>`;
            if (listaBarberiasEl) {
                listaBarberiasEl.innerHTML = `<p class="text-muted">Todavía no tenés barberías vinculadas. Escaneá un QR para sumar la primera.</p>`;
            }
            return;
        }

        if (selectBarberiaActiva) {
            selectBarberiaActiva.innerHTML = entries.map(([id, shop]) => {
                const etiquetaPropia = shop.esPropia ? " (Tu barbería)" : "";
                return `<option value="${id}" ${id === barberiaActivaId ? "selected" : ""}>${shop.nombre} (${shop.cortes}/${shop.meta})${etiquetaPropia}</option>`;
            }).join("");
        }

        if (selectBarberiaCanje) {
            const valorActualCanje = selectBarberiaCanje.value && barberiasMap[selectBarberiaCanje.value]
                ? selectBarberiaCanje.value
                : (entries.find(([, shop]) => !shop.esPropia && shop.cortes >= shop.meta)?.[0] || barberiaActivaId);

            selectBarberiaCanje.innerHTML = entries.map(([id, shop]) => {
                const listo = shop.cortes >= shop.meta ? " — Listo" : "";
                return `<option value="${id}" ${id === valorActualCanje ? "selected" : ""}>${shop.nombre} (${shop.cortes}/${shop.meta})${listo}</option>`;
            }).join("");
        }

        if (listaBarberiasEl) {
            listaBarberiasEl.innerHTML = entries.map(([id, shop]) => {
                const logoSrc = shop.logoUrl || "./img/userLogin/user.svg";
                const logoClase = shop.logoUrl ? "barberia-logo-img" : "";
                return `
                    <div class="update" data-barberia-id="${id}">
                        <div class="profile-photo">
                            <img src="${logoSrc}" alt="${escapeHtml(shop.nombre)}" class="${logoClase}">
                        </div>
                        <div class="message">
                            <p><b>${escapeHtml(shop.nombre)}</b> — ${shop.cortes}/${shop.meta}</p>
                        </div>
                    </div>
                `;
            }).join("");
        }
    }

    function actualizarPanelCliente() {
        quitarSkeleton(tituloBarberiaEl);
        quitarSkeleton(cortesTextoEl);
        quitarSkeleton(faltantesTextoEl);
        quitarSkeleton(barraProgresoEl);
        quitarSkeleton(estadoPinDiarioEl);
        quitarSkeleton(recompensaEstadoEl);

        const shop = barberiasMap[barberiaActivaId];
        if (!shop) {
            if (tituloBarberiaEl) tituloBarberiaEl.textContent = "Sin barberías vinculadas";
            const logoBarberiaActivaEl = document.getElementById("cliente-logo-barberia");
            if (logoBarberiaActivaEl) {
                logoBarberiaActivaEl.src = "./img/userLogin/user.svg";
                logoBarberiaActivaEl.alt = "";
                logoBarberiaActivaEl.classList.remove("barberia-logo-img");
                quitarSkeleton(logoBarberiaActivaEl);
            }
            if (cortesTextoEl) cortesTextoEl.textContent = "0 / 10";
            if (barraProgresoEl) barraProgresoEl.style.width = "0%";
            if (faltantesTextoEl) faltantesTextoEl.textContent = "Escaneá el QR de una barbería para unirte.";
            if (estadoPinDiarioEl) estadoPinDiarioEl.textContent = "Escaneá un QR para vincular tu primera barbería.";
            if (recompensaEstadoEl) recompensaEstadoEl.textContent = "0/10";
            if (codigoCanjeBoxEl) codigoCanjeBoxEl.style.display = "none";
            if (btnSolicitarCanje) {
                btnSolicitarCanje.disabled = true;
                btnSolicitarCanje.textContent = "Sin barbería";
            }
            if (inputPinCliente) inputPinCliente.disabled = true;
            if (btnSumarPin) btnSumarPin.disabled = true;
            return;
        }

        if (tituloBarberiaEl) tituloBarberiaEl.textContent = shop.nombre;

        const logoBarberiaActivaEl = document.getElementById("cliente-logo-barberia");
        if (logoBarberiaActivaEl) {
            if (shop.logoUrl) {
                logoBarberiaActivaEl.src = shop.logoUrl;
                logoBarberiaActivaEl.alt = `Logo de ${shop.nombre}`;
                logoBarberiaActivaEl.classList.add("barberia-logo-img");
            } else {
                logoBarberiaActivaEl.src = "./img/userLogin/user.svg";
                logoBarberiaActivaEl.alt = "";
                logoBarberiaActivaEl.classList.remove("barberia-logo-img");
            }
            quitarSkeleton(logoBarberiaActivaEl);
        }

        const porcentaje = Math.min(100, Math.round((shop.cortes / shop.meta) * 100));
        const restantes = Math.max(0, shop.meta - shop.cortes);

        if (cortesTextoEl) cortesTextoEl.textContent = `${shop.cortes} / ${shop.meta}`;
        if (barraProgresoEl) barraProgresoEl.style.width = `${porcentaje}%`;

        if (faltantesTextoEl) {
            faltantesTextoEl.textContent = shop.cortes >= shop.meta
                ? "Meta alcanzada en esta barbería."
                : `Faltan ${restantes} ${restantes === 1 ? "corte" : "cortes"} para el corte gratis.`;
        }

        const yaSumoHoy = sumadoHoy(shop);
        const bloquearPin = shop.esPropia || yaSumoHoy;

        if (inputPinCliente) inputPinCliente.disabled = bloquearPin;
        if (btnSumarPin) btnSumarPin.disabled = bloquearPin;

        if (estadoPinDiarioEl) {
            if (shop.esPropia) {
                estadoPinDiarioEl.textContent = "No podés sumarte cortes en tu propia barbería.";
            } else if (yaSumoHoy) {
                estadoPinDiarioEl.textContent = `Ya sumaste hoy en ${shop.nombre} (1 corte por día).`;
            } else {
                estadoPinDiarioEl.textContent = `Ingresá el PIN del día en ${shop.nombre} (1 corte por día).`;
            }
        }

        const idCanje = selectBarberiaCanje?.value || barberiaActivaId;
        const shopCanje = barberiasMap[idCanje];
        const pendiente = canjesPendientes[idCanje] || null;

        if (shopCanje) {
            if (pendiente) {
                if (recompensaEstadoEl) recompensaEstadoEl.textContent = "Pendiente";
                if (codigoCanjeBoxEl) codigoCanjeBoxEl.style.display = "block";
                if (codigoCanjeEl) codigoCanjeEl.textContent = pendiente.codigo;
                if (btnSolicitarCanje) {
                    btnSolicitarCanje.disabled = true;
                    btnSolicitarCanje.textContent = "Esperando barbero";
                }
            } else if (!shopCanje.esPropia && shopCanje.cortes >= shopCanje.meta) {
                if (recompensaEstadoEl) recompensaEstadoEl.textContent = "Listo";
                if (codigoCanjeBoxEl) codigoCanjeBoxEl.style.display = "none";
                if (btnSolicitarCanje) {
                    btnSolicitarCanje.disabled = false;
                    btnSolicitarCanje.textContent = "Canjear";
                }
            } else {
                const faltanCanje = Math.max(0, shopCanje.meta - shopCanje.cortes);
                if (recompensaEstadoEl) recompensaEstadoEl.textContent = `${shopCanje.cortes}/${shopCanje.meta}`;
                if (codigoCanjeBoxEl) codigoCanjeBoxEl.style.display = "none";
                if (btnSolicitarCanje) {
                    btnSolicitarCanje.disabled = true;
                    btnSolicitarCanje.textContent = shopCanje.esPropia ? "Barbería propia" : `Faltan ${faltanCanje}`;
                }
            }
        }
    }

    // =========================================================================
    // 6. EVENTOS DE FORMULARIOS Y SELECTORES
    // =========================================================================
    inputAvatarUsuario?.addEventListener("change", (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
            Swal.fire({
                ...swalBase,
                title: "Formato no válido",
                text: "Subí una imagen en formato PNG, JPG o WEBP.",
                icon: "warning"
            });
            inputAvatarUsuario.value = "";
            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            Swal.fire({
                ...swalBase,
                title: "Imagen muy pesada",
                text: "La foto de perfil no puede superar los 2 MB.",
                icon: "warning"
            });
            inputAvatarUsuario.value = "";
            return;
        }

        if (urlPreviewAvatarTemporal) {
            URL.revokeObjectURL(urlPreviewAvatarTemporal);
        }

        archivoAvatarSeleccionado = file;
        urlPreviewAvatarTemporal = URL.createObjectURL(file);
        if (previewAvatarUsuario) {
            previewAvatarUsuario.src = urlPreviewAvatarTemporal;
        }
    });

    inputTelefonoUsuario?.addEventListener("input", () => {
        inputTelefonoUsuario.value = inputTelefonoUsuario.value.replace(/\D/g, "").slice(0, 15);
    });

    formConfigUsuario?.addEventListener("submit", async (e) => {
        e.preventDefault();

        const rawNombre = (inputNombreUsuario?.value || "").trim();
        const nombreLimpio = rawNombre
            .toLowerCase()
            .replace(/[^a-z0-9._-]/g, "");
        const telefonoLimpio = (inputTelefonoUsuario?.value || "")
            .replace(/\D/g, "")
            .trim();

        if (rawNombre !== "" && nombreLimpio.length < 2) {
            await Swal.fire({
                ...swalBase,
                title: "Nombre inválido",
                text: "Ingresá un nombre o usuario válido (mínimo 2 caracteres).",
                icon: "warning"
            });
            return;
        }

        if (telefonoLimpio !== "" && !/^\d{5,15}$/.test(telefonoLimpio)) {
            await Swal.fire({
                ...swalBase,
                title: "Teléfono inválido",
                text: "Ingresá un número válido (entre 5 y 15 dígitos).",
                icon: "warning"
            });
            return;
        }

        const nombreFinal = nombreLimpio !== "" ? nombreLimpio : (perfil?.usuario || "");
        const telefonoFinal = telefonoLimpio !== "" ? telefonoLimpio : (perfil?.numero || "");

        const cambioNombre = nombreFinal !== (perfil?.usuario || "");
        const cambioTelefono = telefonoFinal !== (perfil?.numero || "");
        const cambioAvatar = Boolean(archivoAvatarSeleccionado);

        if (!cambioNombre && !cambioTelefono && !cambioAvatar) {
            await Swal.fire({
                ...swalBase,
                title: "Sin cambios",
                text: "Modificá tu nombre, teléfono o foto de perfil antes de confirmar.",
                icon: "info"
            });
            return;
        }

        const confirmacion = await Swal.fire({
            ...swalBase,
            title: "¿Confirmar cambios?",
            text: "Se actualizarán tus datos en la base de datos.",
            icon: "question",
            showCancelButton: true,
            confirmButtonText: "Confirmar",
            cancelButtonText: "Cancelar"
        });

        if (!confirmacion.isConfirmed) return;

        if (btnGuardarConfigUsuario) btnGuardarConfigUsuario.disabled = true;

        try {
            let avatarUrlFinal = perfil?.avatar_url || "";

            if (cambioAvatar) {
                avatarUrlFinal = await subirAvatarUsuario(archivoAvatarSeleccionado);
            }

            const payloadPerfil = {};
            if (cambioNombre) payloadPerfil.usuario = nombreFinal;
            if (cambioTelefono) payloadPerfil.numero = telefonoFinal;
            if (cambioAvatar) payloadPerfil.avatar_url = avatarUrlFinal;

            const filaGuardada = await guardarPerfilEnBaseDeDatos(userId, payloadPerfil);

            perfil.usuario = filaGuardada.usuario ?? nombreFinal;
            perfil.numero = filaGuardada.numero ?? telefonoFinal;
            if (cambioAvatar) {
                perfil.avatar_url = filaGuardada.avatar_url ?? avatarUrlFinal;
            }
            archivoAvatarSeleccionado = null;

            if (urlPreviewAvatarTemporal) {
                URL.revokeObjectURL(urlPreviewAvatarTemporal);
                urlPreviewAvatarTemporal = null;
            }

            aplicarDatosClienteEnUI();

            await Swal.fire({
                ...swalBase,
                title: "Cambios confirmados",
                text: "Tus datos se actualizaron en la base de datos.",
                icon: "success"
            });
        } catch (err) {
            console.error("Error guardando perfil:", err);
            await Swal.fire({
                ...swalBase,
                title: "No se pudo guardar",
                text: err.message || "Ocurrió un error al actualizar el perfil.",
                icon: "error"
            });
        } finally {
            if (btnGuardarConfigUsuario) btnGuardarConfigUsuario.disabled = false;
        }
    });

    selectBarberiaActiva?.addEventListener("change", (e) => {
        barberiaActivaId = e.target.value;
        actualizarPanelCliente();
    });

    selectBarberiaCanje?.addEventListener("change", () => {
        actualizarPanelCliente();
    });

    listaBarberiasEl?.addEventListener("click", (e) => {
        const item = e.target.closest(".update[data-barberia-id]");
        if (!item) return;
        barberiaActivaId = item.dataset.barberiaId;
        refrescarSelectoresBarberias();
        actualizarPanelCliente();
    });

    inputPinCliente?.addEventListener("input", () => {
        inputPinCliente.value = inputPinCliente.value.replace(/\D/g, "").slice(0, 4);
    });

    formSumarPin?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const pinIngresado = (inputPinCliente?.value || "").trim();
        const shop = barberiasMap[barberiaActivaId];
        if (!shop) return;

        if (shop.esPropia) {
            Swal.fire({ ...swalBase, title: "Barbería propia", text: "No podés sumarte cortes en tu propia barbería.", icon: "warning" });
            return;
        }

        if (sumadoHoy(shop)) {
            Swal.fire({ ...swalBase, title: "Límite diario alcanzado", text: "Solo podés sumar 1 corte por día en esta barbería.", icon: "info" });
            return;
        }

        if (!/^\d{4}$/.test(pinIngresado)) {
            Swal.fire({ ...swalBase, title: "PIN inválido", text: "Ingresá un PIN de 4 dígitos.", icon: "warning" });
            return;
        }

        const { data: rpcData, error: rpcError } = await supabaseClient.rpc("validar_pin_y_sumar_corte", {
            p_barberia_id: shop.id,
            p_pin: pinIngresado
        });

        if (rpcError) {
            Swal.fire({ ...swalBase, title: "No se pudo sumar", text: rpcError.message, icon: "error" });
            return;
        }

        const resultado = Array.isArray(rpcData) ? rpcData[0] : rpcData;
        if (inputPinCliente) inputPinCliente.value = "";

        await cargarBarberiasYFidelidad({ omitirQr: true });
        refrescarSelectoresBarberias();
        actualizarPanelCliente();

        const shopActual = barberiasMap[shop.id];
        const cortesActuales = Number(resultado?.cortes ?? shopActual?.cortes ?? shop.cortes + 1);
        const fechaAhora = new Date().toISOString();

        agregarFilaHistorial(`Corte #${cortesActuales}`, shop.nombre, fechaAhora, "primary", "Sumado", {
            cortesTexto: `${cortesActuales} / ${shop.meta}`,
            totalCortes: shopActual?.totalCortes ?? shop.totalCortes + 1,
            canjes: shopActual?.canjes ?? shop.canjes,
            referencia: shop.id
        });

        Swal.fire({
            ...swalBase,
            title: "¡Corte sumado!",
            text: `${shop.nombre}: ${cortesActuales}/${shop.meta} cortes.`,
            icon: "success"
        });
    });

    btnSolicitarCanje?.addEventListener("click", async () => {
        const idCanje = selectBarberiaCanje?.value || barberiaActivaId;
        const shopCanje = barberiasMap[idCanje];
        if (!shopCanje || shopCanje.esPropia || shopCanje.cortes < shopCanje.meta) return;

        const confirmacion = await Swal.fire({
            ...swalBase,
            title: `¿Canjear en ${shopCanje.nombre}?`,
            text: "Se generará un código para que el barbero valide y descuente tus puntos en esta barbería.",
            icon: "question",
            showCancelButton: true,
            confirmButtonText: "Generar código",
            cancelButtonText: "Cancelar"
        });

        if (!confirmacion.isConfirmed) return;

        const { data, error } = await supabaseClient.rpc("solicitar_canje_cliente", {
            p_barberia_id: idCanje
        });

        if (error || !data?.ok) {
            await Swal.fire({
                ...swalBase,
                title: "No se pudo generar",
                text: error?.message || data?.error || "Error al solicitar el canje.",
                icon: "error"
            });
            return;
        }

        canjesPendientes[idCanje] = { codigo: data.codigo, estado: "Pendiente" };
        guardarCanjesPendientes();
        actualizarPanelCliente();
        agregarFilaHistorial(`Canje ${data.codigo}`, shopCanje.nombre, new Date().toISOString(), "warning", "Pendiente", {
            cortesTexto: `${shopCanje.cortes} / ${shopCanje.meta}`,
            totalCortes: shopCanje.totalCortes,
            canjes: shopCanje.canjes,
            codigo: data.codigo,
            referencia: shopCanje.id
        });

        await Swal.fire({
            ...swalBase,
            title: `Código ${data.codigo}`,
            text: `Mostralo en ${shopCanje.nombre} para que el barbero apruebe el canje.`,
            icon: "success"
        });
    });

    // =========================================================================
    // 7. SINCRONIZACIÓN DE SESIÓN E INICIALIZACIÓN
    // =========================================================================
    supabaseClient.auth.onAuthStateChange(async (event, nuevaSesion) => {
        if (event === "SIGNED_OUT" || !nuevaSesion?.user) {
            window.location.href = "./index.html";
            return;
        }

        if (nuevaSesion.user.id !== userId) {
            userId = nuevaSesion.user.id;
            barberiasMap = {};
            barberiaActivaId = null;
            cargarCanjesLocales(userId);
            await cargarPerfilActual(nuevaSesion);
            await cargarBarberiasYFidelidad();
            refrescarSelectoresBarberias();
            actualizarPanelCliente();
        }
    });

    cargarCanjesLocales(userId);
    await cargarPerfilActual(session);
    await cargarBarberiasYFidelidad();
    refrescarSelectoresBarberias();
    actualizarPanelCliente();
});