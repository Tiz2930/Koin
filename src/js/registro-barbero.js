const barberiaInput = document.getElementById('barberia-nombre');
const slugTexto = document.getElementById('slug-texto');

barberiaInput.addEventListener('input', (e) => {
    const slug = e.target.value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-');

    slugTexto.textContent = slug || 'tu-barberia';
});

document.addEventListener("DOMContentLoaded", () => {
    const form = document.querySelector('form[data-role="barbero"]') || document.querySelector("form");
    if (!form) return;

    const textInputs = form.querySelectorAll('input[type="text"]');
    const codigoInput = form.querySelector("#codigo-activacion") || textInputs[0];
    const usuarioInput = textInputs[1];
    const barberiaInput = form.querySelector("#barberia-nombre") || textInputs[2];
    const telefonoInput = form.querySelector('input[type="tel"]');
    const passwordInputs = form.querySelectorAll('input[type="password"]');

    if (telefonoInput) {
        telefonoInput.addEventListener("input", () => {
            telefonoInput.value = telefonoInput.value.replace(/\D/g, "");
        });
    }

    form.addEventListener("submit", async (e) => {
        e.preventDefault();

        const codigo = (codigoInput?.value || "").trim().toUpperCase();
        const usuarioRaw = (usuarioInput?.value || "").trim().toLowerCase();
        const usuarioLimpio = usuarioRaw.replace(/[^a-z0-9._-]/g, "");
        const nombreBarberia = (barberiaInput?.value || "").trim();
        const telefono = telefonoInput?.value.replace(/\D/g, "") || "";
        const password = passwordInputs[0]?.value || "";
        const confirmPassword = passwordInputs[1]?.value || "";

        if (!codigo || !usuarioLimpio || !nombreBarberia || !telefono || !password) {
            alert("Completá todos los campos.");
            return;
        }

        if (password !== confirmPassword) {
            alert("Las contraseñas no coinciden.");
            return;
        }

        if (password.length < 6) {
            alert("La contraseña debe tener al menos 6 caracteres.");
            return;
        }

        const emailTecnico = `u_${usuarioLimpio}@koin.local`;

        // 1. Crea la cuenta en Supabase Auth
        const { data: signUpData, error: signUpError } =
            await supabaseClient.auth.signUp({
                email: emailTecnico,
                password
            });

        if (signUpError) {
            alert("No se pudo crear la cuenta: " + signUpError.message);
            return;
        }

        if (!signUpData.user?.id) {
            alert("Revisá que 'Confirm email' esté desactivado en Supabase Auth.");
            return;
        }

        // 2. Valida el código de activación, asigna rol 'barbero' y crea la barbería
        const { error: rpcError } = await supabaseClient.rpc("activar_barberia", {
            p_codigo: codigo,
            p_usuario: usuarioLimpio,
            p_numero: telefono,
            p_nombre_barberia: nombreBarberia
        });

        if (rpcError) {
            alert("Error al activar barbería: " + rpcError.message);
            return;
        }

        window.location.href = "./panel-control.html";
    });
});