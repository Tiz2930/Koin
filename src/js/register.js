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
    const form = document.querySelector("form");
    if (!form) return;

    const inputs = Array.from(form.querySelectorAll("input"));
    const passwordInputs = form.querySelectorAll('input[type="password"]');
    const telefonoInput =
      form.querySelector('#telefono, input[type="tel"], input[name="telefono"], input[inputmode="numeric"]') ||
      inputs[1];
    const usuarioInput =
      form.querySelector('#usuario, input[name="usuario"], input[name="username"]') ||
      inputs[0];
    const submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');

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

      const usuarioRaw = (usuarioInput?.value || "").trim().toLowerCase();
      const usuarioLimpio = usuarioRaw.replace(/[^a-z0-9._-]/g, "");
      const telefono = telefonoInput?.value.replace(/\D/g, "") || "";
      const password = passwordInputs[0]?.value || "";
      const confirmPassword = passwordInputs[1]?.value;

      if (!usuarioLimpio || !telefono || !password) {
        await mostrarAlerta("Campos incompletos", "Completá usuario, número y contraseña.", "warning");
        return;
      }

      if (confirmPassword !== undefined && password !== confirmPassword) {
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
        const { data: signUpData, error: signUpError } = await sb.auth.signUp({
          email: emailTecnico,
          password,
          options: {
            data: {
              usuario: usuarioLimpio,
              numero: telefono,
              rol: "cliente"
            }
          }
        });

        if (signUpError) {
          await mostrarAlerta("No se pudo registrar", signUpError.message, "error");
          return;
        }

        const userId = signUpData.user?.id;
        if (!userId) {
          await mostrarAlerta(
            "Confirmación pendiente",
            "Revisá que 'Confirm email' esté desactivado en Supabase Auth.",
            "info"
          );
          return;
        }

        const { error: perfilError } = await sb
          .from("perfiles")
          .upsert(
            {
              id: userId,
              usuario: usuarioLimpio,
              numero: telefono,
              rol: "cliente"
            },
            { onConflict: "id" }
          );

        if (perfilError) {
          await mostrarAlerta(
            "Perfil incompleto",
            "Cuenta creada, pero falló al guardar el perfil: " + perfilError.message,
            "error"
          );
          return;
        }

        window.location.href = "./cliente-panel.html";
      } catch (err) {
        console.error("Error en registro de cliente:", err);
        await mostrarAlerta("Error inesperado", err?.message || "No se pudo completar el registro.", "error");
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  });
})();