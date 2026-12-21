const QR_STORAGE_KEY = "koin_qr_barberia";

export function capturarBarberiaQrDesdeUrl() {
    const params = new URLSearchParams(window.location.search);
    const desdeUrl = params.get("barberia")?.trim();
    if (desdeUrl) {
        try {
            sessionStorage.setItem(QR_STORAGE_KEY, desdeUrl);
        } catch {
            // ignorar
        }
        return desdeUrl;
    }
    return null;
}

export function obtenerBarberiaQrPendiente() {
    const desdeUrl = capturarBarberiaQrDesdeUrl();
    if (desdeUrl) return desdeUrl;

    try {
        const desdeSession = sessionStorage.getItem(QR_STORAGE_KEY);
        return desdeSession ? desdeSession.trim() : null;
    } catch {
        return null;
    }
}

export function limpiarBarberiaQrPendiente() {
    try {
        sessionStorage.removeItem(QR_STORAGE_KEY);
    } catch {
        // ignorar
    }

    const url = new URL(window.location.href);
    if (url.searchParams.has("barberia")) {
        url.searchParams.delete("barberia");
        window.history.replaceState({}, "", url.toString());
    }
}