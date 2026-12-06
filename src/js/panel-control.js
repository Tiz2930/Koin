document.getElementById('sesion-cerrar').addEventListener('click', function (e) {
    e.preventDefault(); // Evita que el enlace recargue o mueva la página por el href="#"

    Swal.fire({
        title: "¿Estás seguro?",
        text: "Se cerrará tu sesión actual.",
        icon: "warning",
        background: "#111315", // Color de fondo del modal (puedes usar hex, rgb, rgba o nombre de color)
        color: "#f8fafc",      // Color del texto para que se lea bien sobre el fondo oscuro
        showCancelButton: true,
        confirmButtonColor: "#3085d6",
        cancelButtonColor: "#d33",
        confirmButtonText: "Sí, cerrar sesión",
        cancelButtonText: "Cancelar"
    }).then((result) => {
        if (result.isConfirmed) {
            // Aquí pones la lógica para cerrar sesión, por ejemplo redirigir al logout:
            window.location.href = "index.html";
        }
    });
});

const sidebarLinks = document.querySelectorAll('.sidebar a');

sidebarLinks.forEach(link => {
    link.addEventListener('click', () => {
        sidebarLinks.forEach(item => item.classList.remove('active'));
        link.classList.add('active');
    });
});