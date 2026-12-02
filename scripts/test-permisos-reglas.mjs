// Prueba de equivalencia del catálogo de permisos (src/utils/permisos.js) contra las REGLAS REALES: para cada combinación de rol, casillas y usuario, cada operación "testigo" debe pasar en el emulador
// exactamente cuando el catálogo dice que ese perfil puede. Si una regla y el catálogo no coinciden, alguien ganaría o perdería una función al migrar.
// Necesita el emulador (`npm run emulators` en otra terminal). Usa un proyecto de prueba propio: no borra los datos sembrados en el proyecto de la app.
// Uso: `npm run test:permisosreglas` (o `npm run test:permisosreglas -- --completa`, unos 4 minutos).
// Con `--comparar=<reglas anteriores>` no mira el catálogo: corre cada operación contra esas reglas y contra firestore.rules y exige el MISMO resultado, con sesiones recientes y vencidas, cuentas
// deshabilitadas o incompletas, y las operaciones propias del técnico y de cada rama de los cobros. Es la prueba de que un cambio de las reglas no le quita ni le da nada a nadie.
// Por ejemplo: `git show HEAD:firestore.rules > antes.rules && node scripts/test-permisos-reglas.mjs --comparar=antes.rules`.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { conSesionReciente } from './sesion-prueba.mjs';
import { CASILLAS, PLANTILLAS, puede } from '../src/utils/permisos.js';
import { armarPagoPendiente } from '../src/utils/pagoCliente.js';

const APP_ID = 'default-app-id';
const testEnv = await initializeTestEnvironment({
  projectId: 'seguimientons-f2026-permisos-test',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
});
conSesionReciente(testEnv);
const reglasAnteriores = process.argv.find((a) => a.startsWith('--comparar='))?.slice('--comparar='.length);
const entornoAnterior = reglasAnteriores ? await initializeTestEnvironment({ projectId: 'seguimientons-f2026-permisos-test-antes', firestore: { rules: readFileSync(reglasAnteriores, 'utf8'), host: '127.0.0.1', port: 8080 } }) : null;
if (entornoAnterior) conSesionReciente(entornoAnterior);
// El proyecto contra el que se está corriendo: sembrar, reponer y limpiar van siempre al mismo.
let activo = testEnv;

// --- Los perfiles: todos los roles, con cada combinación de casillas, como usuario cualquiera y como el usuario con permisos escritos a mano ---
const ROLES = Object.keys(PLANTILLAS);
const NOMBRES_CASILLAS = Object.keys(CASILLAS);
// Por defecto: sin casillas, cada una sola y todas juntas (se suman, no se estorban). Con `--completa`, las 16 combinaciones; conviene antes de publicar un cambio de reglas o del catálogo.
const TODAS = 2 ** NOMBRES_CASILLAS.length;
const COMBINACIONES = process.argv.includes('--completa') ? [...Array(TODAS).keys()] : [0, ...NOMBRES_CASILLAS.map((_, n) => 1 << n), TODAS - 1];
const perfiles = [];
for (const role of ROLES) {
  for (const bits of COMBINACIONES) {
    for (const especial of [false, true]) {
      const i = perfiles.length;
      const marcadas = Object.fromEntries(NOMBRES_CASILLAS.map((c, n) => [c, Boolean(bits & (1 << n))]));
      // El usuario con permisos propios es uno solo (el nombre se compara exacto en las reglas).
      perfiles.push({ uid: `p${i}`, role, username: especial ? 'lfernandez' : `u${i}`, disabled: false, tecnicoAsociado: 'PROPIO', promotoraClaves: ['propia'], ...marcadas });
    }
  }
}

