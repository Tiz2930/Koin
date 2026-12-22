# Koin

Plataforma multiusuario de fidelización para barberías y clientes (migrada a React + Vite), respaldada por Supabase (Auth, PostgreSQL, RPC, RLS y Storage) y SweetAlert2 para alertas.

## Características principales

* **Panel de barbería (`PanelControl` / Dashboard):**
  * Visualización de PIN diario (`obtener_pin_diario`) y rotación manual (`rotar_pin_diario`).
  * Código QR dinámico vinculado por `slug` (con fallback a `id`) apuntando al panel del cliente.
  * Listado de clientes asociados con sus fotos de perfil (`perfiles.avatar_url`), cortes acumulados, meta configurable (`meta_cortes`) y estado de canjes.
  * Configuración parcial (no obligatoria) de nombre de barbería, nombre del barbero, meta de cortes y logo (`logos-barberias`), con confirmación previa y regeneración de `slug`/QR cuando cambia el nombre.
* **Panel de cliente (`ClientePanel`):**
  * Carga estricta de barberías vinculadas en `fidelidad_clientes` (un usuario nuevo inicia sin barberías hasta escanear un QR).
  * Alta automática por QR (`?barberia=<slug-o-id>`), bloqueo para barbería propia y límite de 1 corte diario validado vía `validar_pin_y_sumar_corte`.
  * Selector de barbería activa con sus respectivos logos, barra de progreso, historial y generación de código de canje (`KJN-XXXX`).
  * Configuración parcial de usuario con cambio de nombre, teléfono y foto de perfil (`avatar_url`) persistida en `public.perfiles`.
* **Autenticación y activación:**
  * Login y registro con toggles de visibilidad de contraseña y alertas con SweetAlert2.
  * Validación atómica de códigos de activación (`codigos_activacion`) antes de asignar rol `barbero` o crear la barbería.

## Estructura del proyecto (React + Vite)

```text
src/
├── components/
│   ├── Login.jsx
│   ├── Login.css
│   ├── Register.jsx
│   └── RegisterBarbero.jsx
├── pages/
│   ├── PanelControl.jsx
│   ├── Configuracion.jsx
│   ├── Pin.jsx
│   ├── Qr.jsx
│   ├── ClientePanel.jsx
│   └── ConfiguracionUser.jsx
├── lib/
│   └── supabase.js
├── styles/
│   └── style.css
└── main.jsx
```

## Variables de entorno

Creá un archivo `.env.local` en la raíz del proyecto:

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=tu_publishable_or_anon_key
```

## Instalación y ejecución

```powershell
npm install
npm run dev
```

Para generar el build de producción:

```powershell
npm run build
```

## Base de datos y Storage (Supabase)

* **Tablas principales:** `public.perfiles` (vinculada a `auth.users.id`), `public.barberias`, `public.fidelidad_clientes`, `public.codigos_activacion`.
* **Columnas recomendadas:** `barberias.slug` (índice único), `barberias.meta_cortes`, `barberias.logo_url`, `perfiles.avatar_url`.
* **RPCs utilizadas:** `obtener_pin_diario`, `rotar_pin_diario`, `validar_pin_y_sumar_corte`, `activar_barberia_con_codigo` (y `enviar-recordatorios-ia` vía `pg_cron` / Edge Functions si está habilitada).
* **Buckets de Storage:** `logos-barberias` y `avatares-usuarios` (PNG, JPG y WEBP, hasta 2 MB).
* **RLS:** verificar políticas `SELECT` y `UPDATE` sobre `public.perfiles` (`auth.uid() = id`) y `public.barberias` (`dueno_id = auth.uid()`), validando actualizaciones con `.select().maybeSingle()`.

## Notas operativas

* **Limpieza en desarrollo:** al borrar usuarios de `auth.users`, limpiar o desvincular primero `codigos_activacion.usado_por` para evitar errores de clave foránea (`23503`).
* **Cambio de nombre de usuario en login:** si el login resuelve cuentas por `usuario` único, sincronizar o desacoplar el identificador de acceso para no disparar `perfiles_usuario_key`.