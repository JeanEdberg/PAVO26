# 7POLLITOS - PAVO (PAVO26)

Single-page app: everything lives in `index.html` (Tailwind CDN + Lucide + `font-bree`).
Modules: M1 Pedidos, M2 Ingreso/Matadas, M3 Salida Pesos, M4 Despacho Chofer,
M5 Resumen, M6 Cálculo de Cuenta (consolidado + extracto), M7 Configuración.

## Workflow
- Preview: `python3 -m http.server 12000` in repo root (proxy: work-1 host).
- Syntax check: extract the last `<script>` block and run `node --check`.
- Render tests: run the script in Node with a stub `document`/`window`/`lucide`
  (`fakeEl(id)` returning a no-op element for every id) and assert on the
  strings returned by `renderModuleX()` / `buildGuiaTalonarioHTML()`.
- Commit messages in Spanish, `Co-authored-by: openhands <openhands@all-hands.dev>`.

## Domain rules (do not regress)
- Tara is manual, never a fixed 1x2 / 1x3 format.
  - Pavo VIVO: `pesoJabaKg` per guide, tara = jabas × pesoJabaKg (fallback:
    client cfg `taraPorBolsa` only for legacy guides without manual weight).
  - Pavo FAENADO: no tara per bag; manual `descuentoKg` + `descuentoMotivo`
    (Merma / Buche / Agua / Otro) subtracted from gross weight.
  - Central helpers: `getGuiaTaras(d)` and `getGuiaLiquidacion(d)` — M5/M6 must
    use them instead of computing tara locally.
- Guía interna = official talonario (`buildGuiaTalonarioHTML`): logo, "GUIA
  INTERNA PAVO", DIA/MES/AÑO boxes, group name, red N°, cliente/vendedor/chofer
  with N° viaje, 10×4 CANTD/PESO grid (bags 11-20 in the right half), TOTAL DE
  JABAS / TOTAL DE PAVOS boxes and the Salmos quote. Printed via A5 window.
- Access: login screen blocks the app until a session exists (`appState.sesion`).
  Colaboradores sign in with DNI (8 digits) + PIN (4-8). The developer account lives in
  `appState.desarrollador` (id `47720216`, initial pin `17091991`, `debeCambiarPin: true`)
  and is accepted from both login tabs (`credencialesDev`); on first login `abrirPinInicialDev()`
  forces a new password, which is saved in the cloud snapshot. The password can be changed
  later from M7 (`abrirCambioPinDev`). `DEV_USER` is the in-memory profile with full access.
  Only ADMIN can switch the active user (`roleSelector`); choferes are locked to
  their carro and M4 only.
- The app ships with no business data: `pedidos, faenadoLotes, matadasLog, cargasViajes,
  despachos, abonos, usuarios` start as `[]`. Real records are entered from the UI, and
  M7 → "Empezar de cero" (`borrarMovimientos`) wipes movements while keeping catalogs.
- Catálogos maestros (`clientes`, `choferes`, `colaboradores`, `carros`) viven en `appState`
  y se sincronizan con la nube: `CLIENTES_CATALOGO`, `CHOFERES_CATALOGO`, `COLABORADORES_CATALOGO`
  y `CARROS_CONFIG` son referencias re-apuntadas por `sincronizarCatalogos()` (llamarla después
  de aplicar un documento remoto: `nubeCargar`, `nubeAplicarCambioRemoto`, `importarRespaldo`).
  `renderModuleOnly()` termina con `nubeAutoGuardar()`, así que cualquier alta/edición de M7
  se guarda sin llamar a `renderApp()`.
  - Semilla: 239 clientes reales (códigos `012`–`250`, sin zona/teléfono, precio 17.50);
    `choferes` y `colaboradores` vacíos; los 4 carros de `CARROS_SEED` sin chofer asignado;
    `cuentasConfig` vacío (cae al `precioKg` del cliente vía `getCuentaCfg`).
  - `sincronizarCatalogos()` restaura `CARROS_SEED` si la nube trae `carros` vacío.
- Clientes always listed in ascending code order: use `clientesPorCodigo()` (returns a sorted
  copy, numeric-aware `localeCompare`) for lists and `<select>` options; never mutate `CLIENTES_CATALOGO`.
- `#universalModal` uses `z-[70]` so it renders above the login overlay (`z-[60]`).

## Base de datos en la nube (Supabase)

- Proyecto: `https://qjrsichilftorxpdjqrc.supabase.co` (clave `sb_publishable_...`, pública, protegida por RLS).
- Tabla `app_estado`: un único registro `id = 'principal'` con la columna `data` (jsonb) que guarda
  `pedidos, faenadoLotes, matadasLog, cargasViajes, despachos, usuarios, abonos, cuentasConfig, activeDay, desarrollador, clientes, choferes, colaboradores, carros`.
