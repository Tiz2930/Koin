// --- CONFIGURACIÓN DE BARBERÍA Y BARBERO (configuracion.html) ---
        const formConfigBarberia = document.getElementById("form-config-barberia");
        const inputNombreBarberia = document.getElementById("config-nombre-barberia");
        const inputNombreBarbero = document.getElementById("config-barbero");
        const inputMetaCortes = document.getElementById("config-meta-cortes");

        if (inputNombreBarberia) {
            inputNombreBarberia.value = barberia.nombre || "";
            quitarSkeleton(inputNombreBarberia);
        }

        if (inputNombreBarbero) {
            inputNombreBarbero.value = nombreBarbero;
            quitarSkeleton(inputNombreBarbero);
        }

        if (inputMetaCortes) {
            inputMetaCortes.value = "10";
            quitarSkeleton(inputMetaCortes);
        }

        if (formConfigBarberia) {
            formConfigBarberia.addEventListener("submit", async (e) => {
                e.preventDefault();

                const nombreBar = (inputNombreBarberia?.value || "").trim();
                const nombreBarb = (inputNombreBarbero?.value || "")
                    .trim()
                    .toLowerCase()
                    .replace(/[^a-z0-9._-]/g, "");
                const metaCortesNum = Number(inputMetaCortes?.value || 10);

                if (nombreBar.length < 2) {
                    await Swal.fire({
                        ...swalBase,
                        title: "Nombre inválido",
                        text: "Ingresá el nombre de tu barbería (mínimo 2 caracteres).",
                        icon: "warning"
                    });
                    return;
                }

                if (nombreBarb.length < 2) {
                    await Swal.fire({
                        ...swalBase,
                        title: "Nombre de barbero inválido",
                        text: "Ingresá un nombre de barbero válido (mínimo 2 caracteres).",
                        icon: "warning"
                    });
                    return;
                }

                if (!Number.isInteger(metaCortesNum) || metaCortesNum < 1 || metaCortesNum > 50) {
                    await Swal.fire({
                        ...swalBase,
                        title: "Meta inválida",
                        text: "Los cortes requeridos deben estar entre 1 y 50.",
                        icon: "warning"
                    });
                    return;
                }

                const btnSubmit = formConfigBarberia.querySelector('button[type="submit"]');
                if (btnSubmit) btnSubmit.disabled = true;

                try {
                    const { error: errRpc } = await supabaseClient.rpc("actualizar_config_barberia", {
                        p_nombre_barberia: nombreBar,
                        p_nombre_barbero: nombreBarb,
                        p_meta_cortes: metaCortesNum
                    });

                    if (errRpc) {
                        const { error: errPerfil } = await supabaseClient
                            .from("perfiles")
                            .update({ usuario: nombreBarb })
                            .eq("id", userId);

                        if (errPerfil) {
                            throw new Error(errPerfil.message);
                        }

                        const { error: errBarMeta } = await supabaseClient
                            .from("barberias")
                            .update({ nombre: nombreBar, meta_cortes: metaCortesNum })
                            .eq("dueno_id", userId);

                        if (errBarMeta) {
                            const { error: errBarNombre } = await supabaseClient
                                .from("barberias")
                                .update({ nombre: nombreBar })
                                .eq("dueno_id", userId);

                            if (errBarNombre) {
                                throw new Error(errBarNombre.message);
                            }
                        }
                    }

                    barberia.nombre = nombreBar;

                    if (headerNombreEl) {
                        headerNombreEl.textContent = nombreBarb;
                        quitarSkeleton(headerNombreEl);
                    }

                    await Swal.fire({
                        ...swalBase,
                        title: "Configuración guardada",
                        text: "Se actualizaron los datos de la barbería y del barbero.",
                        icon: "success"
                    });
                } catch (err) {
                    console.error("Error guardando configuración:", err);
                    await Swal.fire({
                        ...swalBase,
                        title: "No se pudo guardar",
                        text: err.message || "Revisá la consola para más detalles.",
                        icon: "error"
                    });
                } finally {
                    if (btnSubmit) btnSubmit.disabled = false;
                }
            });
        }