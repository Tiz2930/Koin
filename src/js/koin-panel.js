async function requerirSesionKoin(rolEsperado = null) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session?.user) {
    window.location.href = "./index.html";
    return null;
  }

  const { data: perfil, error } = await supabaseClient
    .from("perfiles")
    .select("id, usuario, numero, rol")
    .eq("id", session.user.id)
    .single();

  if (error || !perfil) {
    window.location.href = "./index.html";
    return null;
  }

  if (rolEsperado && perfil.rol !== rolEsperado) {
    window.location.href = perfil.rol === "barbero"
      ? "./panel-control.html"
      : "./cliente-panel.html";
    return null;
  }

  return { user: session.user, perfil };
}

function pintarNombreEnPantalla(texto) {
  document.querySelectorAll("[data-koin-nombre], .koin-nombre-usuario, #nombre-usuario").forEach((el) => {
    el.textContent = texto;
  });
}

function renderizarQrKoin(contenedorSelector, valorQr) {
  const cont = document.querySelector(contenedorSelector);
  if (!cont || !valorQr) return;

  // Si usás la librería qrcode.js en el HTML, la aprovecha; si no, genera imagen QR limpia
  if (typeof QRCode === "function") {
    cont.innerHTML = "";
    new QRCode(cont, {
      text: valorQr,
      width: 180,
      height: 180
    });
    return;
  }

  const urlImg = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(valorQr)}`;
  cont.innerHTML = `<img src="${urlImg}" alt="Código QR de Koin" width="180" height="180">`;
}

function vincularCerrarSesionKoin() {
  document.querySelectorAll("#sesion-cerrar, [data-logout]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      await supabaseClient.auth.signOut();
      window.location.href = "./index.html";
    });
  });
}