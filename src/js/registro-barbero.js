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