// Los perfiles de la comparación: sesiones y cuentas que el catálogo no mira.
const horasDe = new Map();
if (reglasAnteriores) {
  perfiles.length = 0;
  const nuevo = (datos, horas) => { const uid = `c${perfiles.length}`; horasDe.set(uid, horas); perfiles.push({ uid, tecnicoAsociado: 'PROPIO', promotoraClaves: ['propia'], username: `u${perfiles.length}`, ...datos }); };
  for (const role of ROLES) {
    for (const bits of [0, TODAS - 1]) {
      const marcadas = Object.fromEntries(NOMBRES_CASILLAS.map((c, n) => [c, Boolean(bits & (1 << n))]));
      for (const horas of [1, 23, 25, 144, 192]) nuevo({ role, disabled: false, ...marcadas }, horas);
      for (const horas of [1, 25]) { nuevo({ role, disabled: true, ...marcadas }, horas); nuevo({ role, ...marcadas }, horas); }
    }
  }
  for (const horas of [1, 25]) {
    nuevo({ disabled: false, sinRol: true }, horas);
    nuevo({ role: 'ADMIN', disabled: false, username: 'lfernandez' }, horas);
    nuevo({ sinPerfil: true }, horas);
  }
}

const base = (ctx) => ctx.firestore().collection('artifacts').doc(APP_ID).collection('public').doc('data');
const AHORA = Date.now();
const orden = (extra) => ({ codigo: 'X1', tecnico: 'NADIE', tipoTrabajo: 'MUDANZA', estado: 'PENDIENTE', historialEdiciones: [], ...extra });
const ajeno = { tecnico: 'OTRO' };
const cobro = (extra = {}) => ({ ticketId: 'cb1', codigo: 'X', nombre: 'n', cedula: '1', telefono: '1', tecnico: 'OTRO', tipoTrabajo: 'MUDANZA', tipoVisita: '', falla: '', esInstalacion: false, monto: 10, moneda: 'USD', estado: 'PENDIENTE', montoCambio: null, anulado: false, creadoEn: 1, creadoPor: 'o', cargadoPor: '', cargadoEn: 0, actualizadoEn: 1, historial: [{ en: 1 }], ...extra });

const SEMILLA = {
  'users/victima': { role: 'USUARIO', username: 'victima', disabled: false },
  'technicians/t1': { name: 'OTRO', activo: false },
  'technicianLog/l1': { tecnico: 'OTRO' },
  'actividadTecnicos/OTRO': { tecnico: 'OTRO' },
  'tickets/neutra': orden(),
  'tickets/borrable': orden(),
  'tickets/venta-propia': orden({ tipoTrabajo: 'INSTALACIÓN', promotoraClave: 'propia' }),
  'tickets/venta-ajena': orden({ tipoTrabajo: 'INSTALACIÓN', promotoraClave: 'ajena' }),
  'tickets/los-ajena': orden({ tipoTrabajo: 'AVERÍA', falla: 'LOS', promotoraClave: 'ajena' }),
  'tickets/inst-final': orden({ tipoTrabajo: 'INSTALACIÓN', estado: 'FINALIZADO', promotoraClave: 'ajena' }),
  // Una orden finalizada a la que le falta su cobro: lo que Administración completa desde su pantalla.
  'tickets/falta-cobro': orden({ estado: 'FINALIZADO', tecnico: 'NADIE' }),
  // El contador que numera las órdenes (lo suben ADMIN y USUARIO al crear o asignar).
  'counters/c1': { ultimo: 5, actualizadoEn: 1 },
  'planes/p1': { nombre: 'P1' },
  'planes/plan-venta': { nombre: 'Plan' },
  'bloqueosOrden/b0': { por: 'otro', venceEn: 0 },
  'registroVnTa/r1': { creadoPor: 'otro', pagoId: '' },
  'reports/c1': { tipoReporte: 'OTRO' },
  'reports/cierre1': { tipoReporte: 'CIERRE' },
  'infraAnotadas/2026-12': { marcas: {} },
  'historialInstalaciones/h-propia': { promotoraClave: 'propia' },
  'historialInstalaciones/h-ajena': { promotoraClave: 'ajena' },
  'estadisticasMensuales/2026-11': {},
  'estaciones/e1': { usuario: 'otro' },
  'estadoFirestore/actual': {},
  'telecomEnvios/t1': { estado: 'ENVIADA' },
  'tarifasPago/actual': {},
  'avisosOrdenPagada/a1': {},
  'tiposMudanza/m1': {},
  'pagosTecnicos/pg1': ajeno,
  'revisionPagos/rv1': { pagoId: '' },
  'revisionPagos/borrable': { pagoId: '' },
  'ajustesTecnicos/aj1': { ...ajeno, aplicado: 0 },
  'adelantosTecnicos/ad1': ajeno,
  'pagosAdicionales/pa1': ajeno,
  'descuentosTecnicos/de1': ajeno,
  'ordenesPagadas/op1': {},
  'cobrosClientes/cb1': ajeno,
  'pagosOrdenes/mudanza': { ...ajeno, tipoTrabajo: 'MUDANZA', tipoVisita: '' },
  'pagosOrdenes/instalacion': { ...ajeno, tipoTrabajo: 'INSTALACIÓN', tipoVisita: '' },
  'referenciasPago/ref1': {},
  'referenciasPago/borrable': {},
  'cajaRecibos/cr1': {},
  'cajaRecibos/borrable': {},
  'recibosAlmacen/ra1': {},
  'recibosAlmacen/borrable': {},
  'ubicaciones/OTRO': {},
  'ultimaUbicacion/OTRO': {},
  'solicitudesUbicacion/OTRO': {},
  'config/otra': {},
  'config/cierreAutomatico': { cierreManualFecha: '' },
  'config/turnoInstalaciones': { turnoActualIndex: 0 },
};

