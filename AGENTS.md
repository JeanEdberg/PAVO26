# 7POLLITOS - PAVO (PAVO26)

Single-page app: everything lives in `index.html` (Tailwind CDN + Lucide + `font-bree`).
Modules: M1 Pedidos, M2 Ingreso/Matadas, M3 Salida Pesos, M4 Despacho Chofer,
M5 Resumen, M6 Cálculo de Cuenta (consolidado + extracto), M7 Cuentas CAMAL
(consolidado + extracto, solo canal `CAMAL`), M8 Configuración y Maestros.
Solo el 8 es exclusivo de ADMIN: `getPerms()` filtra el 8 para el resto de roles,
mientras que el 7 (Cuentas CAMAL) se otorga desde la matriz de permisos de M8 como
cualquier otro módulo (`m7ToggleModulo` solo bloquea el 8). `migrarModulosUsuarios()`
agrega el 8 a quien tenía el 7 antiguo (Configuración).
`renderModuleConfig()` (no `renderModule7`) es el render de Configuración.
Dentro de M7 el usuario restringido puede ver y registrar abonos; editar y eliminar
abonos sigue siendo de Administración (`puedeGestionarRegistros()`).

## Workflow
- Preview: `python3 -m http.server 12000` in repo root (proxy: work-1 host).
- Syntax check: extract the last `<script>` block and run `node --check`.
- Render tests: run the script in Node with a stub `document`/`window`/`lucide`
  (`fakeEl(id)` returning a no-op element for every id) and assert on the
  strings returned by `renderModuleX()` / `buildGuiaTalonarioHTML()`.
- Commit messages in Spanish, `Co-authored-by: openhands <openhands@all-hands.dev>`.

## Domain rules (do not regress)
- El **producto se elige en cada guía** (`input[name=ngTipoProducto]`): un cliente
  puede llevar vivo y faenado, y hay clientes que no están en pedidos. El valor
  por defecto sale del pedido si existe; si no, FAENADO. Se guarda en
  `d.tipoProducto` (antes se heredaba del pedido o quedaba en `null`).
- Pavo VIVO en el despacho (M4) se registra **por bloques de pesada**, igual que
  la nota de pedido del centro de acopio: `jabasDetalle: [{ jabas, pavos, peso }]`
  (cantidad de jabas del bloque, pavos por jaba y peso total pesado del bloque).
  `jabas` en la guía = suma de jabas de los bloques; `pavosPorJaba` solo se llena
  cuando todos los bloques traen los mismos pavos por jaba; `pesos[]` guarda el
  peso de cada bloque (no de cada jaba). Las guías anteriores con
  `jabas` + `pavosPorJaba` sin detalle siguen funcionando (`getJabasDetalle`
  asume 1 jaba por registro).
  La tara es `totalJabas × pesoJabaKg`, **7.5 kg por jaba por defecto** y editable
  en cada guía. `getDespachoMetrics(d)` devuelve `jabas`, `pavosJabas`,
  `totalBolsas`, `totalPavos` y `pesoBruto`; `getJabasDetalle(d)` normaliza el
  detalle. La tabla del modal (`jabasRowsRender`) calcula en vivo Total Jabas,
  Total Pavos, Peso Bruto, (-) Descuento Tara y Peso Neto Final. El talonario
  imprime un renglón por bloque (`4x3` en CANTD con el peso del bloque) y
  TOTAL DE JABAS / TOTAL DE PAVOS suman el detalle.
- Bolsas por guía (pavo FAENADO): `bolsasX1` … `bolsasX5`, o sea bolsas de 1 a 5 pavos
  (M4 las pide como "Bolsas X1 … X5 Pavos"). Todo lo que suma bolsas o pavos pasa por
  `bolsasDeTamano(d, tam)`, `totalBolsasDespacho(d)`, `pavosBolsasDespacho(d)` y
  `textoBolsasDespacho(d)` (que devuelve `"2x5 + 3x2"`); `getDespachoMetrics()` los usa,
  así que la tara por jabas, el talonario, la base del M5 y sus reportes (tabla, Excel,
  PDF) ya incluyen los cinco tamaños. Las guías antiguas sin `bolsasX4/X5` siguen
  funcionando igual (`|| 0`).
- Las casillas de peso se listan en `ORDEN_BOLSAS_PESOS = [2, 1, 3, 4, 5]`: se respeta el
  orden histórico (x2, x1, x3) para que las guías viejas muestren cada peso en su misma
  casilla, y las bolsas de 4 y 5 pavos se agregan al final. El talonario imprime el CANTD
  real (1-5) en ese mismo orden, calculado con `bolsasDeTamano(d, tam)`.
- Tara is manual, never a fixed 1x2 / 1x3 format.
  - Pavo VIVO: `pesoJabaKg` per guide, tara = jabas × pesoJabaKg (fallback:
    client cfg `taraPorBolsa` only for legacy guides without manual weight).
  - Pavo FAENADO: no tara per bag; manual `descuentoKg` + `descuentoMotivo`
    (Merma / Buche / Agua / Otro) subtracted from gross weight.
  - Central helpers: `getGuiaTaras(d)` and `getGuiaLiquidacion(d)` — M5/M6 must
    use them instead of computing tara locally.
- Campaña 20-24/12/2026 (`CAMPAIGN_YEAR`, `campanaFecha`, `campanaEtiqueta`):
  el día de la semana se calcula del calendario, nunca se escribe a mano
  (Dom 20, Lun 21, Mar 22, Mié 23, Jue 24). `migrarFechasCampana()` reetiqueta
  los registros guardados con `/12/2025` y corre al inicio de `renderApp()`.
- Anulación: `anularRegistro(coleccion, id, motivo)` marca `anulada: true` +
  `motivoAnulacion` / `anuladaPor` / `anuladaEl`; `reactivarRegistro` lo revierte.
  `estaAnulada(reg)` también devuelve true para el cliente `013 ANULADO`
  (`CODIGOS_CLIENTE_ANULADO`), la marca que usa el equipo para dar de baja una
  guía. Los anulados se pintan en rojo (`badgeAnulada`) y NO suman en M2, M5,
  M6, abonos ni en el consolidado de campaña: toda agregación nueva debe
  filtrar con `!estaAnulada(x)`.
- La barra de días (`#campaignDayBar` / `#campaignDaysBtns`) se muestra a todos los
  usuarios, pero solo ADMIN/Desarrollador puede cambiar el día activo
  (`changeActiveDay` valida el permiso); el resto la ve como referencia.
- Permisos de gestión: `puedeGestionarRegistros()` (ADMIN de la sesión o cuenta
  `DESARROLLADOR`) habilita editar, anular y borrar. Nunca comparar
  `appState.currentRole` a mano: el Desarrollador también debe entrar.
- Candado por fecha: `diaBloqueado(fecha)` bloquea registrar movimientos en días
  que todavía no llegan (guías de ingreso, matadas, salidas, despachos y abonos).
  Los días futuros salen con 🔒 en la barra y con `bannerDiaFuturoHTML()` en el
  módulo. Editar, anular y borrar sí se permite siempre, y los modales de edición
  incluyen el selector de día (`selectorDiaHTML`) para corregir la fecha.
  `migrarFechasCampana()` abre la app en `diaOperativoInicial()` (hoy, o el último
  día de campaña ya pasado).
- M4 tiene dos accesos para corregir fechas: "Editar día" por guía
  (`abrirEditarDiaGuia` / `guardarDiaGuia`) y "Corregir día (N)" en la cabecera del
  carro (`moverGuiasDelDia` / `confirmarMoverGuiasDelDia`), que mueve todas las
  guías de esa unidad en el día activo sin tocar pesos. `renderModule4` cae al
  primer canal válido si `appState.ui.m4CarroFilter` quedó con una clave vieja.
