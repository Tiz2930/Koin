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

    const usuarioInput = form.querySelector('#usuario, input[name="usuario"], input[type="text"]');
    const passwordInput = form.querySelector('#password, input[name="password"], input[type="password"]');
    const submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');

    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const usuarioLimpio = (usuarioInput?.value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, "");
      const password = passwordInput?.value || "";

      if (!usuarioLimpio || !password) {
        await mostrarAlerta("Campos incompletos", "Completá tu usuario y contraseña.", "warning");
        return;
      }

      const sb = obtenerSupabase();
      if (!sb) {
        await mostrarAlerta("Error de conexión", "No se pudo inicializar el servicio de autenticación.", "error");
        return;
      }

      const emailTecnico = `u_${usuarioLimpio}@koin.local`;
      if (submitBtn) submitBtn.disabled = true;

      try {
        const { data: authData, error: authError } = await sb.auth.signInWithPassword({
          email: emailTecnico,
          password
        });

        if (authError || !authData?.user) {
          await mostrarAlerta("Acceso denegado", "Usuario o contraseña incorrectos.", "error");
          return;
        }

        const userId = authData.user.id;

        let { data: perfil, error: perfilError } = await sb
          .from("perfiles")
          .select("id, usuario, rol")
          .eq("id", userId)
          .maybeSingle();

        if (perfilError) {
          console.error("Error leyendo perfiles:", perfilError);
          await mostrarAlerta("Error de perfil", "Error al consultar el perfil: " + perfilError.message, "error");
          return;
        }

        if (!perfil) {
          const { data: barberiaPropia } = await sb
            .from("barberias")
            .select("id")
            .eq("dueno_id", userId)
            .maybeSingle();

          const rolInferido = barberiaPropia
            ? "barbero"
            : (authData.user.user_metadata?.rol === "barbero" ? "barbero" : "cliente");

          const { data: insertado, error: insertErr } = await sb
            .from("perfiles")
            .upsert(
              {
                id: userId,
                usuario: usuarioLimpio,
                numero: authData.user.user_metadata?.numero || "",
                rol: rolInferido
              },
              { onConflict: "id" }
            )
            .select("id, usuario, rol")
            .single();

          if (insertErr || !insertado) {
            console.error("Error creando perfil en login:", insertErr);
            await mostrarAlerta(
              "Perfil no disponible",
              "No se encontró ni pudo crearse tu perfil: " + (insertErr?.message || "sin detalle"),
              "error"
            );
            return;
          }

          perfil = insertado;
        }

        if (perfil.rol === "barbero") {
          window.location.href = "./panel-control.html";
        } else {
          window.location.href = "./cliente-panel.html";
        }
      } catch (err) {
        console.error("Error inesperado en login:", err);
        await mostrarAlerta("Error inesperado", err?.message || "Ocurrió un problema al iniciar sesión.", "error");
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  });
})();