- Tabla `bitacora`: cada `registrarLog()` inserta una fila (tipo, mensaje, usuario).
- La app carga al iniciar y guarda con debounce de 1,2 s cuando cambia el snapshot (`nubeAutoGuardar` en `renderApp` y al final de `renderModuleOnly`).
- Esquema y permisos: `supabase/schema.sql` (crear tablas + políticas RLS + `GRANT` a `anon`).
  Sin los `GRANT` Supabase responde `permission denied for table app_estado`.
- Si la nube está vacía, la app sube el estado semilla en la primera carga. Si el documento existe
  pero le faltan `clientes/choferes/colaboradores/carros` (`NUBE_CLAVES_CATALOGO`), también sube
  el estado local para migrar el documento viejo.

## Respaldo y tiempo real

- M7 → "Respaldo y restauración" (`renderPanelRespaldo`, solo ADMIN): descarga el estado
  completo en JSON (`descargarRespaldoJSON`) y cada colección en CSV para Excel
  (`descargarCSV`, con BOM y escape de comas/comillas; acepta arrays y objetos como `carros`).
  `RESPALDO_TABLAS` incluye clientes, choferes, colaboradores y carros.
  `importarRespaldo` reemplaza las secciones presentes en el archivo, re-apunta los catálogos
  (`sincronizarCatalogos`) y se sincroniza a la nube.
- `descargarArchivo(nombre, contenido, mime)` es el helper común de descargas (Blob + anchor).
- `nubeSuscribirRealtime()` abre el canal `app_estado_principal` (postgres_changes UPDATE) y
  `nubeAplicarCambioRemoto()` aplica el documento remoto; el hash `nubeUltimoHash` evita
  reprocesar el eco del propio guardado. Requiere
  `alter publication supabase_realtime add table public.app_estado;` (incluido en `supabase/schema.sql`).

## Seguridad del acceso: DNI + PIN o Supabase Auth

- Por defecto el login valida en el navegador contra `appState.desarrollador.pin` y `appState.usuarios[].pin`
  (`credencialesDev`, `loginColaborador`). Sirve para ordenar el trabajo del equipo, no como seguridad real:
  la publishable key permite leer el documento y con el los PIN.
- Modo opcional Supabase Auth, por dispositivo (`localStorage['pavo26_seguridad']`):
  - `activarModoSeguridad('AUTH'|'PIN')`, `cargarModoSeguridad()`, `emailAuth(dni)` → `DNI@<dominio>`.
  El dominio es configurable (`guardarDominioAuth`, `localStorage['pavo26_dominio_auth']`, por defecto `7pollitos.pe`);
  Supabase rechaza dominios sin DNS como `.local` (`email_address_invalid`).
  - `loginConAuth(dni, pin)` valida con `auth.signInWithPassword` y luego mapea el DNI a la cuenta del sistema.
  - `actualizarClaveAuth(nueva)` usa `auth.updateUser` en los flujos de cambio de contraseña.
  - `restaurarSesionAuth()` corre al final de `nubeInit` y reabre la sesión sin pedir credenciales.
  - `cerrarSesion()` hace `auth.signOut()` en este modo.
- M7 → panel "Seguridad del acceso" (`renderPanelSeguridad`, solo ADMIN) con la guía `abrirGuiaAuth()` y
  `SQL_SEGURIDAD_AUTH` (revoke a anon + políticas `to authenticated`). El botón "Volver a DNI + PIN"
  (`#loginAuthFallback` en la pantalla de login) es la salida de emergencia si Auth queda mal configurado.
- Para activarlo de verdad: crear usuarios en Authentication con correo `DNI@<dominio>` (Add user + Auto Confirm User,
  porque el alta publica manda correo de confirmacion) y ejecutar el SQL del panel.

## App instalable (PWA)

- Archivos fuera de `index.html`: `manifest.webmanifest`, `sw.js`, `favicon.svg` e `icons/`
  (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `favicon-32.png`).
  Los PNG se generan desde el mismo SVG del logo (`LOGO_7POLLITOS_SVG`) sobre fondo blanco.
- `index.html` enlaza el manifiesto, los íconos, `theme-color` y las metas de iOS
  (`apple-mobile-web-app-*`). Sin `apple-touch-icon` el iPhone crea el acceso directo con la letra genérica.
- `sw.js` cachea el shell (`index.html`, manifiesto, íconos) y los CDN con estrategia
  caché-primero; la navegación es red-primero para no servir versiones viejas. **Nunca** cachea
  `*.supabase.co`: los datos siempre vienen de la nube. Sube el nombre de `CACHE` al cambiar el shell.
- Instalación en la UI: `instalarApp()` usa el `beforeinstallprompt` diferido; si no existe (iOS)
  abre `abrirGuiaInstalacion()` con los pasos por plataforma. `pwaMostrarBoton()` controla el
  botón flotante `#btnInstalarApp` (z-`[65]`, encima del login) y lo oculta en modo standalone.
- Requisitos para que Chrome/Edge ofrezcan instalar: HTTPS, manifiesto con `name`, `start_url`,
  `display: standalone` e íconos 192/512, más un service worker con handler `fetch`.