const sembrar = async (rutas) => activo.withSecurityRulesDisabled(async (ctx) => {
  for (const ruta of rutas) {
    const [col, id] = ruta.split('/');
    await base(ctx).collection(col).doc(id).set(SEMILLA[ruta]);
  }
});
const borrar = async (col, id) => activo.withSecurityRulesDisabled(async (ctx) => base(ctx).collection(col).doc(id).delete());

// Lo propio del técnico y un cobro por cada rama de la regla que lo actualiza.
const pagoCopiado = (por) => ({ tipo: 'DESPUES', pago: null, nota: 'x', compartidoCon: null, monedaDistinta: false, diferencia: false, registradoPor: por, registradoEn: 1 });
const COBROS_DE_RAMA = ['rama-tecnico', 'rama-copia', 'rama-carga', 'rama-correccion', 'rama-oficina', 'rama-ajeno'];
if (reglasAnteriores) {
  SEMILLA['tickets/propia'] = orden({ tecnico: 'PROPIO' });
  SEMILLA['pagosTecnicos/pg-propio'] = { tecnico: 'PROPIO' };
  SEMILLA['config/propia'] = {};
  for (const id of COBROS_DE_RAMA) {
    SEMILLA[`cobrosClientes/${id}`] = cobro({ ticketId: id, tecnico: 'PROPIO', ...(id === 'rama-correccion' && { pagoCliente: pagoCopiado('antes') }) });
    SEMILLA[`pagosOrdenes/${id}`] = { tecnico: 'PROPIO', tipoTrabajo: 'MUDANZA', tipoVisita: '', registradoEn: 1, pago: null };
  }
}
for (const entorno of [testEnv, entornoAnterior].filter(Boolean)) {
  activo = entorno;
  await entorno.clearFirestore();
  await sembrar(Object.keys(SEMILLA));
  await entorno.withSecurityRulesDisabled(async (ctx) => {
    for (const { uid, sinPerfil, sinRol, ...datos } of perfiles) if (!sinPerfil) await base(ctx).collection('users').doc(uid).set(datos);
  });
}

const doc = (ctx, ruta) => { const [col, id] = ruta.split('/'); return base(ctx).collection(col).doc(id); };