- M4 tiene la vista "🌐 Todos los canales" (`appState.ui.m4CarroFilter = 'TODOS'`): lista
  las guías del día de todos los canales juntas (con el canal escrito en cada tarjeta) y
  resume pavos, bolsas y kilos en la cabecera. Como ahí no hay carro activo, las guías
  nuevas y el escáner usan el carro elegido en el selector "Registrar en"
  (`appState.ui.m4CarroNuevo` + `m4CarroParaNuevos()`, por defecto el primer carro de
  reparto). "Corregir día" solo aparece cuando hay un carro seleccionado. Un chofer con
  `lockedCarro` nunca ve esta vista.
- Edición y borrado (solo ADMIN): guías de ingreso (`openEditarIngresoGuia`,
  `guardarIngresoGuia`, `eliminarIngresoGuia`), guías internas
  (`editarObservacionGuia`, `eliminarDespacho`), constancias (`m3AbrirAnularViaje`),
  matadas (`deleteMatada`) y pedidos (`eliminarPedido`).
- La guía interna imprime `d.registradoPor` como VENDEDOR (quien registra, no el
  dueño del pedido), la observación (`d.observacion`) y un sello ANULADO.
- `getActiveUser()` sigue la sesión abierta (`appState.sesion.userId` / `dni`):
  nunca debe caer al primer usuario del arreglo, o un vendedor vería al admin.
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
- M7 → "Carros y Planta" no longer asks for "Correlativo guía pluma": `nextNumPluma` was removed
  from the car panel, from `m7AddCarro` and from the seeds. Only the despatch guide counter remains.
- Vendedor: `soloIngreso` (M7 → Usuarios, "Solo ingreso de pedido") deja M1 en solo formulario.
  Al destildarlo el vendedor ve el M1 completo: KPIs, tabla maestra con lo entregado del M4 y
  reportes, todo en solo lectura (`isAdmin` sigue mandando en la edición). `getPerms()` cambia el
  banner según ese flag para no anunciar un acceso restringido que ya no aplica.
- `#universalModal` uses `z-[70]` so it renders above the login overlay (`z-[60]`).

## Entregas gratuitas / donaciones (GRATUITO)

- Una forma de pago `GRATUITO` (constante `FORMA_PAGO_GRATUITO`, helper `esAbonoGratuito(a)`)
  es mercadería regalada, **no plata que entró**: resta el saldo del cliente pero no suma a
  la caja. `getAbonosCliente()` devuelve solo dinero real; `getGratuitosCliente()` /
  `getGratuitosRango(dia)` devuelven lo donado.
- En el extracto del M6 (`getExtractoM6`) los `kpis` traen `abonos`, `gratuitos` y
  `saldo = consumo − abonos − gratuitos − devoluciones`. El movimiento se marca con
  `gratuito: true`, se pinta en fucsia con el badge `GRATUITO` y el rótulo
  "Gratuito / Donación". `getEstadoCuentasM6()` expone `gratuitos` por cuenta y
  `badgeEstadoCuenta()` muestra `CANCELADO / GRATUITO` cuando la donación cerró la deuda.
- Formulario de abonos del M6: el selector usa `M6_FORMAS_PAGO_FORM` (las de dinero real
  más `GRATUITO`); al elegirlo, `m6FormaPagoCambio()` propone el saldo exacto (editable) y
  el alta guarda `nota: 'GRATUITO / DONACIÓN'`. `M6_FORMAS_PAGO` se mantiene sin GRATUITO
  para el resto de formularios.
- Contador propio `Total Gratuito / Donación`: tarjeta en el extracto individual, en el
  consolidado general del M6, en la vista CAMAL y en la cobranza (5ª tarjeta), además de la
  columna `GRATUITO` en la tabla de cobranza y en el Excel de cobranza.
- M5: `total.gratuitos` (con su propia fila/columna `Gratuito S/`) y
  `saldo = venta − abonos − gratuitos − devoluciones`. Los reportes separan siempre
  "Abonos (dinero real)" de "Gratuito / Donación" (PDF del extracto, WhatsApp, PDF CAMAL,
  Excel/PDF gerencial del M5). Test: `test_gratuito.js`.

## M5 y M6 deben cuadrar en soles (abonos, venta y saldo)

- Los **abonos** del M5 salen del registro completo del Módulo 6 (`appState.abonos`, sin
  anulados), no solo de los días de campaña: un pago del 26/12 por ventas del 23/12 es plata
  cobrada. Los pagos con fecha fuera de la campaña van en la fila
  `Abonos fuera de campaña` de la tabla día por día, para que la columna siga sumando.
- `getConsolidadoCampania()` devuelve `total.abonado` (registro completo),
  `total.devoluciones` y `total.saldo = venta − abonos − devoluciones`; el día también lleva
  `devoluciones` (`m5MontoDevolucion`).
- `getGuiaLiquidacion(d)` busca el precio en la cuenta real
  (`getCuentaCfg(m6CuentaKey(codigoCliente, clienteVarios))`), así el cliente varios 012 se
  cobra con su precio por nombre y no con el genérico. Con eso M5 (venta) y M6 (consumo) dan
  el mismo número.
- El M6 suma los saldos **netos** de todas las cuentas (incluye saldos a favor), que es lo
  mismo que la columna Saldo de su tabla. Resultado: venta, abonado, devoluciones y saldo
  pendiente coinciden al céntimo entre M5 y M6 (`test_abonos_m5m6.js`).

## M5 - Acumulado global con desglose por producto

- `getConsolidadoCampania()` devuelve, por día y en `total`, los bloques `faenado` y `vivo`
  (`m5ProductoVacio` + `m5SumarProducto` + `m5CerrarProducto`): `guias`, `entregadas`,
  `bolsas` (jabas en vivo), `pavos`, `bruto`, `taraJabas`, `descuentoKg`, `neto`, `venta`
  y los derivados `tara`, `pavosProm` (neto/pavos), `precioProm` (venta/neto) y
  `participacion` (% sobre la venta total). Todo sale de `getGuiaLiquidacion`, así que
  respeta los precios por kg de M6; anuladas y devoluciones no suman.
- La vista (`renderConsolidadoCampania`) mantiene los KPI globales y agrega:
  - dos tarjetas gerenciales (`tarjetaGerencial`, sky = faenado, amber = vivo) con guías,
    bolsas/jabas, pavos, bruto, merma o tara, neto, peso promedio, precio promedio, ingreso
    y barra de participación;
  - pestañas `appState.ui.m5CampaniaTipo` (`TODOS` | `FAENADO` | `VIVO`) que cambian las
    columnas de la tabla día a día: global con `Pavos/P. Neto/Venta` por producto,
    `Venta Total`, `Abonado` y `Saldo Pend.`, o solo el producto elegido con
    bolsas/merma o jabas/tara.

## M6 → Estado de Cuentas (Cobranza)

- Tercera vista del Módulo 6 (`m6SetVista('COBRANZA')` → `renderM6Cobranza`), con los datos de
  `getEstadoCuentasM6()`: una fila por cuenta con guías de venta (código + nombre varios) y su
  saldo acumulado de toda la campaña, calculado con `getExtractoM6` (consumo − abonos − devoluciones).
- Verde `CANCELADO 100%` cuando el saldo es 0 (o a favor), rojo `DEBE` cuando falta cobrar.
- Arriba, 4 tarjetas (`kpiMonto`): **total facturado** (Σ consumo, azul marino), **total abonado**
  (Σ abonos, verde, con % recaudado), **total por cobrar** (Σ saldos positivos, rojo, con
  clientes y % pendiente) y **estado de clientes** (cancelaron en verde / aún deben en ámbar).
  Debajo, la barra "Avance de Cobranza Total" con el % cobrado (relleno verde proporcional y el
  resto en rojo suave). Los porcentajes usan `pctDe()` y devuelven 0 si no hay facturación
  (evita dividir entre cero).
