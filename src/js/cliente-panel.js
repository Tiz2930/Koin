document.addEventListener("DOMContentLoaded", async () => {
    const swalBase = {
        background: "#111315",
        color: "#f8fafc",
        confirmButtonColor: "#C5F36A"
    };

    const QR_STORAGE_KEY = "koin_qr_barberia";

    // =========================================================================
    // 1. UTILIDADES UI Y SKELETONS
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
            confirmButtonColor: "#3085d6",
            cancelButtonColor: "#d33",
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
    const inputNombreUsuario = document.getElementById("config-usuario-nombre");
    const inputTelefonoUsuario = document.getElementById("config-usuario-telefono");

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
            try { sessionStorage.setItem(QR_STORAGE_KEY, barQr); } catch {}
        }
        window.location.href = "./index.html";
        return;
    }

    let userId = session.user.id;
    let perfil = null;
    let barberiasMap = {};
    let barberiaActivaId = null;
    let canjesPendientes = {};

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

        document.querySelectorAll(".right .top .profile .info p b, #cliente-nombre-header").forEach((el) => {
            el.textContent = nombreMostrar;
            quitarSkeleton(el);
        });

        document.querySelectorAll(".right .top .profile .info small, #cliente-telefono-header").forEach((el) => {
            el.textContent = telefonoMostrar ? `Tel: ${telefonoMostrar}` : "Cliente";
            quitarSkeleton(el);
        });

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
        const { data: p } = await supabaseClient
            .from("perfiles")
            .select("id, usuario, numero, rol")
            .eq("id", userId)
            .maybeSingle();

        const emailBase = sesionActual?.user?.email || session.user.email || "usuario";
        const fallbackUsuario = emailBase.replace(/^u_/, "").replace(/@.*$/, "");

        perfil = p || {
            id: userId,
            usuario: fallbackUsuario,
            numero: "",
            rol: "cliente"
        };

        aplicarDatosClienteEnUI();
    }

    // =========================================================================
    // 5. UNIÓN POR QR, CARGA Y RENDERIZADO DE BARBERÍAS E HISTORIAL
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
        } catch {}

        const url = new URL(window.location.href);
        if (url.searchParams.has("barberia")) {
            url.searchParams.delete("barberia");
            window.history.replaceState({}, "", url.toString());
        }
    }

    async function unirClienteSiVienePorQr(barberiaId, fidPorBarberia) {
        if (!barberiaId || !barberiasMap[barberiaId]) return false;

        const shop = barberiasMap[barberiaId];
        if (shop.esPropia) {
            limpiarBarberiaQrPendiente();
            return false;
        }

        if (!fidPorBarberia.has(barberiaId)) {
            const { error } = await supabaseClient
                .from("fidelidad_clientes")
                .upsert(
                    {
                        barberia_id: barberiaId,
                        cliente_id: userId,
                        cortes: 0,
                        total_cortes: 0,
                        canjes: 0
                    },
                    { onConflict: "barberia_id,cliente_id", ignoreDuplicates: true }
                );

            if (!error) {
                fidPorBarberia.set(barberiaId, {
                    barberia_id: barberiaId,
                    cortes: 0,
                    total_cortes: 0,
                    canjes: 0,
                    ultimo_corte_en: null
                });
                shop.cortes = 0;
                shop.totalCortes = 0;
                shop.canjes = 0;
                shop.ultimoCorteEn = null;
            }
        }

        limpiarBarberiaQrPendiente();
        return true;
    }

    function agregarFilaHistorial(actividad, barberiaNombre, fechaIso, estadoClase, estadoTexto) {
        if (!historialBody) return;
        const filaVacia = historialBody.querySelector("tr[data-empty]");
        if (filaVacia) filaVacia.remove();

        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>${actividad}</td>
            <td>${barberiaNombre}</td>
            <td>${formatearFecha(fechaIso)}</td>
            <td class="${estadoClase}">${estadoTexto}</td>
            <td class="primary">Ver</td>
        `;
        historialBody.prepend(tr);
    }

    function renderizarHistorialInicial() {
        if (!historialBody) return;
        const registros = Object.values(barberiasMap).filter((b) => b.totalCortes > 0 || b.canjes > 0);

        if (registros.length === 0) {
            historialBody.innerHTML = `
                <tr data-empty="true">
                    <td colspan="5">Todavía no tenés cortes registrados. Sumá tu primer corte con el PIN de tu barbería.</td>
                </tr>
            `;
            return;
        }

        historialBody.innerHTML = registros.map((b) => `
            <tr>
                <td>Corte #${b.cortes} (Total: ${b.totalCortes})</td>
                <td>${b.nombre}</td>
                <td>${formatearFecha(b.ultimoCorteEn)}</td>
                <td class="primary">${b.cortes >= b.meta ? "Listo" : "Sumado"}</td>
                <td class="primary">Ver</td>
            </tr>
        `).join("");
    }

    async function cargarBarberiasYFidelidad() {
        let listaBarberias = [];

        const resConMeta = await supabaseClient
            .from("barberias")
            .select("id, nombre, slug, meta_cortes, dueno_id")
            .order("nombre", { ascending: true });

        if (!resConMeta.error && Array.isArray(resConMeta.data)) {
            listaBarberias = resConMeta.data;
        } else {
            const resBase = await supabaseClient
                .from("barberias")
                .select("id, nombre, slug, dueno_id")
                .order("nombre", { ascending: true });
            listaBarberias = resBase.data || [];
        }

        if (listaBarberias.length === 0) {
            barberiasMap = {};
            barberiaActivaId = null;
            if (historialBody) {
                historialBody.innerHTML = `
                    <tr data-empty="true">
                        <td colspan="5">Todavía no hay barberías activas para mostrar historial.</td>
                    </tr>
                `;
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
        for (const b of listaBarberias) {
            const fid = fidPorBarberia.get(b.id);
            barberiasMap[b.id] = {
                id: b.id,
                nombre: b.nombre,
                slug: b.slug,
                esPropia: Boolean(b.dueno_id && b.dueno_id === userId),
                meta: Number(b.meta_cortes) > 0 ? Number(b.meta_cortes) : 10,
                cortes: fid ? Number(fid.cortes) : 0,
                totalCortes: fid ? Number(fid.total_cortes) : 0,
                canjes: fid ? Number(fid.canjes) : 0,
                ultimoCorteEn: fid?.ultimo_corte_en || null
            };
        }

        const idQr = obtenerBarberiaQrPendiente();
        const seUnioPorQr = idQr ? await unirClienteSiVienePorQr(idQr, fidPorBarberia) : false;

        renderizarHistorialInicial();

        const ids = Object.keys(barberiasMap);
        if (idQr && barberiasMap[idQr]) {
            barberiaActivaId = idQr;
        } else if (!barberiaActivaId || !barberiasMap[barberiaActivaId]) {
            const noPropiaConCortes = ids.find((id) => !barberiasMap[id].esPropia && barberiasMap[id].cortes > 0);
            const primeraNoPropia = ids.find((id) => !barberiasMap[id].esPropia);
            barberiaActivaId = noPropiaConCortes || primeraNoPropia || ids[0];
        }

        if (seUnioPorQr && barberiasMap[idQr]) {
            Swal.fire({
                ...swalBase,
                title: "¡Te uniste a la barbería!",
                text: `Ahora estás vinculado a ${barberiasMap[idQr].nombre}. Ya podés sumar cortes con su PIN diario.`,
                icon: "success"
            });
        }
    }

    function refrescarSelectoresBarberias() {
        const entries = Object.entries(barberiasMap);

        quitarSkeleton(selectBarberiaActiva);
        quitarSkeleton(selectBarberiaCanje);
        quitarSkeleton(listaBarberiasEl);

        if (entries.length === 0) {
            if (selectBarberiaActiva) selectBarberiaActiva.innerHTML = `<option value="">Sin barberías activas</option>`;
            if (selectBarberiaCanje) selectBarberiaCanje.innerHTML = `<option value="">Sin barberías activas</option>`;
            if (listaBarberiasEl) listaBarberiasEl.innerHTML = `<p class="text-muted">Aún no hay barberías registradas.</p>`;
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
            listaBarberiasEl.innerHTML = entries.map(([id, shop]) => `
                <div class="update" data-barberia-id="${id}">
                    <div class="profile-photo">
                        <img src="./img/userLogin/user.svg" alt="">
                    </div>
                    <div class="message">
                        <p><b>${shop.nombre}</b> — ${shop.cortes}/${shop.meta}</p>
                    </div>
                </div>
            `).join("");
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
            if (tituloBarberiaEl) tituloBarberiaEl.textContent = "Sin barberías disponibles";
            if (cortesTextoEl) cortesTextoEl.textContent = "0 / 10";
            if (barraProgresoEl) barraProgresoEl.style.width = "0%";
            if (faltantesTextoEl) faltantesTextoEl.textContent = "Escaneá el QR de una barbería para unirte.";
            if (estadoPinDiarioEl) estadoPinDiarioEl.textContent = "Sin barbería seleccionada.";
            if (recompensaEstadoEl) recompensaEstadoEl.textContent = "0/10";
            if (inputPinCliente) inputPinCliente.disabled = true;
            if (btnSumarPin) btnSumarPin.disabled = true;
            return;
        }

        if (tituloBarberiaEl) tituloBarberiaEl.textContent = shop.nombre;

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
    inputTelefonoUsuario?.addEventListener("input", () => {
        inputTelefonoUsuario.value = inputTelefonoUsuario.value.replace(/\D/g, "").slice(0, 15);
    });

    formConfigUsuario?.addEventListener("submit", async (e) => {
        e.preventDefault();

        const nombreLimpio = (inputNombreUsuario?.value || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
        const telefonoLimpio = (inputTelefonoUsuario?.value || "").replace(/\D/g, "").trim();

        if (!nombreLimpio) {
            Swal.fire({ ...swalBase, title: "Usuario requerido", text: "Ingresá un nombre de usuario válido.", icon: "warning" });
            return;
        }

        if (!/^\d{5,15}$/.test(telefonoLimpio)) {
            Swal.fire({ ...swalBase, title: "Teléfono inválido", text: "Ingresá un número válido (solo dígitos).", icon: "warning" });
            return;
        }

        const { error: updateError } = await supabaseClient
            .from("perfiles")
            .update({ usuario: nombreLimpio, numero: telefonoLimpio })
            .eq("id", userId);

        if (updateError) {
            Swal.fire({ ...swalBase, title: "No se pudo guardar", text: updateError.message, icon: "error" });
            return;
        }

        perfil.usuario = nombreLimpio;
        perfil.numero = telefonoLimpio;
        aplicarDatosClienteEnUI();

        Swal.fire({
            ...swalBase,
            title: "Configuración guardada",
            text: "Tus datos se actualizaron correctamente.",
            icon: "success"
        });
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

        await cargarBarberiasYFidelidad();
        refrescarSelectoresBarberias();
        actualizarPanelCliente();

        const cortesActuales = Number(resultado?.cortes ?? barberiasMap[shop.id]?.cortes ?? shop.cortes + 1);
        agregarFilaHistorial(`Corte #${cortesActuales}`, shop.nombre, new Date().toISOString(), "primary", "Sumado");

        Swal.fire({
            ...swalBase,
            title: "¡Corte sumado!",
            text: `${shop.nombre}: ${cortesActuales}/${shop.meta} cortes.`,
            icon: "success"
        });
    });

    btnSolicitarCanje?.addEventListener("click", () => {
        const idCanje = selectBarberiaCanje?.value || barberiaActivaId;
        const shopCanje = barberiasMap[idCanje];
        if (!shopCanje || shopCanje.esPropia || shopCanje.cortes < shopCanje.meta) return;

        Swal.fire({
            ...swalBase,
            title: `¿Canjear en ${shopCanje.nombre}?`,
            text: "Se generará un código para que el barbero valide y descuente tus puntos en esta barbería.",
            icon: "question",
            showCancelButton: true,
            confirmButtonText: "Generar código",
            cancelButtonText: "Cancelar"
        }).then((result) => {
            if (result.isConfirmed) {
                const codigo = `KJN-${Math.floor(1000 + Math.random() * 9000)}`;
                canjesPendientes[idCanje] = { codigo, estado: "Pendiente" };
                guardarCanjesPendientes();
                actualizarPanelCliente();
                agregarFilaHistorial(`Canje ${codigo}`, shopCanje.nombre, new Date().toISOString(), "warning", "Pendiente");

                Swal.fire({
                    ...swalBase,
                    title: `Código ${codigo}`,
                    text: `Mostralo en ${shopCanje.nombre} para que el barbero apruebe el canje.`,
                    icon: "success"
                });
            }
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