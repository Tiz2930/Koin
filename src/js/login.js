document.addEventListener("DOMContentLoaded", () => {
  const form = document.querySelector("form");
  if (!form) return;

  const usuarioInput = form.querySelector('#usuario, input[name="usuario"], input[type="text"]');
  const passwordInput = form.querySelector('#password, input[name="password"], input[type="password"]');

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const usuarioLimpio = (usuarioInput?.value || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "");
    const password = passwordInput?.value || "";

    if (!usuarioLimpio || !password) {
      alert("Completá tu usuario y contraseña.");
      return;
    }

    const emailTecnico = `u_${usuarioLimpio}@koin.local`;

    const { data: authData, error: authError } =
      await supabaseClient.auth.signInWithPassword({
        email: emailTecnico,
        password
      });

    if (authError || !authData?.user) {
      alert("Usuario o contraseña incorrectos.");
      return;
    }

    const userId = authData.user.id;

    let { data: perfil, error: perfilError } = await supabaseClient
      .from("perfiles")
      .select("id, usuario, rol")
      .eq("id", userId)
      .maybeSingle();

    if (perfilError) {
      console.error("Error leyendo perfiles:", perfilError);
      alert("Error al consultar el perfil: " + perfilError.message);
      return;
    }

    if (!perfil) {
      const { data: barberiaPropia } = await supabaseClient
        .from("barberias")
        .select("id")
        .eq("dueno_id", userId)
        .maybeSingle();

      const rolInferido = barberiaPropia
        ? "barbero"
        : (authData.user.user_metadata?.rol === "barbero" ? "barbero" : "cliente");

      const { data: insertado, error: insertErr } = await supabaseClient
        .from("perfiles")
        .upsert({
          id: userId,
          usuario: usuarioLimpio,
          numero: authData.user.user_metadata?.numero || "",
          rol: rolInferido
        }, { onConflict: "id" })
        .select("id, usuario, rol")
        .single();

      if (insertErr || !insertado) {
        console.error("Error creando perfil en login:", insertErr);
        alert("No se encontró ni pudo crearse tu perfil: " + (insertErr?.message || "sin detalle"));
        return;
      }

      perfil = insertado;
    }

    if (perfil.rol === "barbero") {
      window.location.href = "./panel-control.html";
    } else {
      window.location.href = "./cliente-panel.html";
    }
  });
});