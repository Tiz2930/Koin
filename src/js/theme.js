document.addEventListener('DOMContentLoaded', () => {
    const themeToggler = document.querySelector('.theme-toggler');
    const logoImg = document.querySelector('aside .logo img');

    const LOGO_OSCURO = '/img/dashboard/logo.png';
    const LOGO_CLARO = '/img/dashboard/logoNegro.png'; // Cambia esto por la ruta de tu logo en blanco/claro

    if (!themeToggler) return;

    const sunIcon = themeToggler.querySelector('img[src*="sun.svg"]');
    const moonIcon = themeToggler.querySelector('img[src*="moon.svg"]');

    function aplicarTema(esClaro) {
        document.body.classList.toggle('light-theme', esClaro);
        sunIcon?.classList.toggle('active', esClaro);
        moonIcon?.classList.toggle('active', !esClaro);

        if (logoImg) {
            logoImg.src = esClaro ? LOGO_CLARO : LOGO_OSCURO;
        }

        localStorage.setItem('koin-theme', esClaro ? 'light' : 'dark');
    }

    // Cargar preferencia guardada (por defecto oscuro)
    const temaGuardado = localStorage.getItem('koin-theme');
    aplicarTema(temaGuardado === 'light');

    themeToggler.addEventListener('click', () => {
        const esClaroActual = document.body.classList.contains('light-theme');
        aplicarTema(!esClaroActual);
    });
});