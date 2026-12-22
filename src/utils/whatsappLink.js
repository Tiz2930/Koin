export function normalizarTelefonoAr(numeroRaw) {
    let digitos = String(numeroRaw || "").replace(/\D/g, "");
    if (!digitos) return "";

    if (digitos.startsWith("00")) {
        digitos = digitos.slice(2);
    }

    if (digitos.startsWith("0")) {
        digitos = digitos.slice(1);
    }

    if (digitos.startsWith("549")) {
        return digitos;
    }

    if (digitos.startsWith("54")) {
        const resto = digitos.slice(2);
        return resto.startsWith("9") ? digitos : `549${resto}`;
    }

    // Quita "15" intermedio si viene en formato local (ej. 228415551234 -> 2284551234)
    digitos = digitos.replace(/^(\d{2,4})15(\d{6,8})$/, "$1$2");

    return `549${digitos}`;
}

export function armarMensajeRecordatorio({
    nombreBarberia = "tu barbería",
    nombreCliente = "",
    diasSinTurno = 21,
    tono = "cercano",
}) {
    const saludo = nombreCliente ? `Hola ${nombreCliente}` : "Hola";

    if (tono === "profesional") {
        return `${saludo}, le escribimos desde ${nombreBarberia}. Han pasado ${diasSinTurno} días desde su última visita; si desea coordinar su próximo turno, estamos a disposición.`;
    }

    if (tono === "promo") {
        return `${saludo}! En ${nombreBarberia} ya pasaron ${diasSinTurno} días desde tu último corte. ¿Reservamos lugar esta semana?`;
    }

    return `${saludo}! ¿Cómo andás? Ya pasaron ${diasSinTurno} días desde tu último corte en ${nombreBarberia}. Si querés, avisame y te guardamos un turno.`;
}

export function construirUrlWhatsApp(numeroRaw, texto) {
    const telefono = normalizarTelefonoAr(numeroRaw);
    if (!telefono) return "";
    return `https://wa.me/${telefono}?text=${encodeURIComponent(texto)}`;
}