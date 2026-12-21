const QR_KEY = "koin_qr_barberia";

export function capturarBarberiaQrDesdeUrl() {
    const params = new URLSearchParams(window.location.search);
    const desdeUrl = params.get("barberia")?.trim();
    if (!desdeUrl) return null;
    try {
        sessionStorage.setItem(QR_KEY, desdeUrl);
        localStorage.setItem(QR_KEY, desdeUrl);
    } catch {
        // ignorar
    }
    return desdeUrl;
}

export function obtenerBarberiaQrPendiente() {
    const desdeUrl = capturarBarberiaQrDesdeUrl();
    if (desdeUrl) return desdeUrl;
    try {
        return (
            sessionStorage.getItem(QR_KEY)?.trim() ||
            localStorage.getItem(QR_KEY)?.trim() ||
            null
        );
    } catch {
        return null;
    }
}

export function limpiarBarberiaQrPendiente() {
    try {
        sessionStorage.removeItem(QR_KEY);
        localStorage.removeItem(QR_KEY);
    } catch {
        // ignorar
    }
    const url = new URL(window.location.href);
    if (url.searchParams.has("barberia")) {
        url.searchParams.delete("barberia");
        window.history.replaceState({}, "", url.toString());
    }
}