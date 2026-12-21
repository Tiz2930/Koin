import Swal from "sweetalert2";
import { supabase } from "./supabase";

const SWAL_BASE = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24",
};

export async function confirmarYEliminarCuenta(navigate) {
    const confirmacion = await Swal.fire({
        ...SWAL_BASE,
        title: "¿Eliminar tu cuenta?",
        text: "Esta acción borra tu perfil, barberías asociadas y datos de fidelidad de forma permanente.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Sí, eliminar cuenta",
        cancelButtonText: "Cancelar",
        input: "text",
        inputPlaceholder: "Escribí ELIMINAR para confirmar",
        inputValidator: (valor) => {
            if (valor !== "ELIMINAR") return "Escribí ELIMINAR en mayúsculas.";
        },
    });

    if (!confirmacion.isConfirmed) return false;

    const { data, error } = await supabase.rpc("eliminar_mi_cuenta");
    if (error || !data?.ok) {
        await Swal.fire({
            ...SWAL_BASE,
            title: "No se pudo eliminar",
            text: error?.message || data?.error || "Error al eliminar la cuenta.",
            icon: "error",
        });
        return false;
    }

    localStorage.removeItem("koin_recordar_usuario");
    await supabase.auth.signOut();

    await Swal.fire({
        ...SWAL_BASE,
        title: "Cuenta eliminada",
        text: "Tu cuenta y tus datos fueron eliminados.",
        icon: "success",
    });

    navigate("/", { replace: true });
    return true;
}

export async function confirmarYEliminarBarberia(barberiaId, nombreBarberia) {
    if (!barberiaId) return false;

    const confirmacion = await Swal.fire({
        ...SWAL_BASE,
        title: `¿Eliminar ${nombreBarberia || "esta barbería"}?`,
        text: "Se borrarán sus clientes vinculados, historial de cortes y canjes pendientes.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Sí, eliminar barbería",
        cancelButtonText: "Cancelar",
    });

    if (!confirmacion.isConfirmed) return false;

    const { data, error } = await supabase.rpc("eliminar_mi_barberia", {
        p_barberia_id: barberiaId,
    });

    if (error || !data?.ok) {
        await Swal.fire({
            ...SWAL_BASE,
            title: "No se pudo eliminar",
            text: error?.message || data?.error || "Error al eliminar la barbería.",
            icon: "error",
        });
        return false;
    }

    await Swal.fire({
        ...SWAL_BASE,
        title: "Barbería eliminada",
        text: "La barbería fue eliminada de la base de datos.",
        icon: "success",
    });
    return true;
}

export async function confirmarYEliminarCliente(barberiaId, clienteId, nombreCliente) {
    if (!barberiaId || !clienteId) return false;

    const confirmacion = await Swal.fire({
        ...SWAL_BASE,
        title: `¿Eliminar a ${nombreCliente || "este cliente"}?`,
        text: "Se quitará de tu barbería junto con sus cortes y canjes pendientes en ella.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Eliminar cliente",
        cancelButtonText: "Cancelar",
    });

    if (!confirmacion.isConfirmed) return false;

    const { data, error } = await supabase.rpc("eliminar_cliente_barberia", {
        p_barberia_id: barberiaId,
        p_cliente_id: clienteId,
    });

    if (error || !data?.ok) {
        await Swal.fire({
            ...SWAL_BASE,
            title: "No se pudo eliminar",
            text: error?.message || data?.error || "Error al eliminar el cliente.",
            icon: "error",
        });
        return false;
    }

    await Swal.fire({
        ...SWAL_BASE,
        title: "Cliente eliminado",
        text: `${nombreCliente || "El cliente"} fue quitado de la barbería.`,
        icon: "success",
    });
    return true;
}