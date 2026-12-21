// --- GESTIÓN DE PIN (pin.html) ---
const pinActualEl = document.getElementById("pin-actual");
const btnGenerarPin = document.getElementById("btn-generar-pin");
const btnCopiarPin = document.getElementById("btn-copiar-pin");

function pintarPinBarberia(pin) {
    const valorPin = pin || "----";
    if (pinActualEl) pinActualEl.textContent = valorPin;
    if (pinEl) pinEl.textContent = valorPin;
}

pintarPinBarberia(barberia.pin_actual);

if (btnGenerarPin) {
    btnGenerarPin.addEventListener("click", async () => {
        const nuevoPin = String(Math.floor(1000 + Math.random() * 9000));
        const hoyIso = new Date().toLocaleDateString("en-CA");

        const { data: actualizada, error: errPin } = await supabaseClient
            .from("barberias")
            .update({
                pin_actual: nuevoPin,
                pin_fecha: hoyIso
            })
            .eq("id", barberia.id)
            .eq("dueno_id", userId)
            .select("pin_actual, pin_fecha")
            .single();

        if (errPin) {
            Swal.fire({
                ...swalBase,
                confirmButtonColor: "#E5B84B",
                cancelButtonColor: "#2C2A24",
                title: "Error al generar PIN",
                text: errPin.message,
                icon: "error"
            });
            return;
        }

        barberia.pin_actual = actualizada?.pin_actual || nuevoPin;
        barberia.pin_fecha = actualizada?.pin_fecha || hoyIso;
        pintarPinBarberia(barberia.pin_actual);

        Swal.fire({
            ...swalBase,
            confirmButtonColor: "#E5B84B",
            cancelButtonColor: "#2C2A24",
            title: "Nuevo PIN generado",
            text: `El PIN activo de ${barberia.nombre} ahora es ${barberia.pin_actual}.`,
            icon: "success"
        });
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
                confirmButtonColor: "#E5B84B",
                cancelButtonColor: "#2C2A24",
                title: "PIN copiado",
                text: `Código ${pinTexto} copiado al portapapeles.`,
                icon: "success",
                timer: 1400,
                showConfirmButton: false
            });
        } catch {
            Swal.fire({
                ...swalBase,
                confirmButtonColor: "#E5B84B",
                cancelButtonColor: "#2C2A24",
                title: "PIN activo",
                text: `Tu PIN actual es ${pinTexto}.`,
                icon: "info"
            });
        }
    });
}