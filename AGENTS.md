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
  Colaboradores sign in with DNI (8 digits) + PIN (4-6). Developer profile uses
  `DEV_CREDENTIALS` (ID 00000000 / PIN 202626) and gets the log viewer.
  Only ADMIN can switch the active user (`roleSelector`); choferes are locked to
  their carro and M4 only.
- Demo seed credentials live in `appState.usuarios` (dni/pin/telefono).

## Base de datos en la nube (Supabase)

- Proyecto: `https://qjrsichilftorxpdjqrc.supabase.co` (clave `sb_publishable_...`, pública, protegida por RLS).
- Tabla `app_estado`: un único registro `id = 'principal'` con la columna `data` (jsonb) que guarda
  `pedidos, faenadoLotes, matadasLog, cargasViajes, despachos, usuarios, abonos, cuentasConfig, activeDay`.
- Tabla `bitacora`: cada `registrarLog()` inserta una fila (tipo, mensaje, usuario).
- La app carga al iniciar y guarda con debounce de 1,2 s cuando cambia el snapshot (`nubeAutoGuardar` en `renderApp`).
- Esquema y permisos: `supabase/schema.sql` (crear tablas + políticas RLS + `GRANT` a `anon`).
  Sin los `GRANT` Supabase responde `permission denied for table app_estado`.
- Si la nube está vacía, la app sube el estado semilla en la primera carga.
