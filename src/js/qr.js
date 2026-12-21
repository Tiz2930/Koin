document.addEventListener("DOMContentLoaded", async () => {
    const swalBase = {
        background: "#121214",
        color: "#F8F6EF",
        confirmButtonColor: "#E5B84B",
        cancelButtonColor: "#2C2A24"
    };

    function quitarSkeleton(el) {
        if (!el) return;
        el.classList.remove("skeleton", "skeleton-line");
        el.removeAttribute("aria-busy");
    }

    // Menú móvil y cerrar sesión
    const sideMenu = document.querySelector("aside");
    document.querySelector("#menu-btn")?.addEventListener("click", () => sideMenu?.classList.add("show-menu"));
    document.querySelector("#close-btn")?.addEventListener("click", () => sideMenu?.classList.remove("show-menu"));

    document.getElementById("sesion-cerrar")?.addEventListener("click", (e) => {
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

    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session?.user) {
        window.location.href = "./login.html";
        return;
    }

    const nombreBarberiaEl = document.getElementById("qr-nombre-barberia");
    const qrBoxEl = document.getElementById("qr-canvas-box");
    const qrUrlEl = document.getElementById("qr-url-texto");
    const btnCopiar = document.getElementById("btn-copiar-qr");
    const btnDescargar = document.getElementById("btn-descargar-qr");

    const { data: barberia } = await supabaseClient
        .from("barberias")
        .select("id, nombre")
        .eq("dueno_id", session.user.id)
        .maybeSingle();

    quitarSkeleton(nombreBarberiaEl);
    quitarSkeleton(qrBoxEl);
    quitarSkeleton(qrUrlEl);

    if (!barberia?.id) {
        if (nombreBarberiaEl) nombreBarberiaEl.textContent = "Sin barbería configurada";
        if (qrUrlEl) qrUrlEl.textContent = "Completá el nombre de tu barbería en Configuración.";
        return;
    }

    if (nombreBarberiaEl) nombreBarberiaEl.textContent = `QR — ${barberia.nombre}`;

    const baseUrl = new URL("./cliente-panel.html", window.location.href);
    baseUrl.searchParams.set("barberia", barberia.id);
    const enlaceCliente = baseUrl.toString();

    if (qrUrlEl) qrUrlEl.textContent = enlaceCliente;

    if (qrBoxEl && typeof QRCode !== "undefined") {
        qrBoxEl.innerHTML = "";
        new QRCode(qrBoxEl, {
            text: enlaceCliente,
            width: 176,
            height: 176,
            colorDark: "#000000",
            colorLight: "#F8F6EF",
            correctLevel: QRCode.CorrectLevel.M
        });
    }

    btnCopiar?.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(enlaceCliente);
            Swal.fire({
                ...swalBase,
                title: "Enlace copiado",
                text: "Ya podés compartirlo con tus clientes.",
                icon: "success"
            });
        } catch {
            Swal.fire({
                ...swalBase,
                title: "Enlace de la barbería",
                text: enlaceCliente,
                icon: "info"
            });
        }
    });

    btnDescargar?.addEventListener("click", () => {
        const img = qrBoxEl?.querySelector("img");
        const canvas = qrBoxEl?.querySelector("canvas");
        const dataUrl = img?.src || canvas?.toDataURL("image/png");

        if (!dataUrl) return;
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = `koin-qr-${barberia.id}.png`;
        a.click();
    });
});