// --- Los testigos. `esperado(p)`: lo que dice el catálogo. `op(ctx, p)`: la operación. `restaura`: documentos que hay que reponer si la operación pasó. ---
const alguno = (...ids) => (p) => ids.some((id) => puede(p, id));
// Lectura: además de los suyos, la pasa quien puede leer todo (ADMIN_LECTURA).
const lectura = (ruta, ids, extra = () => false) => ({ nombre: `lee ${ruta}`, esperado: (p) => alguno(...ids, 'datos.leerTodo')(p) || extra(p), op: (ctx) => doc(ctx, ruta).get() });
const soloLectura = (ruta, ids) => ({ nombre: `lee ${ruta}`, esperado: alguno(...ids), op: (ctx) => doc(ctx, ruta).get() });
const borra = (ruta, ids) => ({ nombre: `borra ${ruta}`, esperado: alguno(...ids), op: (ctx) => doc(ctx, ruta).delete(), restaura: [ruta] });
let serie = 0;
const crea = (nombre, col, ids, datos) => {
  const t = { nombre, esperado: alguno(...ids) };
  t.op = (ctx, p) => { serie += 1; t.id = `nuevo-${serie}`; return doc(ctx, `${col}/${t.id}`).set(datos(p, t.id)); };
  t.limpia = () => borrar(col, t.id);
  return t;
};
const escribe = (nombre, ruta, ids, op) => ({ nombre, esperado: alguno(...ids), op, restaura: SEMILLA[ruta] ? [ruta] : undefined });