- Filtros Todos / Falta cobrar / Cancelados y buscador con `filtroEnVivo` (mantiene el foco).
  Orden: deudores primero, saldo mayor arriba; los cancelados al final. Cada deudor tiene
  "Ver extracto" (`m6AbrirExtracto`).
- Se recalcula con cada guía, abono o devolución (incluye el cambio que llega por realtime), así
  que sirve de indicador en vivo. No usa el filtro de día: el saldo es acumulado.
- No lista devoluciones, anulados ni descarte (`CODIGOS_SIN_COBRANZA = ['011','013','089']`) ni
  clientes que solo dejaron abono sin guías. En móvil se dibuja como tarjetas; en escritorio, tabla.
- Botón **Excel** (`m6DescargarCobranzaExcel` → `m6CobranzaXlsxPartes`, xlsx propio): hoja
  "Estado de Cuentas" con la lista tal como está en pantalla (respeta filtro y búsqueda, con fila
  de totales) y hoja "Resumen" (atendidos, cancelados, por cobrar y consumo por producto). El
  filtro compartido vive en `m6CobranzaVisibles()` para que pantalla y archivo nunca difieran.

## Corregir el producto de una guía ya emitida (FAENADO / VIVO)

- M4 → botón **Producto** en la tarjeta de la guía (y en el modal "Ver Guía"):
  `m4CambiarTipoGuia` / `m4GuardarTipoGuia`, solo Administración.
- Solo cambia `tipoProducto` y, en VIVO, `pesoJabaKg` (tara por jaba; **0 = sin tara**).
  Pesos, bolsas, jabas, pavos, cliente, viaje y foto no se tocan: M2, M5, M6 y M7 se
  recalculan solos. También actualiza el pedido de planta (`origen: 'PLANTA'`) que se creó
  con esa guía y deja rastro en la bitácora con el neto y el precio resultantes.
- `getDespachoTipoProducto(d)` busca el pedido de respaldo por **cliente** (código + nombre
  varios, recuperando el nombre desde "CLIENTE VARIOS - X"): antes lo buscaba solo por código
  y el pedido de un cliente varios definía el producto de todas las guías viejas del 012.

## Clientes varios (código 012): renombrar

- M8 → "Clientes Varios": cada nombre tiene lápiz (`m7RenombrarClienteVarios`) y papelera
  (`m7DeleteClienteVarios`).
- `renombrarClienteVarios(viejo, nuevo)` corrige el nombre en todo lo registrado, porque cada
  nombre varios es una cuenta propia (`012::NOMBRE`): lista `clientesVarios`, `pedidos`
  (`clienteVarios` y el visible `cliente`), `despachos` (incluida la devolución:
  `clienteVariosDescuento` / `clienteDescuento`), `abonos` y la llave de `cuentasConfig`.
  Si el nombre correcto ya existe se fusiona (la cuenta destino manda y la vieja solo completa),
  nunca se duplica ni se borra un movimiento. Devuelve el conteo de registros tocados.

## Día operativo (fecha de trabajo de cada equipo)

- El día activo es de cada equipo (`localStorage['pavo26_dia_activo']`), no viaja en la nube.
- `ajustarDiaAlOperativo()` corre al cargar la copia local y al recibir la fecha del servidor: si el
  día guardado quedó atrás abre el día de hoy. Antes un colaborador quedaba clavado en la fecha de ayer
  (caso "no me deja entrar al 24/12") porque solo ADMIN podía cambiar de día.
- `puedeIrAlDia()` + `changeActiveDay()`: cualquier usuario puede moverse entre días ya iniciados;
  abrir un día que todavía no llega sigue siendo solo de ADMIN y ahí no se registra (`diaBloqueado`).
  La barra de días incluye el atajo "Hoy" (`irAlDiaHoy`).
- La fecha de corte sale de `ahoraReferencia()`: usa el encabezado `Date` del servidor de Supabase
  (`registrarFechaServidor` / `nubeSincronizarFechaServidor`) y cae al reloj del equipo sin internet,
  así un equipo con el reloj atrasado no bloquea el día real como "futuro".

## M5 - Exportaciones para la junta (Excel y PDF)

- Cabecera oscura del acumulado: botón verde `m5GerencialExcel()` y botón ámbar `m5GerencialPDF()`.
- Excel real (`xlsxCrear`, sin librerías externas) con nombre fijo
  `7POLLITOS_PAVO_Reporte_Gerencial_Campana.xlsx` y 3 hojas: `Resumen Global`,
  `Comparativo por Producto` (faenado vs vivo + % de participación) y `Detalle Día por Día`
  (con fila GRAN TOTAL, columna DEVOLUC. y la fila `Abonos fuera de campaña`). Los números
  salen de `getConsolidadoCampania()`.
- PDF: ventana nueva con HTML propio (logo `LOGO_7POLLITOS_SVG`, `@page A4 landscape`),
  cabecera corporativa con fecha/hora de emisión, tarjetas KPI, las 2 tarjetas comparativas
  con barra de participación y la tabla día por día con totales; el botón flotante y
  `.no-print` se ocultan al imprimir. Ambos registran `registrarLog('REPORTE', ...)`.
- Al imprimir la app (`@media print`) se ocultan `.no-print`, `nav` y `aside`.

## M5 - Excel detallado peso por peso (sábana de control)

- En la misma cabecera: selector `Día Actual (<activeDay>)` / `Todos los Días (General 20-24/12)`
  (`m5SetDetalleAlcance`, estado `appState.ui.m5DetalleAlcance`) y el botón verde
  `📥 Excel Detallado (P1, P2...)` (`m5DescargarDetallePesos`).
- Una fila por guía de `appState.despachos` del alcance elegido (incluye anuladas, marcadas
  `ANULADO`, para control): `DIA | FECHA | CARRO | N° GUIA | COD | CLIENTES | P1..PMAX |
  # JABAS / BOLSAS | # PAVOS | PESO TOTAL | DSCTO TARA | DSCTO ADIC. | PESO NETO |
  OBSERVACION`, con fila `GRAN TOTAL` al pie. DIA = `Jue`, FECHA = `24-Dic`, N° GUIA =
  `#000123` (o `GP-<guiaPluma>` si la guía la tiene).
- `P1..Pn` se calcula con `m5DetallePesosDatos().maxPesos` = la guía más larga del filtro con
  mínimo 15, sin cortar pesos. Cada peso es una celda numérica.
- Las columnas finales salen de los helpers centrales (nunca se recalculan a mano):
  `# JABAS / BOLSAS` = `getDespachoMetrics().totalBolsas` (jabas del vivo / bolsas del faenado),
  `# PAVOS` = `totalPavos`, `PESO TOTAL` = `getGuiaLiquidacion().pesoBruto`, `DSCTO TARA` =
  `taraJabas` (jabas × kg por jaba; el faenado no lleva tara), `DSCTO ADIC.` = `descuentoKg`
  (merma / buche / agua) y `PESO NETO` = bruto − tara − adicional. `OBSERVACION` lleva
  `PAVO FAENADO` o `PAVO VIVO` (+ motivo de merma y `ANULADO`) para filtrar con Autofiltro.
- El xlsx sale de `xlsxCrear` con los estilos de `XLSX_ESTILO.detalle` (encabezado `#cbd5e1`
  para DIA..Pn y `#7aa8dc` para los totales, filas alternas `#ffff00` / `#ccf2f4`, bordes negros
  finos) y `congelarFilas` para dejar fijo el encabezado. Archivos:
  `7POLLITOS_Detalle_Pesos_AAAA-MM-DD.xlsx` y `7POLLITOS_Detalle_Pesos_GENERAL_20_24_DIC.xlsx`.
