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

  if (telefonoInput) {
    telefonoInput.addEventListener("input", () => {
      telefonoInput.value = telefonoInput.value.replace(/\D/g, "");
    });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    if (typeof supabaseClient === "undefined") {
      alert("No se cargó el cliente de Supabase.");
      return;
    }

    const usuarioRaw = (usuarioInput?.value || "").trim().toLowerCase();
    const usuarioLimpio = usuarioRaw.replace(/[^a-z0-9._-]/g, "");
    const telefono = telefonoInput?.value.replace(/\D/g, "") || "";
    const password = passwordInputs[0]?.value || "";
    const confirmPassword = passwordInputs[1]?.value;

    if (!usuarioLimpio || !telefono || !password) {
      alert("Completá usuario, número y contraseña.");
      return;
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      alert("Las contraseñas no coinciden.");
      return;
    }

    if (password.length < 6) {
      alert("La contraseña debe tener al menos 6 caracteres.");
      return;
    }

    const emailTecnico = `u_${usuarioLimpio}@koin.local`;

    const { data: signUpData, error: signUpError } =
      await supabaseClient.auth.signUp({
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
      alert("No se pudo registrar: " + signUpError.message);
      return;
    }

    const userId = signUpData.user?.id;
    if (!userId) {
      alert("Revisá que 'Confirm email' esté desactivado en Supabase Auth.");
      return;
    }

    const { error: perfilError } = await supabaseClient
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
      alert("Cuenta creada, pero falló al guardar el perfil: " + perfilError.message);
      return;
    }

    window.location.href = "./cliente-panel.html";
  });
});