const testigos = [
  lectura('users/victima', ['usuarios.gestionar']),
  lectura('technicians/t1', ['tecnicos.ver']),
  lectura('technicianLog/l1', ['tecnicos.bitacora']),
  lectura('actividadTecnicos/OTRO', ['tecnicos.gestionar']),
  lectura('tickets/neutra', ['ordenes.verTodas']),
  lectura('tickets/venta-propia', ['ordenes.verTodas', 'ventas.verTodas', 'ventas.ver']),
  lectura('tickets/venta-ajena', ['ordenes.verTodas', 'ventas.verTodas']),
  lectura('tickets/los-ajena', ['ordenes.verTodas', 'ventas.verTodas']),
  lectura('tickets/inst-final', ['ordenes.verTodas', 'ventas.verTodas', 'infra.operar']),
  lectura('planes/p1', ['planes.ver']),
  lectura('bloqueosOrden/b0', ['ordenes.editar']),
  lectura('registroVnTa/r1', ['registro.ver']),
  lectura('reports/c1', ['cierres.ver']),
  lectura('reports/cierre1', ['cierres.ver', 'infra.operar']),
  lectura('infraAnotadas/2026-12', ['infra.operar']),
  lectura('historialInstalaciones/h-propia', ['cierres.ejecutar', 'ventas.verTodas', 'ventas.ver']),
  lectura('historialInstalaciones/h-ajena', ['cierres.ejecutar', 'ventas.verTodas']),
  lectura('estadisticasMensuales/2026-11', ['cierres.ejecutar', 'ventas.verTodas']),
  soloLectura('estaciones/e1', ['estaciones.ver']),
  soloLectura('estadoFirestore/actual', ['estaciones.ver']),
  lectura('telecomEnvios/t1', ['inventario.gestionar']),
  lectura('tarifasPago/actual', ['finanzas.gestionar']),
  lectura('avisosOrdenPagada/a1', ['finanzas.gestionar']),
  lectura('tiposMudanza/m1', ['finanzas.gestionar']),
  lectura('pagosTecnicos/pg1', ['finanzas.gestionar']),
  lectura('revisionPagos/rv1', ['finanzas.gestionar', 'infra.historial']),
  lectura('ajustesTecnicos/aj1', ['finanzas.gestionar']),
  lectura('adelantosTecnicos/ad1', ['finanzas.gestionar']),
  lectura('pagosAdicionales/pa1', ['finanzas.gestionar']),
  lectura('descuentosTecnicos/de1', ['finanzas.gestionar']),
  lectura('ordenesPagadas/op1', ['finanzas.gestionar']),
  lectura('cobrosClientes/cb1', ['cobros.ver', 'infra.historial']),
  lectura('pagosOrdenes/mudanza', ['pagosCliente.ver', 'infra.historial']),
  lectura('pagosOrdenes/instalacion', ['pagosCliente.ver', 'infra.historial', 'finanzas.gestionar']),
  // Un técnico puede comprobar referencias por ser técnico (tipo de cuenta), no por un permiso.
  lectura('referenciasPago/ref1', ['pagosCliente.consultarReferencia'], (p) => p.role === 'TECNICO'),
  { nombre: 'lista referenciasPago', esperado: alguno('cobros.administrar', 'datos.leerTodo'), op: (ctx) => base(ctx).collection('referenciasPago').limit(1).get() },
  lectura('cajaRecibos/cr1', ['caja.recibir']),
  lectura('recibosAlmacen/ra1', ['almacen.recibir']),
  lectura('ubicaciones/OTRO', ['ubicacion.ver']),
  lectura('ultimaUbicacion/OTRO', ['ubicacion.ver']),
  lectura('solicitudesUbicacion/OTRO', ['ubicacion.ver']),
  { nombre: 'lee config/otra (toda cuenta activa)', esperado: () => true, op: (ctx) => doc(ctx, 'config/otra').get() },

  escribe('cambia un usuario', 'users/victima', ['usuarios.gestionar'], (ctx) => doc(ctx, 'users/victima').update({ nombre: 'x' })),
  borra('users/victima', ['usuarios.gestionar']),
  escribe('activa un técnico', 'technicians/t1', ['tecnicos.activar'], (ctx, p) => doc(ctx, 'technicians/t1').update({ activo: true, activoUpdatedBy: p.username, activoUpdatedByRole: p.role ?? '', activoUpdatedAt: AHORA })),
  borra('technicians/t1', ['tecnicos.gestionar']),
  { nombre: 'cambia el nombre en el inventario de un técnico', esperado: (p) => puede(p, 'tecnicos.gestionar') && puede(p, 'inventario.vincular'), op: (ctx) => doc(ctx, 'technicians/t1').update({ tecnicoInventario: 'x' }), restaura: ['technicians/t1'] },
  borra('actividadTecnicos/OTRO', ['tecnicos.gestionar']),
  crea('crea una orden', 'tickets', ['ordenes.crear'], () => orden()),
  crea('carga una venta', 'tickets', ['ordenes.crear', 'ventas.crear'], (p) => ({ tipoTrabajo: 'INSTALACIÓN', estado: 'PENDIENTE', codigo: 'IN', tecnico: '', creado: p.username, promotoraClave: 'propia', planId: 'plan-venta', planNombre: 'Plan', costoInstalacion: 10, costoMoneda: 'USD', ventaPromotora: true, historialEdiciones: [] })),
  escribe('edita una orden', 'tickets/neutra', ['ordenes.editar'], (ctx) => doc(ctx, 'tickets/neutra').update({ observacion: 'x' })),
  borra('tickets/borrable', ['cierres.ejecutar']),
  borra('planes/p1', ['planes.editar']),
  { nombre: 'bloquea una orden', esperado: alguno('ordenes.editar'), op: (ctx, p) => doc(ctx, `bloqueosOrden/t__${p.username}`).set({ ticketId: 't', por: p.username, nombre: 'n', desde: AHORA, venceEn: AHORA + 60000 }), limpiaDe: (p) => borrar('bloqueosOrden', `t__${p.username}`) },
  crea('anota en el registro VN/TA', 'registroVnTa', ['registro.editar'], (p) => ({ codigo: 'VAN01', trabajo: 'VN', tecnico: 't', fecha: '2026-12-01', observacion: '', operador: 'o', creadoPor: p.username, creadoEn: AHORA, actualizadoEn: AHORA })),
  borra('registroVnTa/r1', ['registro.borrarCualquiera']),
  crea('guarda un cierre', 'reports', ['cierres.ejecutar'], () => ({ tipoReporte: 'CIERRE' })),
  borra('reports/c1', ['cierres.ejecutar']),
  crea('guarda historial de instalaciones', 'historialInstalaciones', ['cierres.ejecutar'], () => ({ promotoraClave: 'x' })),
  { nombre: 'escribe estadísticas del mes', esperado: alguno('cierres.ejecutar'), op: (ctx) => doc(ctx, 'estadisticasMensuales/2026-12').set({ instalacionesFinalizadas: 1 }), limpiaDe: () => borrar('estadisticasMensuales', '2026-12') },
  escribe('marca instalaciones como anotadas', 'infraAnotadas/2026-12', ['infra.operar'], (ctx) => doc(ctx, 'infraAnotadas/2026-12').set({ marcas: { a: true } })),
  borra('estaciones/e1', ['estaciones.ver']),
  { nombre: 'encola un envío al inventario', esperado: alguno('ordenes.editar'), op: (ctx) => doc(ctx, 'telecomEnvios/cola').set({ ticketId: 'cola', estado: 'PENDIENTE', intentos: 0 }), limpiaDe: () => borrar('telecomEnvios', 'cola') },
  escribe('guarda tarifas', 'tarifasPago/actual', ['finanzas.gestionar'], (ctx, p) => doc(ctx, 'tarifasPago/actual').set({ INSTALACION: 1, AVERIA: 1, por: p.username, en: AHORA })),
  escribe('clasifica una mudanza', 'tiposMudanza/m1', ['finanzas.gestionar'], (ctx, p) => doc(ctx, 'tiposMudanza/m1').set({ tipo: 'INTERNA', por: p.username, en: AHORA })),
  { nombre: 'guarda las tasas del dólar', esperado: alguno('finanzas.gestionar', 'config.editar'), op: (ctx) => doc(ctx, 'config/tasasDolar').set({ dias: {}, actualizadoEn: AHORA, actualizadoPor: 'x' }), limpiaDe: () => borrar('config', 'tasasDolar') },
  escribe('cambia la configuración', 'config/otra', ['config.editar'], (ctx) => doc(ctx, 'config/otra').set({ a: 1 })),
  escribe('anota el cierre manual', 'config/cierreAutomatico', ['config.editar', 'cierres.ejecutar'], (ctx) => doc(ctx, 'config/cierreAutomatico').update({ cierreManualFecha: '2026-12-01' })),
  escribe('avanza el turno de instalaciones', 'config/turnoInstalaciones', ['config.editar', 'ordenes.editar'], (ctx) => doc(ctx, 'config/turnoInstalaciones').update({ turnoActualIndex: 1 })),
  { nombre: 'guarda la marca de Caja', esperado: alguno('config.editar', 'caja.recibir'), op: (ctx, p) => doc(ctx, 'config/caja').set({ desde: 1, por: p.username, en: AHORA }), limpiaDe: () => borrar('config', 'caja') },
  borra('revisionPagos/borrable', ['revision.aprobar']),
  borra('ajustesTecnicos/aj1', ['revision.aprobar']),
  { nombre: 'genera un cobro desde la oficina', esperado: alguno('cobros.registrar'), op: (ctx, p) => doc(ctx, 'cobrosClientes/gen').set(cobro({ ticketId: 'gen', creadoPor: p.username })), limpiaDe: () => borrar('cobrosClientes', 'gen') },
  // El cobro que falta de una orden finalizada lo crean la oficina (cobros.registrar) y Administración (cobros.completarPago, solo si la orden está finalizada y es del mismo técnico).
  { nombre: 'completa el cobro que falta de una orden finalizada', esperado: alguno('cobros.registrar', 'cobros.completarPago'), op: (ctx, p) => doc(ctx, 'cobrosClientes/falta-cobro').set(cobro({ ticketId: 'falta-cobro', tecnico: 'NADIE', creadoPor: p.username })), limpiaDe: () => borrar('cobrosClientes', 'falta-cobro') },
  // El pago "paga después" de una orden, a nombre del técnico: lo registra el administrador (pagosCliente.registrarPorTecnico). El técnico registra el suyo sin esa marca y por su cuenta, no por un permiso.
  crea('registra el pago de una orden a nombre del técnico', 'pagosOrdenes', ['pagosCliente.registrarPorTecnico'], (p, id) => armarPagoPendiente(
    { id, codigo: 'X1', nombre: 'Cliente', cedula: '12345678', telefono: '0414-1234567', tipoTrabajo: 'AVERÍA', falla: 'LOS', tipoVisita: '', tecnico: 'OTRO', estado: 'FINALIZADO' },
    { nota: 'El técnico no está' }, { por: p.username, ahora: AHORA, aNombreDelTecnico: true })),
  // Numerar las órdenes y avisar a Finanzas de una orden pagada que cambió son parte de ordenes.editar (ver su descripción en el catálogo).
  { nombre: 'todos: leen el contador de órdenes', esperado: () => true, op: (ctx) => doc(ctx, 'counters/c1').get() },
  { nombre: 'numera una orden (crea el contador)', esperado: alguno('ordenes.editar'), op: (ctx) => doc(ctx, 'counters/nuevo').set({ ultimo: 1, actualizadoEn: AHORA }), limpiaDe: () => borrar('counters', 'nuevo') },
  escribe('numera una orden (sube el contador)', 'counters/c1', ['ordenes.editar'], (ctx) => doc(ctx, 'counters/c1').update({ ultimo: 6, actualizadoEn: AHORA })),
  { nombre: 'avisa a Finanzas que cambió una orden pagada', esperado: alguno('ordenes.editar'), op: (ctx, p) => doc(ctx, 'avisosOrdenPagada/nuevo').set({ ticketId: 't1', clave: 'c1', codigo: 'X1', tecnico: 'OTRO', tipo: 'CANCELADA', antes: 'a', despues: 'b', por: p.username, en: AHORA, resuelto: false }), limpiaDe: () => borrar('avisosOrdenPagada', 'nuevo') },
  borra('referenciasPago/borrable', ['cobros.administrar']),
  borra('cajaRecibos/borrable', ['caja.anular']),
  borra('recibosAlmacen/borrable', ['almacen.anular']),
  borra('solicitudesUbicacion/OTRO', ['ubicacion.ver']),
];