- Es solo lectura: no toca los cálculos de M5 (`getConsolidadoCampania` sigue siendo la fuente).
  El `GRAN TOTAL` de la hoja sí incluye las anuladas (la nota al pie lo aclara).

## Guías de DEVOLUCIÓN (código 011)

- Como ANULADO (013), DEVOLUCION es un código interno del maestro (`CLIENTES_ESPECIALES`,
  asegurado en `sincronizarCatalogos` con `asegurarClientesEspeciales`). No se ofrece en
  los buscadores de M1 (pedidos) ni de M6 (cuentas) vía `CLI_OCULTOS`/`clientePickerHTML`.
- Se registra en M4 → "Nueva Guía": al elegir el código 011 aparece la caja
  `#ngDevBox` con el buscador `ngDevCliente` (cliente al que se le descuenta, obligatorio).
  Se guarda en el despacho: `esDevolucion`, `codigoDescuento`, `clienteDescuento`,
  `clienteVariosDescuento`; `cliente` queda como `DEVOLUCION - <CLIENTE>`.
- Reglas (no regresar):
  - No es venta: se excluye de `getConsolidadoM6`, `getConsolidadoCampania`, `m7cGuias`
    (CAMAL), `getAtendidoPorCliente`, `getClientesAtendidosSinPedido` y de los totales de
    M5 (`totales.devueltas`/`pavosDevueltos` informan aparte). La fila se ve en M5 con
    badge rosado "DEVOLUCIÓN — descuenta a …".
  - Cámara (M2): la devolución **no mueve el inventario** (el pavo devuelto ya está dentro
    de lo que quedó en cámara). `m2MovimientosDia` la informa en `devueltoCamara`/`devueltoVivo`
    pero el cuadro solo la pinta con `m2FilaInformativa` (sin signo, "N guía(s) de devolución
    (ya incluido en el saldo físico)"), fuera de `Total en cámara` y de `Saldo en cámara`.
    Fórmula: `Total en cámara = en cámara de ayer + pelado hoy`; `Saldo = total - salidas de planta`.
  - Cuenta del cliente (M6 y CAMAL): `devolucionesDeCuenta(cuentaKey[, canal])` agrega un
    movimiento `tipo: 'DEVOLUCION'` que resta del saldo (`saldo = consumo - abonos - devoluciones`)
    y se pinta en rosado en el extracto.
  - No genera pedido automático (`asegurarPedidoPlantaDesdeDespacho` la ignora).
  - Si se anula, deja de descontar y de sumar a cámara (usa `estaAnulada`).
- Humano vs vivo: se respeta el tipo del producto elegido (FAENADO vuelve a cámara,
  VIVO vuelve al saldo vivo).

## Hora de Perú en toda la app

- La app trabaja en **America/Lima (UTC-5)** sin importar el reloj del equipo.
  `Intl.DateTimeFormat` con `timeZone` + `formatToParts` en `partesPeru()`, y de ahí
  salen `horaPeru()`, `fechaPeru()`, `fechaHoraPeru()` y `selloPeru()`.
- `hoyLocal()` devuelve el "hoy" de Perú a medianoche: el corte de día operativo es
  a las 00:00 de Lima (19:00 en UTC no adelanta el día).
- Usar estos helpers en vez de `new Date().getHours()` / `toLocaleString('es-PE')`:
  guías (`horaEntrega`), viajes (`ahoraHHMM`), bitácora interna (`logs[].ts`), sellos de
  pulido (`registradoEl`), pies de documentos ("Documento generado el ... (hora de Perú)"),
  nombres de archivo de reportes/respaldos y la última sincronización que se ve en M8.
- `bitacora.creado_en` sigue siendo la hora del servidor (UTC). `nubeRegistrarBitacora`
  manda además `hora_peru` y `fecha_peru`; si las columnas no existen el insert se
  reintenta sin ellas (ver `supabase/schema.sql`).
- Las horas ya guardadas antes de este cambio no se pueden corregir retroactivamente
  (cada equipo pudo haber estado en otra zona).

## Base de datos en la nube (Supabase)

- Proyecto: `https://qjrsichilftorxpdjqrc.supabase.co` (clave `sb_publishable_...`, pública, protegida por RLS).
- Tabla `app_estado`: un único registro `id = 'principal'` con la columna `data` (jsonb) que guarda
  `pedidos, faenadoLotes, matadasLog, cargasViajes, despachos, usuarios, abonos, cuentasConfig, desarrollador, clientes, choferes, colaboradores, carros`.
- **`activeDay` no se sincroniza** (`NUBE_CLAVES` no lo incluye). El día es la posición de cada
  usuario: si viajara en el documento, cuando el desarrollador corrige un día pasado a todos los
  equipos se les cambiaría la fecha de trabajo (y las guías nuevas se grabarían en el día
  equivocado). Se guarda por equipo en `localStorage['pavo26_dia_activo']` (`LOCAL_DIA_KEY`),
  `guardarEstadoLocal()` lo escribe en cada render y `cargarEstadoLocal()` lo restaura validando
  contra `CAMPAIGN_DAYS` (`esFechaCampana`).
- Tabla `bitacora`: cada `registrarLog()` inserta una fila (tipo, mensaje, usuario).
- La app carga al iniciar y guarda con debounce de 1,2 s cuando cambia el snapshot (`nubeAutoGuardar` en `renderApp` y al final de `renderModuleOnly`).
- Esquema y permisos: `supabase/schema.sql` (crear tablas + políticas RLS + `GRANT` a `anon`).
  Sin los `GRANT` Supabase responde `permission denied for table app_estado`.
- Si la nube está vacía, la app sube el estado semilla en la primera carga. Si el documento existe
  pero le faltan `clientes/choferes/colaboradores/carros` (`NUBE_CLAVES_CATALOGO`), también sube
  el estado local para migrar el documento viejo.

## Buscador de clientes (typeahead)

- `clientePickerHTML(base, valor, placeholder, conVarios)` pinta un input visible
  (`#<base>Buscar`) y un oculto (`#<base>Cod`) que es el que lee la lógica existente. Usado en
  M1 (`m1Cliente`), M4 guía (`ngCliente`) y M6 extracto (`m6Cliente`); `conVarios = true`
  solo en M1 y M4 (ahí se escribe el nombre del cliente varios).
- `cliFiltrar(base, texto)` filtra por código **y** nombre (hasta 60 filas + aviso de afinado),
  `cliElegir(base, codigo)` guarda el código, escribe `[cod] NOMBRE` y avisa a `CLI_AL_ELEGIR[base]`.
- La lista es `position: fixed` (`z-[80]`), así que `cliUbicarLista()` la reubica en
  `scroll`/`resize` (el teclado del celular también desplaza). No cerrar en scroll.
- `cliCerrarSiPerdioFoco(base)` (blur con 150 ms) evita que la lista se cierre sola cuando
  el input pierde y recupera el foco (teclado móvil, tocar una opción).

## Buscadores en vivo (`filtroEnVivo`)

- Los buscadores de tabla (M1 `#m1BuscarInput`, M5 `#m5BuscarInput` y `#m5TodoBuscarInput`, y los
  tres de M7) aplican el filtro con `filtroEnVivo(id, aplicar)`: guarda el valor en `appState.ui`
  al instante y espera 220 ms sin tecleo para re-renderizar (`renderModuleOnly()`), devolviendo
  el foco y el cursor al campo.
- No volver a poner `oninput="appState.ui.x=this.value; renderModuleOnly()"`: el re-render por
  tecla recrea el input y el usuario tenía que volver a tocar el campo para escribir la
  segunda letra (en el celular se cerraba el teclado).
- El input visible usa `text-[16px] sm:text-xs` para que iOS no haga zoom al enfocar.

## Cliente varios (código 012)

- Al elegir el cliente `012` / "CLIENTE VARIOS" en M1 o en la guía de despacho (M4, camal o
  carro) aparece la casilla `#<base>VariosTxt` para escribir el nombre real. Se guarda como
  `cliente: "CLIENTE VARIOS - LUIS CASTILLO"` y además `clienteVarios: "LUIS CASTILLO"`, así
  todos los listados, la guía interna y el extracto muestran el nombre sin tocar más código.
- `esCodigoClienteVarios(codigo)`, `normalizarNombreVarios(texto)` (mayúsculas y espacios
  colapsados), `nombreClienteRegistro(codigo, varios)` y `registrarClienteVarios(nombre)`.
- `appState.clientesVarios` guarda `{ nombre, creadoEn }` y viaja a la nube (`NUBE_CLAVES`).
  `clientesVariosRegistrados()` devuelve los nombres únicos ordenados; se ofrecen al escribir
  (`cliFiltrarVarios`) para no crear duplicados ni variantes con otro espaciado.
- `cliActualizarVarios(base)` muestra/oculta la casilla según el cliente elegido y la limpia al
  cambiar de cliente; `cliVariosPreview(base)` pinta el "Se guardará como: …" en vivo.
- El nombre es obligatorio para el cliente 012. Un mismo cliente varios puede llevar pavos
  varias veces el mismo día (cada pedido o guía es un registro aparte); lo que no se duplica es
  el cliente: `clienteVariosCanonico` compara sin tildes ni espacios y reutiliza el nombre ya
  registrado. Al abrir la guía desde un pedido de cliente varios, el nombre se prellena
  (`openNuevaGuiaChoferModal(carro, codigo, varios)`).
- M7 → Clientes muestra la lista "Clientes Varios" con botón para borrar un nombre mal escrito
  (`m7DeleteClienteVarios(indice)`).

## Pesos por foto en M3 (OCR de la hoja de faenado)

- Botón "Foto de la lista" en M3 → `m3AbrirModalFotoPesos()`: cámara (`capture="environment"`),
  galería y un respaldo para pegar el texto (`m3LeerPesosPegados`).
- **Medidas de bolsa**: M3 registra bolsas `x3`, `x2` y `x1` (tres, dos o un pavo por bolsa), igual
  que la guía de despacho de M4. Cantidades en `appState.ui.m3CantX3/m3CantX2/m3CantX1` con sus
  casillas `m3PesosX3Grid/m3PesosX2Grid/m3PesosX1Grid`; el viaje guarda `pesosX3`, `pesosX2` y
  `pesosX1`. `getViajeMetrics(v)` devuelve `cantX3/cantX2/cantX1`, `kgX3/kgX2/kgX1`,
  `totalBolsas`, `totalPavos` (×3/×2/×1) y `pesoBruto`; `m3ResumenBolsas(m)` arma "2×3 + 2×2 + 1×1"
  solo con las medidas presentes (lo usan la tarjeta, el modal de anular y el PDF de la constancia).
- **Formato de la hoja**: un peso por línea con su marca, `24.8 x3`, `14.5 x2` o `7.5 x1`.
  `m3ParsearListaPesos` separa las tres listas en el orden de la hoja, acepta `x3` pegado, `x 3`,
  `×3`, `X3`, `*` y coma decimal, y devuelve `descartados` con las líneas que no eran peso x1/x2/x3.
- `m3AjustarPesoLeido` recompone el punto decimal perdido a mano (`147` → 14.7, `205` → 20.5)
  cuando el número no cabe como peso de bolsa de ese tipo.
- Motor OCR compartido (M3 y el escáner de Guía Pluma de M2):
  - `m3PrepararImagenParaOcr(entrada, modo)` acepta `File`/`Blob` o dataURL, agranda la foto hasta
    1800 px y aplica `ocrEstirarContraste` o `ocrBinarizarAdaptativo` (umbral por ventana con imagen
    integral, aguanta sombras).
  - `ocrLeerTexto(canvas, psm)` usa Tesseract.js (jsDelivr, bajo demanda) con
    `tessedit_char_whitelist: '0123456789.,xX'` — la x es imprescindible para leer la marca.
  - `m3LeerPesosDeImagen(entrada, esperados)` prueba contraste/PSM 6, binarizada/PSM 6 y
    contraste/PSM 4, se queda con la lectura con más filas y corta si ya alcanzó las bolsas esperadas.
- `m3RenderPesosLeidos(datos, nota)` muestra tres grupos editables (x3 / x2 / x1), pinta en amarillo los
  pesos raros (`m3MarcarDudosos`: fuera de rango o muy lejos de la mediana), avisa de las líneas
  ignoradas y ofrece `m3OcrAjustarCant` para que el viaje tome la cantidad de bolsas de la hoja.
- Si la hoja no trae marcas, cae al modo antiguo: lista simple + selector bolsa/pavo
  (`m3ModoAutoPesos`, `m3DistribuirPesosEnBolsas`; ambos aceptan la cantidad de bolsas x3 como
  parámetro opcional y, en modo "pavo", agrupan de tres en tres para las x3).

## Anular constancias emitidas (M3, solo Administración)

- En "Constancias Emitidas" cada guía trae dos botones que **solo ve y usa ADMIN**
  (`m3EsAdmin()`; la función `m3AnularViaje` vuelve a validar el rol aunque se llame desde la consola):
  - **Restablecer** (`m3AbrirAnularViaje(id, 'restablecer')`): borra la constancia y devuelve
    pesos, cantidades, chofer, colaborador y hora al formulario. Deja el número reservado en
    `appState.ui.m3ViajeNumFijo` para que la reemisión use el mismo correlativo; si ese número ya
    está ocupado por otra guía del carro, la reserva se ignora y se usa el siguiente.
  - **Eliminar** (`'eliminar'`): borra la constancia. El número se libera solo si era la última del
    carro (`nextM3ViajeNum` es max+1).
- Ambos piden el motivo en el modal y lo dejan en la bitácora (`registrarLog('M3', ...)`).
- Si la guía tenía despachos del chofer, se conservan: solo se les limpia `viajeId`.
- `m3ProximoViajeNum(canal)` = número reservado o `nextM3ViajeNum`; lo usan el render, el guardado y
  las pruebas. La reserva vive en `appState.ui` (no se sincroniza a la nube).

## Lectura de fotos con IA (opcional)

- Sirve para hojas manuscritas, donde Tesseract se queda corto. Se configura en
  M7 → "Lectura de fotos" (`renderM7Lectura`, solo ADMIN) y viaja en el snapshot (`iaLectura`).
- `iaLecturaActiva()` exige `activa: true` y una URL `https://`. `iaLeerPesos(file)` manda la foto en
  dataURL (con la clave publishable como `Authorization`) y espera `{ filas: [{ peso, cantidad }] }`.
  `iaMapearRespuesta` reparte por `cantidad`: 2 → bolsa x2, 1 → bolsa x1.
- Si la función falla, `m3ProcesarFotoPesos` sigue sola con el lector del celular y avisa.
- La función vive en `supabase/functions/leer-pesos/index.ts` (Deno): prompt de digitalización de
  hojas de pesaje y `temperature: 0`. Usa **Gemini** por defecto (`GEMINI_API_KEY`, cabecera
  `x-goog-api-key`, nunca en la URL) y cae a **OpenAI** (`OPENAI_API_KEY` + `OPENAI_MODELO`,
  `gpt-4o-mini`) solo si no hay clave de Gemini.
- Google retira modelos seguido (2.5-flash ya no está para cuentas nuevas), así que la función
  **prueba varios modelos con las dos APIs**: `porGenerateContent` (`/v1beta/models/<m>:generateContent`,
  la clásica) y `porInteractions` (`/v1beta/interactions` con `Api-Revision: 2026-05-20`, `input`
  multimodal, `response_format` con JSON Schema y `store: false`, la nueva). Orden por defecto:
  `gemini-3.5-flash-lite, gemini-3.8-flash, gemini-2.5-flash`; se cambia con el secreto
  `GEMINI_MODELO` (lista separada por comas). El modelo que respondió se recuerda en memoria.
- Estado verificado (dic/2026): la función está publicada en el proyecto y lee bien con
  `gemini-3.5-flash-lite`; ignora filas tachadas y convierte "147" en 14.7.
- Dirección de la función: `iaNormalizarUrlFuncion()` corrige lo que la gente pega por error
  (`supabase.com/dashboard/project/<ref>/functions/<nombre>/code` o la URL sin `/v1/`) a
  `https://<ref>.supabase.co/functions/v1/<nombre>`. Se aplica al guardar en M7, al leer
  (`iaLeerPesos`) y en cada `renderApp` (`iaCorregirUrlGuardada`), así el snapshot de la nube
  se arregla solo. `iaUrlFuncionValida()` exige `https://…/functions/v1/<nombre>`.
- Las fotos se reducen a 1600 px y JPEG 85 % en `iaFotoParaEnviar()` antes de enviarlas.
- La respuesta incluye `modelo` para saber cuál se usó. Se publica con
  `supabase functions deploy leer-pesos`; la guía paso a paso (con la alternativa de pegarla desde
  el panel de Supabase) está en `abrirGuiaIaLectura()`.
- `m7ProbarIaLectura()` (botón "Probar la función") manda `{ imagen: 'prueba' }` y traduce la
  respuesta: 404 o error de red → falta publicar, `OPENAI_API_KEY` en el cuerpo → falta el secreto,
  400 → la función está viva. Sirve para diagnosticar sin abrir la consola del navegador.

## Reporte de pedidos para gerencia (Excel / PDF)

- Panel en M1 "Reporte de Pedidos para Gerencia": `descargarReportePedidosExcel()` y
  `m1ImprimirReportePedidos()`. Ambos usan `reportePedidosDatos()`, que respeta los filtros
  de pantalla (`appState.ui.m1TipoFilter`, `m1Search`) y calcula total, reparto por día,
  asignado, saldo y estado (PENDIENTE / PARCIAL / COMPLETO).
- El Excel es un `.xlsx` real, sin librerías: `zipSinCompresion` (ZIP con método store y
  `crc32`) + `xlsxCrear` (Content_Types, workbook, styles, hojas) + `xlsxHojaXml` (celdas
  `inlineStr` y números). Dos hojas: `Pedidos` y `Resumen`. La descarga binaria usa
  `descargarBinario(nombre, partes, mime)`.
- El PDF es la ventana de impresión `abrirVentanaImpresion(titulo, html, orientacion)`
  (antes `m6AbrirImpresion`, que sigue existiendo como alias para M6). El reporte sale en
  `landscape` con firmas de "Elaborado por" y "Revisado por Gerencia".
- Si se toca el XML del xlsx, validar con `zipfile` + `openpyxl` antes de publicar.

## Cuentas del cliente varios en M6 (una por nombre)

- `m6CuentaKey(codigo, clienteVarios)` arma la clave de cuenta: `018` para un cliente normal y
  `012::LUIS CASTILLO` para un cliente varios. `012::*` es la vista "todos los clientes varios".
  `m6SplitCuentaKey`, `m6CoincideCuenta` y `m6NombreCuenta` son sus auxiliares.
- `getExtractoM6`, `getCuentaCfg`, `getAbonosCliente`, `updateCuentaParam`, `m6RegistrarAbono`,
  `m6ImprimirExtracto` y `exportCuentaWhatsApp` trabajan con esa clave, no con el código suelto.
  El precio por kg y la tara se guardan en `cuentasConfig['012::NOMBRE']`; si el nombre no tiene
  configuración propia se usa la del código `012` y luego la del maestro de clientes.
- Los abonos guardan `codigo` y `clienteVarios`, así cada abono cae en la cuenta del nombre.
  La vista `012::*` no permite registrar abonos (no se sabría a quién asignarlo).
- `appState.ui.m6CodigoCliente` guarda la clave completa. En la vista de extracto, al elegir 012
  aparece el selector "Nombre del cliente varios" (`m6SetClienteVarios`) con los nombres
  registrados y los que ya tienen guías o abonos (`m6NombresVariosDisponibles`).
- Los registros viejos del 012 sin nombre siguen existiendo y se ven en la vista `012::*`.

## Precio por kilo: pavo vivo y faenado (M6 y Cuentas CAMAL)

- Un cliente puede comprar pavo vivo y faenado a precios distintos. `cuentasConfig[clave]`
  guarda `precioKgVivo` y `precioKgFaenado`; `precioKg` queda como precio base.
- `getPrecioCuenta(cfg, tipo, fecha)` devuelve el precio que corresponde a la guía (día, producto
  o base, en ese orden) y cae al `precioKg` base cuando no hay nada cargado, así las cuentas ya
  cargadas siguen cuadrando sin tocar nada.
- Lo usan `getGuiaLiquidacion`, `getConsolidadoM6`, `getExtractoM6`, `getConsolidadoCamal`,
  `getExtractoCamal` y los PDF/WhatsApp. Cada guía se cobra con el precio de su producto.
- En el extracto (M6 y M7 → Cuentas CAMAL) el panel del cliente muestra cuatro campos:
  Precio VIVO x Kg, Precio FAENADO x Kg, Tara de jabas y Precio Base. Se editan con
  `updateCuentaParam(clave, 'precioKgVivo' | 'precioKgFaenado' | 'precioKg', valor)`.
- El maestro de clientes (`CLIENTES_CATALOGO`) acepta `precioKgVivo`/`precioKgFaenado` como
  respaldo cuando la cuenta todavía no tiene configuración propia.
- Precio por día: `cuentasConfig[clave].preciosDia = { '23/12/2026': { vivo: 16, faenado: 18 } }`.
  Prioridad al liquidar una guía: precio del día para su producto > precio del producto > base.
  Se edita con `updatePrecioDia(clave, fecha, 'vivo' | 'faenado', valor)`; vacío o 0 borra el
  día (vuelve al precio general). El panel `preciosDiaPanelHTML` muestra los cinco días de
  `CAMPAIGN_DAYS` en M6 → Extracto y en M7 → Cuentas CAMAL, y `textoPreciosDia(cfg)` los
  resume en el pie del PDF y en el WhatsApp.

## Clientes atendidos sin pedido: guía en M4 → pedido en M1

- Un cliente puede llegar directo a planta sin pedido previo. La guía de M4 lo registra
  igual, pero M1 tiene que enterarse para controlar lo atendido y lo que falta.
- `getClientesAtendidosSinPedido(dayFiltro)` agrupa las guías entregadas (`ENTREGADO_OK`, sin
  anular) por cliente + producto + día y las marca según el pedido que las respalde:
  - `SIN_PEDIDO`: el cliente no existe en M1 (el caso típico de planta).
  - `OTRO_PRODUCTO`: tiene pedido pero de otro tipo (vivo vs faenado).
  - `DIA_NO_PROGRAMADO`: su pedido es para otro día de la campaña.
  El cliente varios se compara con `m6CuentaKey` (`012::NOMBRE`), así cada nombre es un cliente.
- `crearPedidoDesdePlanta(grupo)` arma el pedido con lo realmente entregado (`totalPedido` y la
  casilla `d20..d24` del día), `origen: 'PLANTA'` y una nota con las guías. Lo usan el botón
  "Registrar en Pedidos" (por fila), "Registrar los N en Pedidos" (todos) y el hook automático.
- `asegurarPedidoPlantaDesdeDespacho(despacho)` se llama al guardar una guía nueva en M4
  (`saveNuevaGuiaChofer`): si el cliente no tiene ningún pedido, lo crea solo y avisa con un toast.
  Si ya tiene pedido (aunque sea de otro producto u otro día) no toca nada, para no duplicar.
- Panel `renderClientesSinPedido()` en M5 → Resumen General (filtro toda la campaña o por día),
  con el detalle por cliente y el total de pavos atendidos sin pedido.

## Copia local y reintento (no perder ingresos)

- Cada cambio deja el estado completo en `localStorage['pavo26_estado']`
  (`guardarEstadoLocal`, se llama en `nubeAutoGuardar` y al fallar el guardado) y marca
  `localStorage['pavo26_pendiente'] = '1'` (`marcarPendienteNube`).
- Al arrancar, `cargarEstadoLocal()` pinta de inmediato con esa copia; luego `nubeCargar`
  trae la nube. Si hay cambios pendientes, `nubeCargar(silencioso, forzado)` **sube lo local**
  en vez de pisarlo (el botón "Recargar desde la nube" pasa `forzado = true`).
- Si el `upsert` falla: chip ámbar/rojo, aviso único y reintento a los 15 s
  (`programarReintentoNube`). `nubeMismaMarca()` compara `actualizado_en` con tolerancia de 1,5 s
  porque Postgres devuelve `+00:00` y nosotros enviamos `Z`.
- `nubeVigilarCambios()` (cada 20 s) es el respaldo del tiempo real: si otro equipo guardó y no
  hay cambios pendientes ni un input enfocado, aplica el documento remoto. Así los ingresos
  aparecen en los demás equipos aunque la publicación realtime no esté activa.
- M7 → panel Supabase muestra "Datos en este equipo" (conteo de cada colección) para
  comparar contra la nube.

## Sincronización Módulo 4 → Módulo 1

- `getAtendidoPorCliente()` agrega los pavos realmente despachados (`appState.despachos`
  sin anuladas) por `codigoCliente|tipoProducto` y por fecha; `getAtendidoPedido()` devuelve
  la fila de un pedido.
- **Cliente varios (012): la clave lleva el nombre.** `claveAtendido()` usa
  `m6CuentaKey(codigo, nombre)` (misma clave que M6: `012::JAVIER MAMANI`), así que cada
  nombre atiende solo sus guías. Antes la clave era solo `012|FAENADO` y todos los pedidos
  del 012 mostraban la atención de todo el grupo (un pedido de 1 pavo figuraba con
  "Atendido: 12"). `nombreVariosDeRegistro()` saca el nombre de `clienteVarios` o, en
  documentos viejos, del texto `CLIENTE VARIOS - X`.
- La tabla de M1 usa esos datos: cada celda de día muestra `✔ X` con lo entregado
  (y el número entregado cuando no hay proyección manual y el usuario no es ADMIN) y
  el badge final pasa a `X x atender` (ámbar), `✓ Completado` (verde) o
  `+X excedido` (morado) con el total `Atendido: X`.
- El pendiente se calcula con lo entregado, no con la proyección manual; la proyección
  sigue siendo editable y se conserva.
- `getAtendidoDia()` compara por DD/MM, así que también cuentan guías con otro año.
- El reporte Excel/PDF de M1 también usa lo entregado: columnas `PROYECTADO`,
  `ATENDIDO M4` y `SALDO X ATENDER`, y en el resumen el reparto por día muestra
  proyectado vs. atendido (`totales.a20..a24`).
- Es en vivo: el render lee el estado actual y `nubeAplicarCambioRemoto()` llama a
  `renderApp()`, así que las guías de otro dispositivo también se reflejan.

## Saldos que arrastra el día: pavo vivo y cámara (M2)

- `m2MovimientosDia(fecha)` resume un día en planta: `apto` (guías ingresadas − ante-mortem),
  `pelado` (matadas), `vivoDespachado` (guías M4 de pavo vivo, que salen en pie) y `salidasCamara`
  (`max(viajes M3, guías faenado M4)`; son la misma carga vista de dos formas).
- `getSaldosArrastre(day)` recorre los días anteriores de la campaña acumulando
  `vivo += apto − pelado − vivoDespachado` y `camara += pelado − salidasCamara`, con tope en 0.
  Devuelve también `detalle` (cierre por día) y `diaAnterior`. `getSaldosDisponibles(day)` le suma
  los movimientos del propio día.
- El balance se muestra en dos cuadros (`m2CuadroVivoHTML`, `m2CuadroCamaraHTML`, dibujados con
  `m2CuadroBalance` y `m2FilaBalance`) con una fila por concepto, el signo de la operación y el
  detalle de dónde sale el número, para que gerencia siga la cuenta sin adivinar:
  - Pavo vivo: `Saldo vivo de ayer` + `Ingresado hoy (apto)` = `Total de pavo vivo` −
    `Vendido en pie` − `Pelado hoy` = `Saldo vivo por pelar`.
  - Cámara: `En cámara de ayer` + `Pelado hoy` = `Total en cámara` − `Salidas de planta`
    (Viajes M3 / Guías M4, se descuenta el mayor) = `Saldo en cámara`.
  Si el resultado da negativo se muestra en negativo (rojo) con el aviso "La cuenta da −N: …",
  porque casi siempre significa que falta registrar la matada del día o hay guías contadas dos veces.
- `m2AcumuladoCampania(day)` suma los movimientos de la campaña hasta el día; el pie del cuadro de
  vivo muestra el avance de hoy y los pelados de la campaña.
- Se muestra arriba del M2 ("Saldo que viene del día anterior") y como chips en M5.
  Es data-driven: con la campaña cargada, el 23/12 abre con el cierre real del 22/12.
- `appState.saldosDias` (`{'22/12/2026': {vivo, camara, nota}}`, sincronizado en `NUBE_CLAVES`)
  permite fijar a mano la apertura de un día cuando el conteo físico no cuadra con lo registrado
  (`abrirAjusteSaldoDia`, `guardarAjusteSaldoDia`, `quitarAjusteSaldoDia`; solo ADMIN/desarrollador).
  Un día ajustado manda como apertura y su cierre (ajuste + movimientos del día) es el que arrastra
  el día siguiente. `borrarMovimientos` también limpia `saldosDias`.

## Permiso puntual para corregir pedidos (M1)

- `puedeEditarPedidos()` = ADMIN/desarrollador **o** usuario con el flag `editaPedidos`
  (M7 → Usuarios, casilla "Puede corregir y eliminar pedidos del M1"). Se guarda por usuario en la
  nube, así que sobrevive a recargas.
- Con el flag, un VENDEDOR edita en la tabla de M1 el producto, el total y el reparto por día, y
  puede eliminar pedidos duplicados (`updatePedidoField`, `updatePedidoTipo`, `eliminarPedido`
  usan `puedeEditarPedidos()`, no `puedeGestionarRegistros()`).
- El resto de movimientos (guías, matadas, camal, configuración) sigue cerrado para él.

## M5: guías atendidas de toda la campaña

- `m5GuiasCampaniaDatos()` devuelve TODAS las guías (todos los días) con su detalle, ordenadas
  de la más reciente a la más antigua, con filtros `m5TodoSearch` (guía, código, cliente o
  nombre del cliente varios), `m5TodoDia`, `m5TodoCanal` y `m5TodoTipo`, y totales
  (`m5TotalesGuias`: guías, bolsas, pavos vivo/faenado, kg; las anuladas se listan y no suman).
- `renderGuiasCampania()` pinta el panel dentro de M5 ("Resumen de Atenciones de Toda la
  Campaña") y `m5TablaGuiasHTML(datos)` es la tabla compartida con la del día (columna
  Producto, badge ANULADO y botón Detalle).
- Los exportadores aceptan los datos: `m5DescargarExcel(datos)` y `m5ImprimirBaseDatos(datos)`
  usan `datos.titulo/subtitulo/etiqueta/alcance` (Día o Campaña) y el archivo de la campaña
  sale como `guias_atendidas_campana.xlsx`.

## "Por pelar" en M2 y el pavo vivo vendido en pie

- El KPI "Por Pelar (Vivo)" de M2 es `apto − pavos vivo despachados − pelado acumulado`.
  El pavo que salió **entregado en pie** en M4 (`getDespachoTipoProducto(d) === 'VIVO'`,
  sin anuladas, del día activo) nunca pasa por matadero, así que ya no suma como pendiente.
  Sin ese descuento el tablero pedía pelar aves que el cliente se llevó vivas.
- El avance (`Avance: X%`) se mide sobre `apto − vivo despachado`, y la tarjeta agrega
  "Vivo ya vendido: N" cuando hay entregas en pie.
- Los despachos de faenado no descuentan el "por pelar": esas aves sí se pelaron.
- "Saldo en Cámara" = `pelado − max(pavos de viajes M3, pavos faenado despachados en M4)`.
  El viaje de M3 (pesos cargados) y las guías de faenado de M4 (entrega al cliente) son la
  misma carga vista de dos formas, así que se toma la mayor: sin eso, un día con las guías
  completas pero los viajes a medias dejaba pavos fantasma en cámara. `esDespachoVivo(d)`
  separa los despachos de vivo (tratan con jabas cuando no hay `tipoProducto` guardado).
  La tarjeta muestra las dos cifras ("Viajes M3: X • Despachos M4: Y").

## Editar una guía ya entregada (M4)

- "Editar Guía" (antes "Editar Pesos / Foto") abre `openChoferCaptureModal` y permite cambiar
  bolsas (x1-x5), pesos, descuento, observación y día **aunque la guía ya tenga foto**: la foto
  registrada es solo un estado informativo y se puede reemplazar. Al guardar,
  `saveChoferEditEntrega` recalcula los totales y el toast muestra el resultado
  (`2x2 + 1x1 = 5 pavos · 33.00 kg`).
- También se entra desde "Ver Guía" (botón "✏️ Editar guía" en `openGuiaInternaModal`).
- Los campos cliente, código y N° de guía no se editan aquí: para eso se anula la guía y se
  registra de nuevo (el N° alimenta el correlativo del carro).
- Los formularios de guía (`saveNuevaGuiaChofer`, `saveChoferEditEntrega`) llevan `novalidate`
  porque validan a mano con `showToast`. Sin eso, la validación nativa del navegador se
  disparaba con los bloques ocultos de jabas (`min="1"` con valor 0) y el botón de guardar
  no hacía nada, sin mensaje visible. Las filas de jabas usan `min="0"` por lo mismo.

## Escanear la guía de papel (M4)

- Botón "Escanear guía" en la cabecera de M4 (`m4AbrirEscanerGuia`): foto con la cámara
  o imagen de galería, OCR en el navegador (reutiliza `m3CargarOcr` +
  `m3PrepararImagenParaOcr`) y `m4ParsearGuiaTexto()` extrae N° de guía, cliente
  (por `COD.` o por nombre del catálogo), fecha, bolsas x3/x2/x1 y pesos.
- Los pares cantidad/peso salen de `m4ParesCantidadPeso()` (columna CANTD del talonario);
  si no hay columna, deduce la medida con `TOTAL DE JABAS` / `TOTAL DE PAVOS` y avisa
  cuando asume x2.
- Antes de crear nada se muestra un resumen editable; al confirmar se abre
  `openNuevaGuiaChoferModal(carroKey, codigo, '', prefill)` con los datos cargados y el
  correlativo del carro se ajusta si el N° leído es mayor.
- Si el OCR falla, el mismo modal acepta pegar el texto de la guía (`m4LeerGuiaPegada`).

## Reportes de la base de datos (M5)

- `m5BaseDatosDatos()` arma la base consolidada del día activo respetando los filtros de
  búsqueda y canal; `m5BaseDatosXlsxPartes()` genera el Excel (hojas "Base de Datos" y
  "Resumen" por canal) y `m5ImprimirBaseDatos()` el PDF A4 horizontal con KPIs, totales,
  resumen por canal y firmas. Botones `Excel` y `PDF A4` en la cabecera de la tabla.
- Las guías anuladas se listan pero no suman; el nombre del archivo usa la fecha del día
  (`base_datos_pavo_YYYY-MM-DD.xlsx`).
- `abrirVentanaImpresion()` fija `@page{size:A4 portrait|landscape}`, así que todos los
  reportes (pedidos, cuadre CAMAL, base de datos) salen en A4.

## Módulo 7 — Cuentas CAMAL

- Misma dinámica que M6 pero filtrando `canal === 'CAMAL'`: `getConsolidadoCamal()`,
  `getExtractoCamal(cuentaKey)`, `renderM7Consolidado()`, `renderM7Extracto()`.
- El selector de clientes solo lista cuentas con guías CAMAL (`m7cCuentasDisponibles`).
- Precio por kg y tara por bolsa se editan con `updateCuentaParam` (misma cuenta del cliente que M6).
- Abonos: `handleAddAbonoCamal()` guarda `canal: 'CAMAL'`. `m7cAbonosDeCuenta()` descuenta
  todos los abonos del cliente si solo compra en CAMAL, y solo los marcados CAMAL si también
  tiene guías de otros canales (evita doble conteo con M6).
- Impresión: `m7cImprimirConsolidado()` (cuadre A4 horizontal) y `m7cImprimirExtracto()`;
  `exportCuentaCamalWhatsApp()` copia el resumen.

## Fecha de pago libre en abonos

- Los formularios de abono (M6 `#m6AbFecha`, M7 `#m7cAbFecha`, modal de edición `#abEdFecha`)
  usan `<input type="date">` sin límites: se puede registrar 30/12, 02/01, etc.
- Al guardar, `isoADdMmAaaa()` pasa `YYYY-MM-DD` a `DD/MM/YYYY`; el orden del extracto usa
  `parseCampaignDateSortKey()` (acepta ambos formatos). Los abonos no pasan por el candado
  de días futuros: son pagos, no movimientos de campaña.

## Pérdidas por sincronización: fusión de registros propios

- El estado es **un solo documento**: cada equipo sube el documento completo. Si un equipo
  con una copia vieja guarda después, lo que otro registró en el medio desaparece. Pasó el
  23/12 con las guías #000133 (WALTER, PLOMO) y #000266 (HILDA, BLANCO): la bitácora tiene
  el alta, el documento no.
- Blindaje actual (`index.html`, sección nube):
  - `nubeIdsSubidos` (localStorage `pavo26_ids_subidos`) guarda los ids de movimientos que
    este equipo ya subió (7 días). Se llena en `nubeGuardar` con `nubeRecordarSubidos`.
  - `nubeRescatarRegistrosLocales(clave, docRemoto, locales)` devuelve los registros propios
    que el documento remoto no trae y `nubeAplicarCambioRemoto`/`nubeCargar` los conservan y
    los vuelven a subir (aviso en pantalla). Solo aplica a `NUBE_CLAVES_FUSION`
      (pedidos, faenadoLotes, matadasLog, cargasViajes, despachos, abonos); los catálogos se
    toman del remoto.
  - Borrados: `nubeOlvidarRegistro(coleccion, id)` (en los 4 borrados duros) saca el id del
    registro local y deja la marca en `appState.registrosBorrados` para que otro equipo no lo
    resucite. `borrarMovimientos` deja `appState.movimientosBorradosEl` y limpia todo, para
    que un "empezar de cero" no se deshaga solo.
  - Ambos marcadores viajan en `NUBE_CLAVES`.
- Si vuelve a faltar una guía: la bitácora (`select * from bitacora`) tiene el alta
  ("Guía #000133 registrada — CLIENTE (CANAL)"). Comparar esos números con `despachos` dice
  exactamente cuáles se perdieron; hay que volver a capturarlas (los pesos no se recuperan).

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
