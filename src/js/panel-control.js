document.addEventListener("DOMContentLoaded", async () => {
    const swalBase = {
        background: "#121214",
        color: "#F8F6EF",
        confirmButtonColor: "#E5B84B",
        cancelButtonColor: "#2C2A24"
    };

    // =========================================================================
    // 1. PRELOADER, SKELETONS Y UTILIDADES
    // =========================================================================
    let yaMostrado = false;
    const mostrarPanel = () => {
        if (yaMostrado) return;
        yaMostrado = true;
        document.body.classList.remove("koin-loading");
        document.documentElement.classList.remove("koin-preloading");
    };

    const fallbackTimeout = setTimeout(mostrarPanel, 3000);

    window.addEventListener("pageshow", () => {
        if (yaMostrado) {
            document.body.classList.remove("koin-loading");
            document.documentElement.classList.remove("koin-preloading");
        }
    });

    function quitarSkeleton(el) {
        if (!el) return;
        el.classList.remove("skeleton", "skeleton-line", "skeleton-num", "skeleton-qr", "skeleton-row");
        el.removeAttribute("aria-busy");
    }

    function formatearFecha(fechaIso) {
        if (!fechaIso) return "-";
        const dObj = new Date(fechaIso);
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

    function abrirModalDetalleBarbero(detalle) {
        const filas = [
            ["Operación", detalle.actividad || "-"],
            ["Cliente", detalle.cliente || "-"],
            ["Teléfono", detalle.telefono || "No registrado"],
            ["Barbería", detalle.barberia || "-"],
            ["Estado", detalle.estado || "-"],
            ["Fecha", detalle.fechaTexto || "-"],
            ["Cortes actuales", detalle.cortesTexto || "-"],
            ["Total acumulados", detalle.totalCortes ?? "-"],
            ["Canjes realizados", detalle.canjes ?? "-"],
            ["Código de canje", detalle.codigo || "No aplica"],
            ["Cliente ID", detalle.clienteId || "-"]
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

    function generarSlugBase(texto) {
        return (texto || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 40) || "barberia";
    }

    // =========================================================================
    // 2. MENÚ MÓVIL, SIDEBAR Y CIERRE DE SESIÓN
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

    // =========================================================================
    // 3. REFERENCIAS DEL DOM
    // =========================================================================
    const dateInput = document.querySelector('.dash-main .date input[type="date"]');
    if (dateInput && !dateInput.value) {
        dateInput.value = new Date().toLocaleDateString("en-CA");
    }

    const pinActualEl = document.getElementById("pin-actual");
    const pinCardEl = document.querySelector(".insights .pin .left h1");
    const btnGenerarPin = document.getElementById("btn-generar-pin");
    const btnCopiarPin = document.getElementById("btn-copiar-pin");

    const headerNombreEl = document.querySelector(".right .top .profile .info p b");
    const headerRolEl = document.querySelector(".right .top .profile .info small");
    const headerLogoImgEl = document.querySelector(".right .top .profile .profile-photo img");
    const canjeosTbody = document.querySelector(".canjeos tbody");
    const updatesContainer = document.querySelector(".recent-updates .updates");
    const totalClientesEl = document.querySelector(".insights .clientes .left h1");
    const btnValidarCanjeCliente = document.getElementById("btn-validar-canje-cliente");

    const formConfigBarberia = document.getElementById("form-config-barberia");
    const inputLogoBarberia = document.getElementById("config-logo-input");
    const previewLogoBarberia = document.getElementById("config-logo-preview");
    const inputNombreBarberia = document.getElementById("config-nombre-barberia");
    const inputNombreBarbero = document.getElementById("config-barbero");
    const inputMetaCortes = document.getElementById("config-meta-cortes");

    function pintarPin(pin) {
        const valor = pin || "----";
        if (pinActualEl) {
            pinActualEl.textContent = valor;
            quitarSkeleton(pinActualEl);
        }
        if (pinCardEl) {
            pinCardEl.textContent = valor;
            quitarSkeleton(pinCardEl);
        }
    }

    if (typeof supabaseClient === "undefined") {
        clearTimeout(fallbackTimeout);
        mostrarPanel();
        return;
    }

    // =========================================================================
    // 4. RESOLUCIÓN DE SLUG ÚNICO PARA QR
    // =========================================================================
    async function resolverSlugUnico(nombreBase, barberiaIdActual) {
        const base = generarSlugBase(nombreBase);
        const { data: existentes } = await supabaseClient
            .from("barberias")
            .select("id, slug")
            .ilike("slug", `${base}%`);

        const ocupados = new Set(
            (existentes || [])
                .filter((row) => row.id !== barberiaIdActual)
                .map((row) => row.slug)
        );

        if (!ocupados.has(base)) return base;

        for (let i = 2; i <= 50; i++) {
            const candidato = `${base}-${i}`;
            if (!ocupados.has(candidato)) return candidato;
        }
        return `${base}-${Date.now().toString().slice(-4)}`;
    }

    async function actualizarPerfilConfirmado(uid, payload) {
        const { data: actualizada, error } = await supabaseClient
            .from("perfiles")
            .update(payload)
            .eq("id", uid)
            .select("id, usuario, numero, rol")
            .maybeSingle();

        if (error) {
            throw new Error(error.message);
        }

        if (!actualizada) {
            throw new Error("No se actualizó ninguna fila en perfiles (verificá políticas RLS o sesión).");
        }

        return actualizada;
    }

    // =========================================================================
    // 5. CARGA INICIAL DE SESIÓN, PERFIL Y BARBERÍA
    // =========================================================================
    try {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (!session?.user) {
            window.location.href = "./index.html";
            return;
        }

        const userId = session.user.id;

        supabaseClient.auth.onAuthStateChange((event, nuevaSesion) => {
            if (event === "SIGNED_OUT" || !nuevaSesion?.user) {
                window.location.href = "./index.html";
                return;
            }
            if (nuevaSesion.user.id !== userId) {
                window.location.reload();
            }
        });

        const { data: perfil, error: perfilError } = await supabaseClient
            .from("perfiles")
            .select("usuario, numero, rol")
            .eq("id", userId)
            .maybeSingle();

        if (perfilError) {
            console.warn("Error leyendo perfil:", perfilError.message);
        }

        if (perfil && perfil.rol !== "barbero") {
            window.location.href = "./cliente-panel.html";
            return;
        }

        let nombreBarbero = (
            perfil?.usuario ||
            (session.user.email || "Barbero").replace(/^u_/, "").replace(/@.*$/, "")
        ).trim();

        const { data: rpcBarberia, error: barError } = await supabaseClient.rpc("obtener_pin_diario");
        const barberiaData = Array.isArray(rpcBarberia) ? rpcBarberia[0] : rpcBarberia;

        if (barError || !barberiaData) {
            console.error("Error cargando barbería:", barError);
            clearTimeout(fallbackTimeout);
            mostrarPanel();
            return;
        }

        const barberiaId = barberiaData.barberia_id || barberiaData.id;

        let metaCortesActual = 10;
        let slugActual = barberiaData.slug || null;
        let logoUrlActual = barberiaData.logo_url || null;

        if (barberiaId) {
            const { data: detalleBar } = await supabaseClient
                .from("barberias")
                .select("nombre, slug, meta_cortes, logo_url")
                .eq("id", barberiaId)
                .maybeSingle();

            if (detalleBar) {
                if (detalleBar.nombre) barberiaData.nombre = detalleBar.nombre;
                if (detalleBar.slug) slugActual = detalleBar.slug;
                if (detalleBar.logo_url) logoUrlActual = detalleBar.logo_url;
                if (Number(detalleBar.meta_cortes) >= 1 && Number(detalleBar.meta_cortes) <= 50) {
                    metaCortesActual = Number(detalleBar.meta_cortes);
                }
            }
        }

        const barberia = {
            ...barberiaData,
            id: barberiaId,
            barberia_id: barberiaId,
            slug: slugActual,
            meta_cortes: metaCortesActual,
            logo_url: logoUrlActual
        };

        function pintarEncabezadoPanel() {
            if (headerNombreEl) {
                headerNombreEl.textContent = nombreBarbero;
                quitarSkeleton(headerNombreEl);
            }

            const subtituloHeaderEl = document.getElementById("barberia-header-nombre");
            if (subtituloHeaderEl && barberia.nombre) {
                subtituloHeaderEl.textContent = barberia.nombre;
                quitarSkeleton(subtituloHeaderEl);
            }

            if (headerRolEl) {
                const planTexto = barberia.plan ? ` · Plan ${String(barberia.plan).toUpperCase()}` : "";
                headerRolEl.textContent = barberia.nombre
                    ? `${barberia.nombre}${planTexto}`
                    : `Barbero${planTexto}`;
                quitarSkeleton(headerRolEl);
            }

            if (headerLogoImgEl) {
                if (barberia.logo_url) {
                    headerLogoImgEl.src = barberia.logo_url;
                    headerLogoImgEl.alt = `Logo de ${barberia.nombre || "la barbería"}`;
                    headerLogoImgEl.classList.add("barberia-logo-img");
                } else {
                    headerLogoImgEl.src = "./img/userLogin/user.svg";
                    headerLogoImgEl.alt = "";
                    headerLogoImgEl.classList.remove("barberia-logo-img");
                }
                quitarSkeleton(headerLogoImgEl);
            }

            const esVistaCentrada = document.body.classList.contains("page-centered-section");
            const tituloPrincipalEl = document.querySelector("main.dash-main > h1");
            if (tituloPrincipalEl && !esVistaCentrada && !document.getElementById("pin-actual") && barberia.nombre) {
                tituloPrincipalEl.textContent = barberia.nombre;
                quitarSkeleton(tituloPrincipalEl);
            }
        }

        pintarEncabezadoPanel();
        pintarPin(barberia.pin_actual);

        // =====================================================================
        // 6. QR EN TARJETA DEL DASHBOARD
        // =====================================================================
        const qrImgEl = document.querySelector(".insights .qr .left img");
        function actualizarQrDashboard() {
            if (!qrImgEl || !barberia.id) return;
            const basePath = window.location.pathname.replace(/[^/]*$/, "");
            const paramBarberia = barberia.slug || barberia.id;
            const urlCliente = `${window.location.origin}${basePath}cliente-panel.html?barberia=${encodeURIComponent(paramBarberia)}`;
            qrImgEl.src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(urlCliente)}`;
            qrImgEl.alt = `QR de ${barberia.nombre}`;
            quitarSkeleton(qrImgEl);
        }
        actualizarQrDashboard();

        // =====================================================================
        // 7. ACCIONES DE PIN (ROTAR Y COPIAR)
        // =====================================================================
        btnGenerarPin?.addEventListener("click", async () => {
            btnGenerarPin.disabled = true;
            try {
                const { data: rotada, error: errRotar } = await supabaseClient.rpc("rotar_pin_diario");
                const fila = Array.isArray(rotada) ? rotada[0] : rotada;

                if (errRotar || !fila?.pin_actual) {
                    throw new Error(errRotar?.message || "No se pudo rotar el PIN.");
                }

                barberia.pin_actual = fila.pin_actual;
                pintarPin(barberia.pin_actual);

                await Swal.fire({
                    ...swalBase,
                    title: "Nuevo PIN generado",
                    text: `El PIN activo de ${barberia.nombre} ahora es ${barberia.pin_actual}.`,
                    icon: "success"
                });
            } catch (err) {
                Swal.fire({
                    ...swalBase,
                    title: "Error al generar PIN",
                    text: err.message,
                    icon: "error"
                });
            } finally {
                btnGenerarPin.disabled = false;
            }
        });

        btnCopiarPin?.addEventListener("click", async () => {
            const pinTexto = (pinActualEl?.textContent || barberia.pin_actual || "").trim();
            if (!pinTexto || pinTexto === "----") return;

            try {
                await navigator.clipboard.writeText(pinTexto);
                Swal.fire({
                    ...swalBase,
                    title: "PIN copiado",
                    text: `Código ${pinTexto} copiado al portapapeles.`,
                    icon: "success",
                    timer: 1400,
                    showConfirmButton: false
                });
            } catch {
                Swal.fire({
                    ...swalBase,
                    title: "PIN activo",
                    text: `Tu PIN actual es ${pinTexto}.`,
                    icon: "info"
                });
            }
        });

        // =====================================================================
        // 8. CLIENTES, CANJEOS, VALIDACIÓN POR CÓDIGO Y DETALLES
        // =====================================================================
        async function refrescarClientesYCanjes() {
            if (!barberia.id) return;

            const { data: fidelidadRows } = await supabaseClient
                .from("fidelidad_clientes")
                .select("cliente_id, cortes, total_cortes, canjes, ultimo_corte_en, actualizado_en")
                .eq("barberia_id", barberia.id)
                .order("actualizado_en", { ascending: false });

            const listaFidelidad = Array.isArray(fidelidadRows) ? fidelidadRows : [];

            if (totalClientesEl) {
                totalClientesEl.textContent = String(listaFidelidad.length);
                quitarSkeleton(totalClientesEl);
            }

            let perfilesMap = new Map();
            if (listaFidelidad.length > 0) {
                const clienteIds = listaFidelidad.map((r) => r.cliente_id);
                let perfilesClientes = [];

                const resPerfConAvatar = await supabaseClient
                    .from("perfiles")
                    .select("id, usuario, numero, avatar_url")
                    .in("id", clienteIds);

                if (!resPerfConAvatar.error && Array.isArray(resPerfConAvatar.data)) {
                    perfilesClientes = resPerfConAvatar.data;
                } else {
                    const resPerfBase = await supabaseClient
                        .from("perfiles")
                        .select("id, usuario, numero")
                        .in("id", clienteIds);
                    perfilesClientes = resPerfBase.data || [];
                }

                perfilesMap = new Map((perfilesClientes || []).map((p) => [p.id, p]));
            }

            const { data: canjesPendRows } = await supabaseClient
                .from("canjes_pendientes")
                .select("cliente_id, codigo, estado, creado_en, resuelto_en")
                .eq("barberia_id", barberia.id)
                .order("creado_en", { ascending: false });

            const canjePorCliente = new Map();
            for (const c of (canjesPendRows || [])) {
                if (!canjePorCliente.has(c.cliente_id)) {
                    canjePorCliente.set(c.cliente_id, c);
                }
            }

            const metaRef = barberia.meta_cortes || 10;

            if (canjeosTbody) {
                const listosOCanjeados = listaFidelidad.filter((r) => r.cortes >= metaRef || r.canjes > 0 || canjePorCliente.has(r.cliente_id));
                if (listosOCanjeados.length === 0) {
                    canjeosTbody.innerHTML = `<tr><td colspan="5">Todavía no hay canjeos en ${escapeHtml(barberia.nombre)}.</td></tr>`;
                } else {
                    canjeosTbody.innerHTML = listosOCanjeados.map((r) => {
                        const p = perfilesMap.get(r.cliente_id);
                        const canjeInfo = canjePorCliente.get(r.cliente_id);
                        const nombreCliente = p?.usuario || "Cliente";
                        const esPendiente = canjeInfo?.estado === "pendiente" || r.cortes >= metaRef;
                        const estadoTexto = esPendiente ? "Pendiente" : "Canjeado";
                        const fechaRef = canjeInfo?.resuelto_en || canjeInfo?.creado_en || r.ultimo_corte_en || r.actualizado_en;

                        const detalle = {
                            actividad: canjeInfo?.codigo ? `Canje ${canjeInfo.codigo}` : `Corte gratis (${r.cortes}/${metaRef})`,
                            cliente: nombreCliente,
                            telefono: p?.numero || "No registrado",
                            barberia: barberia.nombre,
                            estado: estadoTexto,
                            fechaTexto: formatearFechaHora(fechaRef),
                            cortesTexto: `${r.cortes} / ${metaRef}`,
                            totalCortes: r.total_cortes,
                            canjes: r.canjes,
                            codigo: canjeInfo?.codigo || "No aplica",
                            clienteId: r.cliente_id
                        };

                        const payload = encodeURIComponent(JSON.stringify(detalle));
                        return `
                            <tr data-detalle="${payload}">
                                <td>${escapeHtml(detalle.actividad)}</td>
                                <td>${escapeHtml(nombreCliente)}</td>
                                <td>${escapeHtml(formatearFecha(fechaRef))}</td>
                                <td class="${esPendiente ? "warning" : "primary"}">${estadoTexto}</td>
                                <td class="primary"><button type="button" class="btn-ver-detalle" style="background:none;border:none;color:inherit;font:inherit;cursor:pointer;padding:0;">Detalles</button></td>
                            </tr>
                        `;
                    }).join("");
                }
            }

            if (updatesContainer) {
                if (listaFidelidad.length === 0) {
                    updatesContainer.innerHTML = `<div class="update"><div class="message"><p>Aún no se unieron clientes a <b>${escapeHtml(barberia.nombre)}</b>.</p></div></div>`;
                } else {
                    updatesContainer.innerHTML = listaFidelidad.slice(0, 6).map((r) => {
                        const p = perfilesMap.get(r.cliente_id);
                        const nombreCliente = p?.usuario || "Cliente";
                        const avatarSrc = (p?.avatar_url || "").trim() || "./img/userLogin/user.svg";
                        const avatarClase = p?.avatar_url ? "barberia-logo-img" : "";
                        return `
                            <div class="update">
                                <div class="profile-photo"><img src="${avatarSrc}" alt="${escapeHtml(nombreCliente)}" class="${avatarClase}"></div>
                                <div class="message"><p><b>${escapeHtml(nombreCliente)}</b> — ${r.cortes}/${metaRef} cortes</p></div>
                            </div>
                        `;
                    }).join("");
                }
            }
        }

        canjeosTbody?.addEventListener("click", (e) => {
            const tr = e.target.closest("tr[data-detalle]");
            if (!tr) return;
            try {
                const detalle = JSON.parse(decodeURIComponent(tr.dataset.detalle));
                abrirModalDetalleBarbero(detalle);
            } catch (err) {
                console.error("Error leyendo detalle:", err);
            }
        });

        if ((canjeosTbody || updatesContainer || totalClientesEl) && barberia.id) {
            await refrescarClientesYCanjes();
        }

        btnValidarCanjeCliente?.addEventListener("click", async () => {
            if (!barberia.id) return;

            const { value: codigoIngresado, isConfirmed } = await Swal.fire({
                ...swalBase,
                title: "Canjear corte de cliente",
                text: "Ingresá el código de canje que te muestra el cliente (ej. KJN-1234).",
                input: "text",
                inputPlaceholder: "KJN-0000",
                showCancelButton: true,
                confirmButtonText: "Confirmar canje",
                cancelButtonText: "Cancelar",
                inputValidator: (val) => {
                    if (!val || !val.trim()) return "Ingresá un código válido.";
                }
            });

            if (!isConfirmed || !codigoIngresado) return;

            btnValidarCanjeCliente.disabled = true;
            try {
                const { data, error } = await supabaseClient.rpc("canjear_con_codigo_cliente", {
                    p_barberia_id: barberia.id,
                    p_codigo: codigoIngresado.trim()
                });

                if (error) throw new Error(error.message);
                if (!data?.ok) throw new Error(data?.error || "No se pudo validar el canje.");

                await refrescarClientesYCanjes();

                await Swal.fire({
                    ...swalBase,
                    title: "¡Canje aprobado!",
                    text: `Código ${data.codigo} validado. Los cortes del cliente quedaron en 0.`,
                    icon: "success"
                });
            } catch (err) {
                await Swal.fire({
                    ...swalBase,
                    title: "No se pudo canjear",
                    text: err.message,
                    icon: "error"
                });
            } finally {
                btnValidarCanjeCliente.disabled = false;
            }
        });

        // =====================================================================
        // 9. CONFIGURACIÓN OPCIONAL DE BARBERÍA, BARBERO, LOGO Y SLUG/QR
        // =====================================================================
        let archivoLogoSeleccionado = null;
        let urlPreviewTemporal = null;

        if (previewLogoBarberia) {
            if (barberia.logo_url) {
                previewLogoBarberia.src = barberia.logo_url;
            }
            quitarSkeleton(previewLogoBarberia);
        }

        if (inputNombreBarberia) {
            inputNombreBarberia.value = barberia.nombre || "";
            quitarSkeleton(inputNombreBarberia);
        }

        if (inputNombreBarbero) {
            inputNombreBarbero.value = nombreBarbero || "";
            quitarSkeleton(inputNombreBarbero);
        }

        if (inputMetaCortes) {
            inputMetaCortes.value = String(barberia.meta_cortes || 10);
            quitarSkeleton(inputMetaCortes);
        }

        inputLogoBarberia?.addEventListener("change", (e) => {
            const file = e.target.files?.[0];
            if (!file) return;

            if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
                Swal.fire({
                    ...swalBase,
                    title: "Formato no válido",
                    text: "Subí una imagen en formato PNG, JPG o WEBP.",
                    icon: "warning"
                });
                inputLogoBarberia.value = "";
                return;
            }

            if (file.size > 2 * 1024 * 1024) {
                Swal.fire({
                    ...swalBase,
                    title: "Imagen muy pesada",
                    text: "El logo no puede superar los 2 MB.",
                    icon: "warning"
                });
                inputLogoBarberia.value = "";
                return;
            }

            if (urlPreviewTemporal) {
                URL.revokeObjectURL(urlPreviewTemporal);
            }

            archivoLogoSeleccionado = file;
            urlPreviewTemporal = URL.createObjectURL(file);
            if (previewLogoBarberia) {
                previewLogoBarberia.src = urlPreviewTemporal;
            }
        });

        formConfigBarberia?.addEventListener("submit", async (e) => {
            e.preventDefault();
            if (!barberia.id) return;

            const valorNombreBar = (inputNombreBarberia?.value || "").trim();
            const valorNombreBarb = (inputNombreBarbero?.value || "")
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9._-]/g, "");
            const rawMeta = (inputMetaCortes?.value || "").trim();
            const metaIngresada = rawMeta === "" ? Number(barberia.meta_cortes || 10) : Number(rawMeta);

            if (valorNombreBar !== "" && valorNombreBar.length < 2) {
                await Swal.fire({
                    ...swalBase,
                    title: "Nombre inválido",
                    text: "El nombre de la barbería debe tener al menos 2 caracteres.",
                    icon: "warning"
                });
                return;
            }

            if (valorNombreBarb !== "" && valorNombreBarb.length < 2) {
                await Swal.fire({
                    ...swalBase,
                    title: "Nombre de barbero inválido",
                    text: "El nombre del barbero debe tener al menos 2 caracteres.",
                    icon: "warning"
                });
                return;
            }

            if (!Number.isInteger(metaIngresada) || metaIngresada < 1 || metaIngresada > 50) {
                await Swal.fire({
                    ...swalBase,
                    title: "Meta inválida",
                    text: "Los cortes requeridos deben estar entre 1 y 50.",
                    icon: "warning"
                });
                return;
            }

            const nombreFinalBar = valorNombreBar !== "" ? valorNombreBar : (barberia.nombre || "");
            const nombreFinalBarb = valorNombreBarb !== "" ? valorNombreBarb : (nombreBarbero || "");
            const metaFinal = metaIngresada;

            const cambioNombreBar = nombreFinalBar !== (barberia.nombre || "");
            const cambioNombreBarb = nombreFinalBarb !== (nombreBarbero || "");
            const cambioMeta = metaFinal !== Number(barberia.meta_cortes || 10);
            const cambioLogo = Boolean(archivoLogoSeleccionado);

            if (!cambioNombreBar && !cambioNombreBarb && !cambioMeta && !cambioLogo) {
                await Swal.fire({
                    ...swalBase,
                    title: "Sin cambios",
                    text: "Modificá algún campo o seleccioná un logo antes de confirmar.",
                    icon: "info"
                });
                return;
            }

            const confirmacion = await Swal.fire({
                ...swalBase,
                title: "¿Confirmar cambios?",
                text: cambioNombreBar
                    ? "Se actualizarán los datos en la base de datos y se regenerará el enlace/QR de tu barbería."
                    : "Se guardarán los cambios en la base de datos.",
                icon: "question",
                showCancelButton: true,
                confirmButtonText: "Confirmar",
                cancelButtonText: "Cancelar"
            });

            if (!confirmacion.isConfirmed) return;

            const btnSubmit = formConfigBarberia.querySelector('button[type="submit"]');
            if (btnSubmit) btnSubmit.disabled = true;

            try {
                let logoUrlFinal = barberia.logo_url || null;

                if (cambioLogo) {
                    const ext = (archivoLogoSeleccionado.name.split(".").pop() || "png").toLowerCase();
                    const rutaArchivo = `${userId}/logo-${Date.now()}.${ext}`;

                    const { error: uploadError } = await supabaseClient.storage
                        .from("logos-barberias")
                        .upload(rutaArchivo, archivoLogoSeleccionado, {
                            cacheControl: "3600",
                            upsert: true
                        });

                    if (uploadError) {
                        throw new Error("No se pudo subir el logo: " + uploadError.message);
                    }

                    const { data: publicUrlData } = supabaseClient.storage
                        .from("logos-barberias")
                        .getPublicUrl(rutaArchivo);

                    logoUrlFinal = publicUrlData?.publicUrl || logoUrlFinal;
                }

                const payloadBarberia = {};
                if (cambioNombreBar) {
                    payloadBarberia.nombre = nombreFinalBar;
                    payloadBarberia.slug = await resolverSlugUnico(nombreFinalBar, barberia.id);
                }
                if (cambioMeta) {
                    payloadBarberia.meta_cortes = metaFinal;
                }
                if (cambioLogo) {
                    payloadBarberia.logo_url = logoUrlFinal;
                }

                if (Object.keys(payloadBarberia).length > 0) {
                    const { data: barActualizada, error: errBar } = await supabaseClient
                        .from("barberias")
                        .update(payloadBarberia)
                        .eq("id", barberia.id)
                        .eq("dueno_id", userId)
                        .select("id, nombre, slug, meta_cortes, logo_url")
                        .maybeSingle();

                    if (errBar) {
                        throw new Error(errBar.message);
                    }
                    if (!barActualizada) {
                        throw new Error("No se actualizó ninguna fila en barberias (verificá políticas RLS).");
                    }
                }

                if (cambioNombreBarb) {
                    const perfilActualizado = await actualizarPerfilConfirmado(userId, { usuario: nombreFinalBarb });
                    nombreBarbero = perfilActualizado.usuario || nombreFinalBarb;
                }

                barberia.nombre = nombreFinalBar;
                if (payloadBarberia.slug) barberia.slug = payloadBarberia.slug;
                barberia.meta_cortes = metaFinal;
                barberia.logo_url = logoUrlFinal;
                nombreBarbero = nombreFinalBarb;
                archivoLogoSeleccionado = null;

                if (urlPreviewTemporal) {
                    URL.revokeObjectURL(urlPreviewTemporal);
                    urlPreviewTemporal = null;
                }

                if (inputNombreBarberia) inputNombreBarberia.value = barberia.nombre;
                if (inputNombreBarbero) inputNombreBarbero.value = nombreBarbero;
                if (inputMetaCortes) inputMetaCortes.value = String(barberia.meta_cortes);
                if (previewLogoBarberia && barberia.logo_url) previewLogoBarberia.src = barberia.logo_url;

                pintarEncabezadoPanel();
                actualizarQrDashboard();

                await Swal.fire({
                    ...swalBase,
                    title: "Cambios confirmados",
                    text: cambioNombreBar
                        ? "Guardado en la base de datos. Tu QR ahora apunta al enlace actualizado de tu barbería."
                        : "Guardado en la base de datos.",
                    icon: "success"
                });
            } catch (err) {
                console.error("Error confirmando configuración:", err);
                await Swal.fire({
                    ...swalBase,
                    title: "No se pudo guardar",
                    text: err.message || "Revisá la consola para más detalles.",
                    icon: "error"
                });
            } finally {
                if (btnSubmit) btnSubmit.disabled = false;
            }
        });
    } catch (err) {
        console.error("Error en panel-control.js:", err);
    } finally {
        clearTimeout(fallbackTimeout);
        mostrarPanel();
    }
});