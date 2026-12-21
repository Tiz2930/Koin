(() => {
  const swalBase = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24"
  };

  function mostrarAlerta(titulo, texto, icon = "error") {
    if (typeof Swal !== "undefined") {
      return Swal.fire({
        ...swalBase,
        title: titulo,
        text: texto,
        icon: icon,
        confirmButtonText: "Aceptar"
      });
    }
    console.warn(`[${icon}] ${titulo}: ${texto}`);
    return Promise.resolve();
  }

  function obtenerSupabase() {
    if (typeof supabaseClient !== "undefined" && supabaseClient) {
      return supabaseClient;
    }
    if (typeof window.supabaseClient !== "undefined" && window.supabaseClient) {
      return window.supabaseClient;
    }
    return null;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const form = document.querySelector('form[data-role="barbero"]') || document.querySelector("form");
    if (!form) return;

    const textInputs = form.querySelectorAll('input[type="text"]');
    const codigoInput = form.querySelector("#codigo-activacion") || textInputs[0];
    const usuarioInput =
      form.querySelector('#usuario, input[name="usuario"], input[name="username"]') || textInputs[1];
    const barberiaInput = form.querySelector("#barberia-nombre") || textInputs[2];
    const slugTexto = document.getElementById("slug-texto");
    const telefonoInput = form.querySelector('input[type="tel"]');
    const passwordInputs = form.querySelectorAll('input[type="password"]');
    const submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');

    if (barberiaInput && slugTexto) {
      barberiaInput.addEventListener("input", (e) => {
        const slug = e.target.value
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-z0-9\s-]/g, "")
          .trim()
          .replace(/\s+/g, "-");

        slugTexto.textContent = slug || "tu-barberia";
      });
    }

    if (telefonoInput) {
      telefonoInput.addEventListener("input", () => {
        telefonoInput.value = telefonoInput.value.replace(/\D/g, "");
      });
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const sb = obtenerSupabase();
      if (!sb) {
        await mostrarAlerta("Error de conexión", "No se cargó el cliente de Supabase.", "error");
        return;
      }

      const codigo = (codigoInput?.value || "").trim().toUpperCase();
      const usuarioRaw = (usuarioInput?.value || "").trim().toLowerCase();
      const usuarioLimpio = usuarioRaw.replace(/[^a-z0-9._-]/g, "");
      const nombreBarberia = (barberiaInput?.value || "").trim();
      const telefono = telefonoInput?.value.replace(/\D/g, "") || "";
      const password = passwordInputs[0]?.value || "";
      const confirmPassword = passwordInputs[1]?.value || "";

      if (!codigo || !usuarioLimpio || !nombreBarberia || !telefono || !password) {
        await mostrarAlerta("Campos incompletos", "Completá todos los campos.", "warning");
        return;
      }

      if (password !== confirmPassword) {
        await mostrarAlerta("Contraseñas distintas", "Las contraseñas no coinciden.", "warning");
        return;
      }

      if (password.length < 6) {
        await mostrarAlerta("Contraseña corta", "La contraseña debe tener al menos 6 caracteres.", "warning");
        return;
      }

      const emailTecnico = `u_${usuarioLimpio}@koin.local`;
      if (submitBtn) submitBtn.disabled = true;

      try {
        // 1. Crea la cuenta en Supabase Auth
        const { data: signUpData, error: signUpError } = await sb.auth.signUp({
          email: emailTecnico,
          password,
          options: {
            data: {
              usuario: usuarioLimpio,
              numero: telefono,
              rol: "barbero"
            }
          }
        });

        if (signUpError) {
          await mostrarAlerta("No se pudo crear la cuenta", signUpError.message, "error");
          return;
        }

        if (!signUpData.user?.id) {
          await mostrarAlerta(
            "Confirmación pendiente",
            "Revisá que 'Confirm email' esté desactivado en Supabase Auth.",
            "info"
          );
          return;
        }

        // 2. Valida el código de activación, asigna rol 'barbero' y crea la barbería
        const { data: rpcData, error: rpcError } = await sb.rpc("activar_barberia", {
          p_codigo: codigo,
          p_usuario: usuarioLimpio,
          p_numero: telefono,
          p_nombre_barberia: nombreBarberia
        });

        if (rpcError) {
          await mostrarAlerta("Error al activar barbería", rpcError.message, "error");
          return;
        }

        if (rpcData && typeof rpcData === "object" && rpcData.ok === false) {
          await mostrarAlerta(
            "Código no válido",
            rpcData.error || "No se pudo activar la barbería con ese código.",
            "error"
          );
          return;
        }

        window.location.href = "./panel-control.html";
      } catch (err) {
        console.error("Error en registro de barbero:", err);
        await mostrarAlerta("Error inesperado", err?.message || "No se pudo activar la barbería.", "error");
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  });
})();