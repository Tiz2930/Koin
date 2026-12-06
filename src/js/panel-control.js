document.addEventListener("DOMContentLoaded", async () => {
    const swalBase = {
        background: "#111315",
        color: "#f8fafc",
        confirmButtonColor: "#C5F36A"
    };

    const quitarSkeleton = (el) => {
        if (!el) return;
        el.classList.remove("skeleton", "skeleton-line", "skeleton-num", "skeleton-qr", "skeleton-row");
    };

    const limpiarSkeletons = () => {
        document.querySelectorAll(".skeleton").forEach((el) => quitarSkeleton(el));
    };

    const fallbackTimeout = setTimeout(limpiarSkeletons, 3000);

    // --- MENÚ MÓVIL Y SIDEBAR ---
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

    // --- CERRAR SESIÓN ---
    const logoutBtn = document.getElementById("sesion-cerrar");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", (e) => {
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
    }

    const dateInput = document.querySelector('.dash-main .date input[type="date"]');
    if (dateInput && !dateInput.value) {
        dateInput.value = new Date().toLocaleDateString("en-CA");
    }

    const pinActualEl = document.getElementById("pin-actual");
    const pinCardEl = document.querySelector(".insights .pin .left h1");
    const btnGenerarPin = document.getElementById("btn-generar-pin");
    const btnCopiarPin = document.getElementById("btn-copiar-pin");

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
        limpiarSkeletons();
        return;
    }

    try {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (!session?.user) {
            window.location.href = "./index.html";
            return;
        }

        const userId = session.user.id;

        const { data: perfil } = await supabaseClient
            .from("perfiles")
            .select("usuario, numero, rol")
            .eq("id", userId)
            .single();

        if (perfil && perfil.rol !== "barbero") {
            window.location.href = "./cliente-panel.html";
            return;
        }

        const nombreBarbero = (
            perfil?.usuario ||
            (session.user.email || "Barbero").replace(/^u_/, "").replace(/@.*$/, "")
        ).trim();

        const headerNombreEl = document.querySelector(".right .top .profile .info p b");
        const headerRolEl = document.querySelector(".right .top .profile .info small");

        if (headerNombreEl) {
            headerNombreEl.textContent = nombreBarbero;
            quitarSkeleton(headerNombreEl);
        }

        const { data: rpcBarberia, error: barError } = await supabaseClient.rpc("obtener_pin_diario");
        const barberia = Array.isArray(rpcBarberia) ? rpcBarberia[0] : rpcBarberia;

        if (barError || !barberia) {
            console.error("Error cargando barbería:", barError);
            clearTimeout(fallbackTimeout);
            limpiarSkeletons();
            return;
        }

        if (headerRolEl) {
            headerRolEl.textContent = barberia.plan
                ? `Barbero · Plan ${String(barberia.plan).toUpperCase()}`
                : "Barbero";
            quitarSkeleton(headerRolEl);
        }

        const tituloBarberiaEl = document.querySelector(".dash-main > h1");
        if (tituloBarberiaEl && !document.getElementById("pin-actual")) {
            tituloBarberiaEl.textContent = barberia.nombre;
            quitarSkeleton(tituloBarberiaEl);
        }

        pintarPin(barberia.pin_actual);

        const qrImgEl = document.querySelector(".insights .qr .left img");
        if (qrImgEl && barberia.barberia_id) {
            qrImgEl.onload = () => quitarSkeleton(qrImgEl);
            qrImgEl.onerror = () => quitarSkeleton(qrImgEl);
            const basePath = window.location.pathname.replace(/[^/]*$/, "");
            const urlCliente = `${window.location.origin}${basePath}cliente-panel.html?barberia=${encodeURIComponent(barberia.barberia_id)}`;
            qrImgEl.src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(urlCliente)}`;
            qrImgEl.alt = `QR de ${barberia.nombre}`;
        } else {
            quitarSkeleton(qrImgEl);
        }

        if (btnGenerarPin) {
            btnGenerarPin.addEventListener("click", async () => {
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
        }

        if (btnCopiarPin) {
            btnCopiarPin.addEventListener("click", async () => {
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
        }

        const canjeosTbody = document.querySelector(".canjeos tbody");
        const updatesContainer = document.querySelector(".recent-updates .updates");
        const totalClientesEl = document.querySelector(".insights .clientes .left h1");

        if ((canjeosTbody || updatesContainer || totalClientesEl) && barberia.barberia_id) {
            const { data: fidelidadRows } = await supabaseClient
                .from("fidelidad_clientes")
                .select("cliente_id, cortes, total_cortes, canjes, ultimo_corte_en, actualizado_en")
                .eq("barberia_id", barberia.barberia_id)
                .order("actualizado_en", { ascending: false });

            const listaFidelidad = Array.isArray(fidelidadRows) ? fidelidadRows : [];

            if (totalClientesEl) {
                totalClientesEl.textContent = String(listaFidelidad.length);
                quitarSkeleton(totalClientesEl);
            }

            let perfilesMap = new Map();
            if (listaFidelidad.length > 0) {
                const clienteIds = listaFidelidad.map((r) => r.cliente_id);
                const { data: perfilesClientes } = await supabaseClient
                    .from("perfiles")
                    .select("id, usuario, numero")
                    .in("id", clienteIds);

                perfilesMap = new Map((perfilesClientes || []).map((p) => [p.id, p]));
            }

            const formatearFecha = (fechaIso) => {
                if (!fechaIso) return "-";
                const dObj = new Date(fechaIso);
                const d = String(dObj.getDate()).padStart(2, "0");
                const m = String(dObj.getMonth() + 1).padStart(2, "0");
                const y = dObj.getFullYear();
                return `${d}-${m}-${y}`;
            };

            if (canjeosTbody) {
                const listosOCanjeados = listaFidelidad.filter((r) => r.cortes >= 10 || r.canjes > 0);
                if (listosOCanjeados.length === 0) {
                    canjeosTbody.innerHTML = `<tr><td colspan="5">Todavía no hay canjeos en ${barberia.nombre}.</td></tr>`;
                } else {
                    canjeosTbody.innerHTML = listosOCanjeados.map((r) => {
                        const p = perfilesMap.get(r.cliente_id);
                        const nombreCliente = p?.usuario || "Cliente";
                        const esListo = r.cortes >= 10;
                        return `
                            <tr>
                                <td>Corte gratis (${r.cortes}/10)</td>
                                <td>${nombreCliente}</td>
                                <td>${formatearFecha(r.ultimo_corte_en || r.actualizado_en)}</td>
                                <td class="${esListo ? "warning" : "primary"}">${esListo ? "Pendiente" : "Canjeado"}</td>
                                <td class="primary">Detalles</td>
                            </tr>
                        `;
                    }).join("");
                }
            }

            if (updatesContainer) {
                if (listaFidelidad.length === 0) {
                    updatesContainer.innerHTML = `<div class="update"><div class="message"><p>Aún no se unieron clientes a <b>${barberia.nombre}</b>.</p></div></div>`;
                } else {
                    updatesContainer.innerHTML = listaFidelidad.slice(0, 6).map((r) => {
                        const p = perfilesMap.get(r.cliente_id);
                        const nombreCliente = p?.usuario || "Cliente";
                        return `
                            <div class="update">
                                <div class="profile-photo"><img src="./img/userLogin/user.svg" alt=""></div>
                                <div class="message"><p><b>${nombreCliente}</b> — ${r.cortes}/10 cortes</p></div>
                            </div>
                        `;
                    }).join("");
                }
            }
        }
    } catch (err) {
        console.error("Error en panel-control.js:", err);
    } finally {
        clearTimeout(fallbackTimeout);
        limpiarSkeletons();
    }
});