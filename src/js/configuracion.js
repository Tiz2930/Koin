// --- CONFIGURACIÓN DE BARBERÍA, BARBERO Y LOGO (configuracion.html) ---
        const formConfigBarberia = document.getElementById("form-config-barberia");
        const inputLogoBarberia = document.getElementById("config-logo-input");
        const previewLogoBarberia = document.getElementById("config-logo-preview");
        const inputNombreBarberia = document.getElementById("config-nombre-barberia");
        const inputNombreBarbero = document.getElementById("config-barbero");
        const inputMetaCortes = document.getElementById("config-meta-cortes");

        let archivoLogoSeleccionado = null;
        let urlPreviewTemporal = null;

        if (previewLogoBarberia) {
            if (barberia?.logo_url) {
                previewLogoBarberia.src = barberia.logo_url;
            }
            quitarSkeleton(previewLogoBarberia);
        }

        if (inputNombreBarberia) {
            inputNombreBarberia.value = barberia?.nombre || "";
            quitarSkeleton(inputNombreBarberia);
        }

        if (inputNombreBarbero) {
            inputNombreBarbero.value = nombreBarbero || "";
            quitarSkeleton(inputNombreBarbero);
        }

        if (inputMetaCortes) {
            const metaInicial = Number(barberia?.meta_cortes);
            inputMetaCortes.value = String(Number.isInteger(metaInicial) && metaInicial >= 1 && metaInicial <= 50 ? metaInicial : 10);
            quitarSkeleton(inputMetaCortes);
        }

        inputLogoBarberia?.addEventListener("change", (e) => {
            const file = e.target.files?.[0];
            if (!file) return;

            if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
                Swal.fire({
                    ...swalBase,
                    title: "Formato no válido",
                    text: "Subí una imagen en formato PNG, JPG o WEBP.",
                    icon: "warning"
                });
                inputLogoBarberia.value = "";
                return;
            }

            if (file.size > 2 * 1024 * 1024) {
                Swal.fire({
                    ...swalBase,
                    title: "Imagen muy pesada",
                    text: "El logo no puede superar los 2 MB.",
                    icon: "warning"
                });
                inputLogoBarberia.value = "";
                return;
            }

            if (urlPreviewTemporal) {
                URL.revokeObjectURL(urlPreviewTemporal);
            }

            archivoLogoSeleccionado = file;
            urlPreviewTemporal = URL.createObjectURL(file);
            if (previewLogoBarberia) {
                previewLogoBarberia.src = urlPreviewTemporal;
            }
        });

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
                    let logoUrlFinal = barberia?.logo_url || null;

                    if (archivoLogoSeleccionado) {
                        const ext = (archivoLogoSeleccionado.name.split(".").pop() || "png").toLowerCase();
                        const rutaArchivo = `${userId}/logo-${Date.now()}.${ext}`;

                        const { error: uploadError } = await supabaseClient.storage
                            .from("logos-barberias")
                            .upload(rutaArchivo, archivoLogoSeleccionado, {
                                cacheControl: "3600",
                                upsert: true
                            });

                        if (uploadError) {
                            throw new Error("No se pudo subir el logo: " + uploadError.message);
                        }

                        const { data: publicUrlData } = supabaseClient.storage
                            .from("logos-barberias")
                            .getPublicUrl(rutaArchivo);

                        logoUrlFinal = publicUrlData?.publicUrl || logoUrlFinal;
                    }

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

                        const { error: errBarFull } = await supabaseClient
                            .from("barberias")
                            .update({
                                nombre: nombreBar,
                                meta_cortes: metaCortesNum,
                                logo_url: logoUrlFinal
                            })
                            .eq("dueno_id", userId);

                        if (errBarFull) {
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
                    } else if (logoUrlFinal && logoUrlFinal !== barberia?.logo_url) {
                        const { error: errLogoOnly } = await supabaseClient
                            .from("barberias")
                            .update({ logo_url: logoUrlFinal })
                            .eq("dueno_id", userId);

                        if (errLogoOnly) {
                            throw new Error(errLogoOnly.message);
                        }
                    }

                    barberia.nombre = nombreBar;
                    barberia.meta_cortes = metaCortesNum;
                    barberia.logo_url = logoUrlFinal;
                    archivoLogoSeleccionado = null;

                    if (urlPreviewTemporal) {
                        URL.revokeObjectURL(urlPreviewTemporal);
                        urlPreviewTemporal = null;
                    }

                    if (previewLogoBarberia && logoUrlFinal) {
                        previewLogoBarberia.src = logoUrlFinal;
                    }

                    if (headerNombreEl) {
                        headerNombreEl.textContent = nombreBarb;
                        quitarSkeleton(headerNombreEl);
                    }

                    await Swal.fire({
                        ...swalBase,
                        title: "Configuración guardada",
                        text: "Se actualizaron los datos de la barbería, el logo y del barbero.",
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