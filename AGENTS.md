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
- `#universalModal` uses `z-[70]` so it renders above the login overlay (`z-[60]`).

## Base de datos en la nube (Supabase)

- Proyecto: `https://qjrsichilftorxpdjqrc.supabase.co` (clave `sb_publishable_...`, pública, protegida por RLS).
- Tabla `app_estado`: un único registro `id = 'principal'` con la columna `data` (jsonb) que guarda
  `pedidos, faenadoLotes, matadasLog, cargasViajes, despachos, usuarios, abonos, cuentasConfig, activeDay, desarrollador`.
- Tabla `bitacora`: cada `registrarLog()` inserta una fila (tipo, mensaje, usuario).
- La app carga al iniciar y guarda con debounce de 1,2 s cuando cambia el snapshot (`nubeAutoGuardar` en `renderApp`).
- Esquema y permisos: `supabase/schema.sql` (crear tablas + políticas RLS + `GRANT` a `anon`).
  Sin los `GRANT` Supabase responde `permission denied for table app_estado`.
- Si la nube está vacía, la app sube el estado semilla en la primera carga.

## Respaldo y tiempo real

- M7 → "Respaldo y restauración" (`renderPanelRespaldo`, solo ADMIN): descarga el estado
  completo en JSON (`descargarRespaldoJSON`) y cada colección en CSV para Excel
  (`descargarCSV`, con BOM y escape de comas/comillas). `importarRespaldo` reemplaza las
  secciones presentes en el archivo y se sincroniza a la nube.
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