const ramas = [];
if (reglasAnteriores) {
  const conHistorial = (cambios) => (ctx, p, id) => doc(ctx, `cobrosClientes/${id}`).update({ ...cambios(p), actualizadoEn: 2, historial: [{ en: 1 }, { en: 2 }] });
  const rama = (nombre, id, op) => { const t = { nombre, esperado: () => false, op: (ctx, p) => op(ctx, p, id), restaura: [`cobrosClientes/${id}`] }; testigos.push(t); if (id !== 'rama-ajeno') ramas.push(t); };
  rama('cobro: el técnico copia su pago', 'rama-tecnico', (ctx, p, id) => doc(ctx, `cobrosClientes/${id}`).update({ pagoCliente: pagoCopiado(p.username) }));
  rama('cobro: copiar el pago que faltaba, con historial', 'rama-copia', conHistorial((p) => ({ pagoCliente: pagoCopiado(p.username) })));
  rama('cobro: marcarlo cargado', 'rama-carga', conHistorial((p) => ({ estado: 'CARGADO', cargadoPor: p.username, cargadoEn: 2 })));
  rama('cobro: corregir el pago que ya tenía', 'rama-correccion', conHistorial((p) => ({ pagoCliente: pagoCopiado(p.username) })));
  rama('cobro: ajustar el monto desde la oficina', 'rama-oficina', conHistorial(() => ({ monto: 20 })));
  rama('cobro: cambiar el técnico (nadie puede)', 'rama-ajeno', conHistorial(() => ({ tecnico: 'OTRO' })));
  testigos.push(
    { nombre: 'técnico: lee su orden', esperado: () => false, op: (ctx) => doc(ctx, 'tickets/propia').get() },
    { nombre: 'técnico: lee su pago', esperado: () => false, op: (ctx) => doc(ctx, 'pagosTecnicos/pg-propio').get() },
    { nombre: 'técnico: lee el pago de su orden', esperado: () => false, op: (ctx) => doc(ctx, 'pagosOrdenes/rama-carga').get() },
    { nombre: 'técnico: anota en su orden', esperado: () => false, op: (ctx) => doc(ctx, 'tickets/propia').update({ observacionTecnico: 'x' }), restaura: ['tickets/propia'] },
    { nombre: 'todos: leen su propio perfil', esperado: () => false, op: (ctx, p) => doc(ctx, `users/${p.uid}`).get() },
    { nombre: 'todos: leen la configuración', esperado: () => false, op: (ctx) => doc(ctx, 'config/propia').get() },
    { nombre: 'todos: guardan su token de avisos', esperado: () => false, op: (ctx, p) => doc(ctx, `users/${p.uid}`).update({ fcmTokens: ['t'] }) },
  );
}

