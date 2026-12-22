import Swal from "sweetalert2";
import { supabase } from "./supabase";

const SWAL_BASE = {
    background: "#121214",
    color: "#F8F6EF",
    confirmButtonColor: "#E5B84B",
    cancelButtonColor: "#2C2A24",
};

export async function confirmarYEliminarCliente(barberiaId, clienteId, nombreCliente) {
    const res = await Swal.fire({
        ...SWAL_BASE,
        title: "¿Eliminar cliente?",
        text: `Se quitará a "${nombreCliente || "Cliente"}" de tu barbería y se borrará su fidelidad en ella.`,
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Sí, eliminar",
        cancelButtonText: "Cancelar",
    });

    if (!res.isConfirmed) return false;

    try {
        const { error: errFid } = await supabase
            .from("fidelidad_clientes")
            .delete()
            .eq("barberia_id", barberiaId)
            .eq("cliente_id", clienteId);

        if (errFid) throw new Error(errFid.message);

        const { error: errVin } = await supabase
            .from("cliente_barberias")
            .delete()
            .eq("barberia_id", barberiaId)
            .eq("cliente_id", clienteId);

        if (errVin) throw new Error(errVin.message);

        await Swal.fire({
            ...SWAL_BASE,
            title: "Cliente eliminado",
            text: "Se quitó el cliente de la barbería.",
            icon: "success",
        });
        return true;
    } catch (err) {
        await Swal.fire({
            ...SWAL_BASE,
            title: "No se pudo eliminar",
            text: err.message || "Revisá las políticas RLS en Supabase.",
            icon: "error",
        });
        return false;
    }
}

export async function confirmarYEliminarBarberia(barberiaId, nombreBarberia) {
    const res = await Swal.fire({
        ...SWAL_BASE,
        title: "¿Eliminar barbería?",
        html: `Esta acción borrará <b>${nombreBarberia || "tu barbería"}</b>, sus vínculos y fidelidades asociadas.<br/>Escribí <b>ELIMINAR</b> para confirmar.`,
        input: "text",
        inputPlaceholder: "ELIMINAR",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Eliminar barbería",
        cancelButtonText: "Cancelar",
        preConfirm: (val) => {
            if ((val || "").trim().toUpperCase() !== "ELIMINAR") {
                Swal.showValidationMessage("Tenés que escribir ELIMINAR.");
                return false;
            }
            return true;
        },
    });

    if (!res.isConfirmed) return false;

    try {
        await supabase.from("fidelidad_clientes").delete().eq("barberia_id", barberiaId);
        await supabase.from("cliente_barberias").delete().eq("barberia_id", barberiaId);

        const { error } = await supabase
            .from("barberias")
            .delete()
            .eq("id", barberiaId);

        if (error) throw new Error(error.message);

        await Swal.fire({
            ...SWAL_BASE,
            title: "Barbería eliminada",
            text: "Se eliminó la barbería de forma permanente.",
            icon: "success",
        });
        return true;
    } catch (err) {
        await Swal.fire({
            ...SWAL_BASE,
            title: "No se pudo eliminar",
            text: err.message || "Revisá las políticas RLS o claves foráneas en Supabase.",
            icon: "error",
        });
        return false;
    }
}

export async function confirmarYEliminarCuenta(navigate) {
    const res = await Swal.fire({
        ...SWAL_BASE,
        title: "¿Eliminar tu cuenta?",
        html: "Se eliminará tu cuenta y tus datos de forma permanente.<br/>Escribí <b>ELIMINAR</b> para confirmar.",
        input: "text",
        inputPlaceholder: "ELIMINAR",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Eliminar cuenta",
        cancelButtonText: "Cancelar",
        preConfirm: (val) => {
            if ((val || "").trim().toUpperCase() !== "ELIMINAR") {
                Swal.showValidationMessage("Tenés que escribir ELIMINAR.");
                return false;
            }
            return true;
        },
    });

    if (!res.isConfirmed) return false;

    try {
        const { error } = await supabase.rpc("eliminar_mi_cuenta");
        if (error) throw new Error(error.message);

        await supabase.auth.signOut();
        await Swal.fire({
            ...SWAL_BASE,
            title: "Cuenta eliminada",
            text: "Tu cuenta fue eliminada correctamente.",
            icon: "success",
        });
        if (navigate) navigate("/", { replace: true });
        return true;
    } catch (err) {
        await Swal.fire({
            ...SWAL_BASE,
            title: "No se pudo eliminar la cuenta",
            text:
                err.message ||
                "Verificá que exista la función RPC eliminar_mi_cuenta en Supabase.",
            icon: "error",
        });
        return false;
    }
}