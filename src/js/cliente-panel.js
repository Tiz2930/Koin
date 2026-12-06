document.addEventListener('DOMContentLoaded', () => {
    const STORAGE_KEY_PERFIL = 'koin_usuario_perfil';
    const STORAGE_KEY_BARBERIAS = 'koin_usuario_barberias';

    const perfilDefault = {
        nombre: 'Tiziano Schwindt',
        telefono: ''
    };

    const barberiasDefault = {
        'timoteo-cuts': {
            nombre: 'Barberia Timoteo',
            cortes: 7,
            meta: 10,
            ultimoDiaSumado: null,
            canjePendiente: null
        },
        'koin-club-centro': {
            nombre: 'Koin Club Centro',
            cortes: 10,
            meta: 10,
            ultimoDiaSumado: null,
            canjePendiente: null
        },
        'navaja-sur': {
            nombre: 'Navaja Sur',
            cortes: 2,
            meta: 10,
            ultimoDiaSumado: null,
            canjePendiente: null
        }
    };

    function clonarBarberiasDefault() {
        return Object.fromEntries(
            Object.entries(barberiasDefault).map(([slug, shop]) => [
                slug,
                {
                    ...shop,
                    canjePendiente: shop.canjePendiente ? { ...shop.canjePendiente } : null
                }
            ])
        );
    }

    let perfil = cargarPerfil();
    let barberias = cargarBarberias();
    let barberiaActivaSlug = 'timoteo-cuts';

    function cargarPerfil() {
        try {
            const guardado = localStorage.getItem(STORAGE_KEY_PERFIL);
            return guardado ? { ...perfilDefault, ...JSON.parse(guardado) } : { ...perfilDefault };
        } catch {
            return { ...perfilDefault };
        }
    }

    function guardarPerfil() {
        localStorage.setItem(STORAGE_KEY_PERFIL, JSON.stringify(perfil));
    }

    function cargarBarberias() {
        try {
            const guardado = localStorage.getItem(STORAGE_KEY_BARBERIAS);
            return guardado ? JSON.parse(guardado) : clonarBarberiasDefault();
        } catch {
            return clonarBarberiasDefault();
        }
    }

    function guardarBarberias() {
        localStorage.setItem(STORAGE_KEY_BARBERIAS, JSON.stringify(barberias));
    }

    function obtenerPrimerNombre(nombreCompleto) {
        const limpio = (nombreCompleto || '').trim();
        return limpio ? limpio.split(/\s+/)[0] : 'Usuario';
    }

    function aplicarNombreEnPerfil() {
        const primerNombre = obtenerPrimerNombre(perfil.nombre);
        document.querySelectorAll('.right .top .profile .info p b').forEach((el) => {
            el.textContent = primerNombre;
        });
    }

    // --- CONFIGURACIÓN DE USUARIO (configuracion-user.html) ---
    const formConfigUsuario = document.getElementById('form-config-usuario');
    const inputNombreUsuario = document.getElementById('config-usuario-nombre');
    const inputTelefonoUsuario = document.getElementById('config-usuario-telefono');

    if (inputNombreUsuario) {
        inputNombreUsuario.value = perfil.nombre;
    }

    if (inputTelefonoUsuario) {
        inputTelefonoUsuario.value = perfil.telefono;
        inputTelefonoUsuario.addEventListener('input', () => {
            inputTelefonoUsuario.value = inputTelefonoUsuario.value.replace(/\D/g, '').slice(0, 15);
        });
    }

    if (formConfigUsuario) {
        formConfigUsuario.addEventListener('submit', (e) => {
            e.preventDefault();

            const nombreLimpio = (inputNombreUsuario?.value || '').trim();
            const telefonoLimpio = (inputTelefonoUsuario?.value || '').replace(/\D/g, '').trim();

            if (!nombreLimpio) {
                Swal.fire({
                    title: "Nombre requerido",
                    text: "Ingresa tu nombre para guardar los cambios.",
                    icon: "warning",
                    background: "#111315",
                    color: "#f8fafc",
                    confirmButtonColor: "#C5F36A"
                });
                return;
            }

            if (!/^\d{6,15}$/.test(telefonoLimpio)) {
                Swal.fire({
                    title: "Teléfono inválido",
                    text: "Ingresa un número de teléfono válido (solo dígitos, entre 6 y 15 números).",
                    icon: "warning",
                    background: "#111315",
                    color: "#f8fafc",
                    confirmButtonColor: "#C5F36A"
                });
                return;
            }

            perfil.nombre = nombreLimpio;
            perfil.telefono = telefonoLimpio;
            guardarPerfil();
            aplicarNombreEnPerfil();

            Swal.fire({
                title: "Configuración guardada",
                text: "Tus datos de perfil se actualizaron correctamente.",
                icon: "success",
                background: "#111315",
                color: "#f8fafc",
                confirmButtonColor: "#C5F36A"
            });
        });
    }

    // --- PANEL DE CORTES DEL CLIENTE (cliente-panel.html) ---
    const tituloBarberiaEl = document.getElementById('cliente-titulo-barberia');
    const selectBarberiaActiva = document.getElementById('select-barberia-activa');
    const selectBarberiaCanje = document.getElementById('select-barberia-canje');
    const cortesTextoEl = document.getElementById('cliente-cortes-texto');
    const faltantesTextoEl = document.getElementById('cliente-faltantes-texto');
    const barraProgresoEl = document.getElementById('cliente-barra-progreso');
    const recompensaEstadoEl = document.getElementById('cliente-recompensa-estado');
    const codigoCanjeBoxEl = document.getElementById('cliente-codigo-canje-box');
    const codigoCanjeEl = document.getElementById('cliente-codigo-canje');
    const btnSolicitarCanje = document.getElementById('btn-solicitar-canje');
    const estadoPinDiarioEl = document.getElementById('estado-pin-diario');
    const formSumarPin = document.getElementById('form-sumar-pin');
    const inputPinCliente = document.getElementById('input-pin-cliente');
    const historialBody = document.getElementById('cliente-historial-body');
    const listaBarberiasEl = document.getElementById('cliente-lista-barberias');
    const fechaInput = document.getElementById('cliente-fecha');

    if (fechaInput && !fechaInput.value) {
        fechaInput.value = new Date().toISOString().split('T')[0];
    }

    function obtenerClaveHoy() {
        return new Date().toISOString().split('T')[0];
    }

    function formatearFechaHoy() {
        const hoy = new Date();
        const d = String(hoy.getDate()).padStart(2, '0');
        const m = String(hoy.getMonth() + 1).padStart(2, '0');
        const y = hoy.getFullYear();
        return `${d}-${m}-${y}`;
    }

    function agregarFilaHistorial(actividad, barberiaNombre, estadoClase, estadoTexto) {
        if (!historialBody) return;
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${actividad}</td>
            <td>${barberiaNombre}</td>
            <td>${formatearFechaHoy()}</td>
            <td class="${estadoClase}">${estadoTexto}</td>
            <td class="primary">Ver</td>
        `;
        historialBody.prepend(tr);
    }

    function refrescarSelectoresBarberias() {
        const opciones = Object.entries(barberias);

        if (selectBarberiaActiva) {
            selectBarberiaActiva.innerHTML = opciones.map(([slug, shop]) =>
                `<option value="${slug}" ${slug === barberiaActivaSlug ? 'selected' : ''}>${shop.nombre} (${shop.cortes}/${shop.meta})</option>`
            ).join('');
        }

        if (selectBarberiaCanje) {
            const valorActualCanje = selectBarberiaCanje.value && barberias[selectBarberiaCanje.value]
                ? selectBarberiaCanje.value
                : (opciones.find(([, shop]) => shop.cortes >= shop.meta)?.[0] || barberiaActivaSlug);

            selectBarberiaCanje.innerHTML = opciones.map(([slug, shop]) => {
                const listo = shop.cortes >= shop.meta ? ' — Listo' : '';
                return `<option value="${slug}" ${slug === valorActualCanje ? 'selected' : ''}>${shop.nombre} (${shop.cortes}/${shop.meta})${listo}</option>`;
            }).join('');
        }

        if (listaBarberiasEl) {
            listaBarberiasEl.innerHTML = opciones.map(([slug, shop]) => `
                <div class="update" data-barberia="${slug}">
                    <div class="profile-photo">
                        <img src="/img/userLogin/user.svg" alt="">
                    </div>
                    <div class="message">
                        <p><b>${shop.nombre}</b> — ${shop.cortes}/${shop.meta}</p>
                    </div>
                </div>
            `).join('');
        }
    }

    function actualizarPanelCliente() {
        const shop = barberias[barberiaActivaSlug];
        if (!shop) return;

        if (tituloBarberiaEl) {
            tituloBarberiaEl.textContent = shop.nombre;
        }

        const porcentaje = Math.min(100, Math.round((shop.cortes / shop.meta) * 100));
        const restantes = Math.max(0, shop.meta - shop.cortes);

        if (cortesTextoEl) cortesTextoEl.textContent = `${shop.cortes} / ${shop.meta}`;
        if (barraProgresoEl) barraProgresoEl.style.width = `${porcentaje}%`;

        if (faltantesTextoEl) {
            faltantesTextoEl.textContent = shop.cortes >= shop.meta
                ? 'Meta alcanzada en esta barbería.'
                : `Faltan ${restantes} ${restantes === 1 ? 'corte' : 'cortes'} para el corte gratis.`;
        }

        if (estadoPinDiarioEl) {
            estadoPinDiarioEl.textContent = shop.ultimoDiaSumado === obtenerClaveHoy()
                ? `Ya sumaste hoy en ${shop.nombre}.`
                : `1 corte por día en ${shop.nombre}.`;
        }

        const slugCanje = selectBarberiaCanje?.value || barberiaActivaSlug;
        const shopCanje = barberias[slugCanje];

        if (shopCanje) {
            if (shopCanje.canjePendiente) {
                if (recompensaEstadoEl) recompensaEstadoEl.textContent = 'Pendiente';
                if (codigoCanjeBoxEl) codigoCanjeBoxEl.style.display = 'block';
                if (codigoCanjeEl) codigoCanjeEl.textContent = shopCanje.canjePendiente.codigo;
                if (btnSolicitarCanje) {
                    btnSolicitarCanje.disabled = true;
                    btnSolicitarCanje.textContent = 'Esperando barbero';
                }
            } else if (shopCanje.cortes >= shopCanje.meta) {
                if (recompensaEstadoEl) recompensaEstadoEl.textContent = 'Listo';
                if (codigoCanjeBoxEl) codigoCanjeBoxEl.style.display = 'none';
                if (btnSolicitarCanje) {
                    btnSolicitarCanje.disabled = false;
                    btnSolicitarCanje.textContent = 'Canjear';
                }
            } else {
                const faltanCanje = shopCanje.meta - shopCanje.cortes;
                if (recompensaEstadoEl) recompensaEstadoEl.textContent = `${shopCanje.cortes}/${shopCanje.meta}`;
                if (codigoCanjeBoxEl) codigoCanjeBoxEl.style.display = 'none';
                if (btnSolicitarCanje) {
                    btnSolicitarCanje.disabled = true;
                    btnSolicitarCanje.textContent = `Faltan ${faltanCanje}`;
                }
            }
        }
    }

    selectBarberiaActiva?.addEventListener('change', (e) => {
        barberiaActivaSlug = e.target.value;
        actualizarPanelCliente();
    });

    selectBarberiaCanje?.addEventListener('change', () => {
        actualizarPanelCliente();
    });

    listaBarberiasEl?.addEventListener('click', (e) => {
        const item = e.target.closest('.update[data-barberia]');
        if (!item) return;
        barberiaActivaSlug = item.dataset.barberia;
        refrescarSelectoresBarberias();
        actualizarPanelCliente();
    });

    if (inputPinCliente) {
        inputPinCliente.addEventListener('input', () => {
            inputPinCliente.value = inputPinCliente.value.replace(/\D/g, '').slice(0, 4);
        });
    }

    if (formSumarPin && inputPinCliente) {
        formSumarPin.addEventListener('submit', (e) => {
            e.preventDefault();
            const pinIngresado = inputPinCliente.value.trim();
            const shop = barberias[barberiaActivaSlug];
            if (!shop) return;

            if (!/^\d{4}$/.test(pinIngresado)) {
                Swal.fire({
                    title: "PIN inválido",
                    text: "Ingresa un PIN de 4 dígitos.",
                    icon: "warning",
                    background: "#111315",
                    color: "#f8fafc",
                    confirmButtonColor: "#C5F36A"
                });
                return;
            }

            const hoy = obtenerClaveHoy();
            if (shop.ultimoDiaSumado === hoy) {
                Swal.fire({
                    title: "Límite diario alcanzado",
                    text: `Solo puedes sumar 1 corte por día en ${shop.nombre}.`,
                    icon: "info",
                    background: "#111315",
                    color: "#f8fafc",
                    confirmButtonColor: "#C5F36A"
                });
                return;
            }

            if (shop.cortes < shop.meta) {
                shop.cortes += 1;
                shop.ultimoDiaSumado = hoy;
                inputPinCliente.value = '';
                guardarBarberias();
                refrescarSelectoresBarberias();
                actualizarPanelCliente();
                agregarFilaHistorial(`Corte #${shop.cortes}`, shop.nombre, "primary", "Sumado");

                Swal.fire({
                    title: "¡Corte sumado!",
                    text: `${shop.nombre}: ${shop.cortes}/${shop.meta} cortes.`,
                    icon: "success",
                    background: "#111315",
                    color: "#f8fafc",
                    confirmButtonColor: "#C5F36A"
                });
            }
        });
    }

    if (btnSolicitarCanje) {
        btnSolicitarCanje.addEventListener('click', () => {
            const slugCanje = selectBarberiaCanje?.value || barberiaActivaSlug;
            const shopCanje = barberias[slugCanje];
            if (!shopCanje || shopCanje.cortes < shopCanje.meta) return;

            Swal.fire({
                title: `¿Canjear en ${shopCanje.nombre}?`,
                text: "Se generará un código para que el barbero valide y descuente tus puntos en esta barbería.",
                icon: "question",
                background: "#111315",
                color: "#f8fafc",
                showCancelButton: true,
                confirmButtonText: "Generar código",
                cancelButtonText: "Cancelar",
                confirmButtonColor: "#C5F36A"
            }).then((result) => {
                if (result.isConfirmed) {
                    const codigo = `KJN-${Math.floor(1000 + Math.random() * 9000)}`;
                    shopCanje.canjePendiente = { codigo, estado: 'Pendiente' };
                    guardarBarberias();
                    actualizarPanelCliente();
                    agregarFilaHistorial(`Canje ${codigo}`, shopCanje.nombre, "warning", "Pendiente");

                    Swal.fire({
                        title: `Código ${codigo}`,
                        text: `Muéstralo en ${shopCanje.nombre} para que el barbero apruebe el canje.`,
                        icon: "success",
                        background: "#111315",
                        color: "#f8fafc",
                        confirmButtonColor: "#C5F36A"
                    });
                }
            });
        });
    }

    // --- MENÚ MÓVIL ---
    const sideMenu = document.querySelector("aside");
    const menuBtn = document.querySelector("#menu-btn");
    const closeBtn = document.querySelector("#close-btn");

    menuBtn?.addEventListener('click', () => sideMenu?.classList.add('show-menu'));
    closeBtn?.addEventListener('click', () => sideMenu?.classList.remove('show-menu'));

    aplicarNombreEnPerfil();
    refrescarSelectoresBarberias();
    actualizarPanelCliente();
});