const pasa = async (op) => {
  try { await op(); return true; } catch (e) {
    if (e?.code === 'permission-denied' || /PERMISSION_DENIED|permission|false for/i.test(String(e?.message))) return false;
    throw e;
  }
};

const fallos = new Map();
let comprobaciones = 0;
const permitidas = new Map();
// Si cada testigo pasa o no para un perfil. Las que solo leen van a la vez; las que escriben, de una en una: comparten documentos y hay que reponerlos.
async function correr(entorno, p) {
  activo = entorno;
  const ctx = entorno.authenticatedContext(p.uid, horasDe.has(p.uid) ? { auth_time: Math.floor(Date.now() / 1000) - horasDe.get(p.uid) * 3600 } : undefined);
  const cambia = (t) => Boolean(t.restaura || t.limpia || t.limpiaDe);
  const resultado = new Map();
  await Promise.all(testigos.filter((t) => !cambia(t)).map(async (t) => resultado.set(t, await pasa(() => t.op(ctx, p)))));
  for (const t of testigos.filter(cambia)) {
    const real = await pasa(() => t.op(ctx, p));
    if (real) {
      if (t.restaura) await sembrar(t.restaura);
      if (t.limpia) await t.limpia();
      if (t.limpiaDe) await t.limpiaDe(p);
    }
    resultado.set(t, real);
  }
  return resultado;
}
const describir = (p) => `${p.sinPerfil ? 'sin perfil' : p.sinRol ? 'sin rol' : p.role}[${NOMBRES_CASILLAS.filter((c) => p[c]).join(',') || 'sin casillas'}]${p.username === 'lfernandez' ? ' lfernandez' : ''}${horasDe.has(p.uid) ? ` sesión ${horasDe.get(p.uid)} h${p.disabled === true ? ' deshabilitada' : p.disabled === undefined ? ' sin campo disabled' : ''}` : ''}`;
for (const [n, p] of perfiles.entries()) {
  const antes = reglasAnteriores ? await correr(entornoAnterior, p) : null;
  const ahora = await correr(testEnv, p);
  for (const t of testigos) {
    const real = ahora.get(t);
    const esperado = antes ? antes.get(t) : t.esperado(p);
    comprobaciones += 1;
    if (real) permitidas.set(t, (permitidas.get(t) || 0) + 1);
    if (real === esperado) continue;
    const clave = antes
      ? `${t.nombre} | las reglas nuevas ${real ? 'DEJAN lo que las anteriores negaban' : 'NIEGAN lo que las anteriores dejaban'}`
      : `${t.nombre} | las reglas ${real ? 'DEJAN' : 'NIEGAN'} y el catálogo dice lo contrario`;
    const lista = fallos.get(clave) || [];
    lista.push(describir(p));
    fallos.set(clave, lista);
  }
  if ((n + 1) % 60 === 0) console.log(`  ${n + 1}/${perfiles.length} perfiles`);
}
await entornoAnterior?.cleanup();
// Cada rama de los cobros tiene que haber dejado pasar a alguien: comparar "negado con negado" no probaría nada.
for (const t of ramas) {
  if (!permitidas.get(t)) fallos.set(`${t.nombre} | no la pasó ningún perfil: la prueba no está probando esa rama`, ['-']);
  else console.log(`  ${t.nombre}: la pasan ${permitidas.get(t)} perfiles`);
}
await testEnv.cleanup();

for (const [clave, lista] of fallos) console.log(`FAIL  ${clave} (${lista.length} perfiles; p. ej. ${lista.slice(0, 4).join(' · ')})`);
if (fallos.size) { console.log(`\n${fallos.size} diferencia(s) ${reglasAnteriores ? 'entre las reglas anteriores y las nuevas' : 'entre las reglas y el catálogo'}`); process.exit(1); }
console.log(`PASS  ${reglasAnteriores ? 'las reglas anteriores y las nuevas deciden igual' : 'catálogo y reglas coinciden'}: ${perfiles.length} perfiles × ${testigos.length} operaciones = ${comprobaciones} comprobaciones (${[...permitidas.values()].reduce((a, b) => a + b, 0)} permitidas)`);
process.exit(0);
