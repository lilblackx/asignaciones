// Prueba de equivalencia del catálogo de permisos (src/utils/permisos.js) contra las REGLAS REALES: para cada combinación de rol, casillas y usuario, cada operación "testigo" debe pasar en el emulador
// exactamente cuando el catálogo dice que ese perfil puede. Si una regla y el catálogo no coinciden, alguien ganaría o perdería una función al migrar.
// Necesita el emulador (`npm run emulators` en otra terminal). Usa un proyecto de prueba propio: no borra los datos sembrados en el proyecto de la app.
// Uso: `npm run test:permisosreglas` (o `npm run test:permisosreglas -- --completa`, unos 4 minutos).
// Con `--comparar=<reglas anteriores>` no mira el catálogo: corre cada operación contra esas reglas y contra firestore.rules y exige el MISMO resultado, con sesiones recientes y vencidas, cuentas
// deshabilitadas o incompletas, y las operaciones propias del técnico y de cada rama de los cobros. Es la prueba de que un cambio de las reglas no le quita ni le da nada a nadie.
// Por ejemplo: `git show HEAD:firestore.rules > antes.rules && node scripts/test-permisos-reglas.mjs --comparar=antes.rules`.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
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
      perfiles.push({ uid: `p${i}`, role, username: especial ? 'lfernandez' : bits === 0 && role === 'ADMIN' ? 'eurdaneta' : `u${i}`, disabled: false, tecnicoAsociado: 'PROPIO', promotoraClaves: ['propia'], ...marcadas });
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

// La sesión cerrada por el administrador (`sesionCerradaEn`): por cada rol, con todas las casillas, el inicio de sesión fue hace una hora. Con el cierre posterior no pasa NINGUNA
// operación (las de cada regla); con el cierre anterior, las mismas que dice el catálogo. Así una regla nueva que no revise el cierre sale aquí. Su propio perfil, que sí se lee, lo cubre test-rules.
if (!reglasAnteriores) {
  const todas = Object.fromEntries(NOMBRES_CASILLAS.map((c) => [c, true]));
  for (const role of ROLES) {
    for (const [cerrada, haceMs] of [[true, 60000], [false, 2 * 3600000]]) {
      const uid = `s${perfiles.length}`;
      horasDe.set(uid, 1);
      // El ADMIN, como el usuario con permisos propios, para que también pasen las reglas que van por nombre de usuario.
      perfiles.push({ uid, role, username: role === 'ADMIN' ? 'lfernandez' : uid, disabled: false, tecnicoAsociado: 'PROPIO', promotoraClaves: ['propia'], ...todas, sesionCerradaEn: Date.now() - haceMs, sesionCerrada: cerrada });
    }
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
  'tickets/con-historial': orden({ historialEdiciones: [{ en: 1 }] }),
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
  'asignacionesAutomaticas/as1': { tecnico: 'OTRO', por: 'o', en: 1 },
  'asignacionesAutomaticas/borrable': {},
  'auditoria/au1': {},
  'cajaCanceladas/cc1': {},
  'tickets/cancelada': { codigo: 'X1', tecnico: 'OTRO', tipoTrabajo: 'MUDANZA', estado: 'CANCELADO', historialEdiciones: [] },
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

// Para las escrituras que antes no tenían testigo: documentos válidos a los que se les cambia algo, y los de los técnicos (ubicación, actividad) con el nombre del perfil de prueba (PROPIO).
const EN_UN_DIA = Date.now() + 24 * 3600 * 1000;
const ordenDePago = (id) => ({ id, codigo: 'X1', nombre: 'Cliente', cedula: '12345678', telefono: '0414-1234567', tipoTrabajo: 'AVERÍA', falla: 'LOS', tipoVisita: '', tecnico: 'OTRO', estado: 'FINALIZADO' });
Object.assign(SEMILLA, {
  'actividadTecnicos/PROPIO': { tecnico: 'PROPIO', en: 1, uid: 'x' },
  'registroVnTa/r2': { codigo: 'VAN01', trabajo: 'VN', tecnico: 't', fecha: '2026-12-01', observacion: '', operador: 'o', creadoPor: 'otro', creadoEn: 1, actualizadoEn: 1 },
  'historialInstalaciones/h-edita': { promotoraClave: 'x' },
  'historialInstalaciones/h-borra': { promotoraClave: 'x' },
  'telecomEnvios/alerta': { ticketId: 'alerta', estado: 'ERROR', intentos: 1 },
  'avisosOrdenPagada/av2': { ticketId: 't1', resuelto: false },
  'adelantosTecnicos/ad2': { tecnico: 'OTRO', monto: 5, aplicado: 0, anulado: false },
  'pagosAdicionales/pa2': { tecnico: 'OTRO', monto: 5, aplicado: 0, anulado: false },
  'descuentosTecnicos/de2': { tecnico: 'OTRO', monto: 5, aplicado: 0, anulado: false },
  // Un pago se crea con sus órdenes y lo que descuenta (adelantos, ajustes, descuentos y adicionales) en el mismo lote: lo que ese lote toca.
  'revisionPagos/rvP': { estado: 'APROBADA', pendientePago: true, pagoId: '' },
  'adelantosTecnicos/ad3': { tecnico: 'OTRO', monto: 5, aplicado: 0, anulado: false },
  'ajustesTecnicos/aj3': { tecnico: 'OTRO', monto: 5, aplicado: 0 },
  'pagosAdicionales/pa3': { tecnico: 'OTRO', monto: 5, aplicado: 0, anulado: false },
  'descuentosTecnicos/de3': { tecnico: 'OTRO', monto: 5, aplicado: 0, anulado: false },
  // Y al anularlo, lo contrario: un pago vigente con sus órdenes y lo que ya había descontado.
  'pagosTecnicos/pgA': { tecnico: 'OTRO' },
  'ordenesPagadas/oA': { pagoId: 'pgA' },
  'revisionPagos/rvA': { estado: 'APROBADA', pendientePago: false, pagoId: 'pgA' },
  'adelantosTecnicos/ad4': { tecnico: 'OTRO', monto: 5, aplicado: 2, anulado: false, pagoId: 'pgA' },
  'ajustesTecnicos/aj4': { tecnico: 'OTRO', monto: 5, aplicado: 2, pagoId: 'pgA' },
  'pagosAdicionales/pa4': { tecnico: 'OTRO', monto: 5, aplicado: 2, anulado: false, pagoId: 'pgA' },
  'descuentosTecnicos/de4': { tecnico: 'OTRO', monto: 5, aplicado: 2, anulado: false, pagoId: 'pgA' },
  'pagosOrdenes/corrige': armarPagoPendiente(ordenDePago('corrige'), { nota: 'x' }, { por: 'o', ahora: 1 }),
  'pagosOrdenes/caja1': {},
  'pagosOrdenes/cr2': {},
  'pagosOrdenes/ref-pago': { tecnico: 'PROPIO', referenciaClave: 'ref_nueva' },
  'cajaRecibos/cr2': { ticketId: 'cr2', codigo: 'X', tecnico: 't', esperadoUsd: 10, esperadoBs: 0, recibidoUsd: 10, recibidoBs: 0, diferencia: false, motivo: '', por: 'o', en: 1, historial: [{ en: 1 }] },
  'recibosAlmacen/ra2': { ticketId: 'ra2', codigo: 'X', tecnico: 't', tipoEquipo: 'MR', diferencia: false, motivo: '', por: 'o', en: 1, historial: [{ en: 1 }] },
  'config/funciones': { ubicacionActiva: true },
  'solicitudesUbicacion/PROPIO': { pedidaPor: 'x', pedidaEn: 1000, venceEn: EN_UN_DIA, detenidaEn: 0 },
  'ubicaciones/PROPIO': {},
  'ultimaUbicacion/PROPIO': {},
});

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
// El cobro cuyo pago corrige el ADMIN o ADMINISTRACION (con ya un pago copiado).
SEMILLA['cobrosClientes/corrige'] = cobro({ ticketId: 'corrige', tecnico: 'OTRO', pagoCliente: pagoCopiado('antes') });
for (const entorno of [testEnv, entornoAnterior].filter(Boolean)) {
  activo = entorno;
  await entorno.clearFirestore();
  await sembrar(Object.keys(SEMILLA));
  await entorno.withSecurityRulesDisabled(async (ctx) => {
    for (const { uid, sinPerfil, sinRol, sesionCerrada, ...datos } of perfiles) if (!sinPerfil) await base(ctx).collection('users').doc(uid).set(datos);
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
const crea = (nombre, col, ids, datos, { ademas = () => false, id = (n) => `nuevo-${n}` } = {}) => {
  const t = { nombre, esperado: (p) => alguno(...ids)(p) || Boolean(ademas(p)) };
  t.op = (ctx, p) => { serie += 1; t.id = id(serie); return doc(ctx, `${col}/${t.id}`).set(datos(p, t.id)); };
  t.limpia = () => borrar(col, t.id);
  return t;
};
const escribe = (nombre, ruta, ids, op) => ({ nombre, esperado: alguno(...ids), op, restaura: SEMILLA[ruta] ? [ruta] : undefined });

// Las escrituras de las reglas que no tenían testigo (ver scripts de huecos): todas con el documento válido que pide cada regla. `esTecnico`: lo que solo hace el técnico, por su tipo de cuenta.
const esTecnico = (p) => p.role === 'TECNICO';
const horaDelServidor = () => firebase.firestore.FieldValue.serverTimestamp();
const ahoraMs = () => Date.now();
// Prepara un documento con las reglas apagadas, corre la operación y deja todo como estaba (pase o no).
const conDocumento = (ruta, datos, hacer, despues) => async (ctx, p) => {
  const [col, id] = ruta(p).split('/');
  await activo.withSecurityRulesDisabled(async (c) => base(c).collection(col).doc(id).set(datos(p)));
  try { return await hacer(ctx, p); } finally { await despues?.(p); await borrar(col, id); }
};
// Sin el documento: lo borra antes (las reglas apagadas), corre la operación (que lo crea) y lo repone.
const sinDocumento = (ruta, hacer) => async (ctx, p) => {
  const [col, id] = ruta.split('/');
  await borrar(col, id);
  try { return await hacer(ctx, p); } finally { await sembrar([ruta]); }
};
const reporteEstacion = (p, id, extra = {}) => ({
  estacionId: id, uid: p.uid, usuario: p.username, nombre: 'Demo', rol: p.role ?? 'X', equipo: { sistema: 'Windows', navegador: 'Edge', movil: false, pantalla: '1366x768', instalada: false },
  build: 'b1', abiertaEn: 1, ultimaSenal: 2, visible: true, conectada: true,
  ventana: { desde: 1, hasta: 2, lecturas: 10, porColeccion: { tickets: 8 }, escrituras: 1, escriturasPorColeccion: { estaciones: 1 }, rechazadas: 0, erroresEscucha: 0, errores: {}, suscripciones: 20, erroresApp: 0, automaticasIntentadas: 0, automaticasFallidas: 0 },
  total: { lecturas: 10, escrituras: 1, rechazadas: 0, erroresEscucha: 0, suscripciones: 20, erroresApp: 0, automaticasIntentadas: 0, automaticasFallidas: 0 },
  escuchadoresActivos: 20, ultimoError: '', cortacircuitos: false, automaticasPausadas: false, anomalia: '', reloj: horaDelServidor(), ...extra,
});
const revision = (p, extra = {}) => ({ estado: 'PENDIENTE', motivo: '', firma: 'f', dia: '2026-12-01', codigo: 'X', tecnico: 't', concepto: 'INSTALACION', tecnicoCorregido: '', conceptoCorregido: '', por: p.username, en: AHORA, historial: [], pendientePago: false, ...extra });
const ajuste = (p) => ({ tecnico: 'A', tipo: 'DESCUENTO', monto: 1, aplicado: 0, clave: 'c', codigo: 'X', de: 'A', a: 'B', por: p.username, creadoEn: AHORA, notificado: false });
const adelanto = (p) => ({ tecnico: 'T', monto: 5, aplicado: 0, forma: 'Zelle', banco: '', referencia: '', pagadoEn: AHORA, creadoEn: AHORA, nota: '', por: p.username, anulado: false, notificado: false });
const adicional = (p) => ({ tecnico: 'T', concepto: 'EXTRA', nombre: 'Extra', precio: 5, cantidad: 1, monto: 5, aplicado: 0, nota: '', por: p.username, creadoEn: AHORA, anulado: false, notificado: false });
const descuento = (p) => ({ tecnico: 'T', monto: 5, aplicado: 0, motivo: 'm', por: p.username, creadoEn: AHORA, anulado: false, notificado: false });
const anula = (p) => ({ anulado: true, anuladoPor: p.username, anuladoEn: AHORA });
const reciboCaja = (p, id, extra = {}) => ({ ticketId: id, codigo: 'X', tecnico: 't', esperadoUsd: 10, esperadoBs: 0, recibidoUsd: 10, recibidoBs: 0, diferencia: false, motivo: '', por: p.username, en: AHORA, historial: [{ en: 1 }], ...extra });
const reciboEquipo = (p, id, extra = {}) => ({ ticketId: id, codigo: 'X', tecnico: 't', tipoEquipo: 'MR', diferencia: false, motivo: '', por: p.username, en: AHORA, historial: [{ en: 1 }], ...extra });
const solicitudUbicacion = (p) => ({ pedidaPor: p.username, pedidaEn: ahoraMs(), venceEn: ahoraMs() + 1800000, detenidaEn: 0 });
const punto = { lat: 10.5, lng: -66.9, precision: 5 };
// Un lote como el de pagar o anular un pago en Finanzas: `escribir(lote, d)` con `d(ruta)` = la referencia del documento.
const lote = (nombre, ids, escribir, restaura, limpiaDe) => ({
  nombre, esperado: alguno(...ids),
  op: async (ctx, p) => { const b = ctx.firestore().batch(); escribir(b, (ruta) => doc(ctx, ruta), p); return b.commit(); },
  restaura, ...(limpiaDe && { limpiaDe }),
});

function testigosDeEscrituras() {
  const finanzas = ['finanzas.gestionar'];
  return [
    // --- Técnicos: su registro de activación y su actividad ---
    crea('anota la activación de un técnico', 'technicianLog', ['tecnicos.activar'], (p) => ({ tecnicoId: 't1', tecnico: 'PROPIO', activo: true, en: AHORA, dia: '2026-12-01', por: p.username, rol: p.role ?? '' }), { ademas: esTecnico }),
    { nombre: 'el técnico anota su actividad (crea y actualiza)', esperado: esTecnico, restaura: ['actividadTecnicos/PROPIO'],
      op: sinDocumento('actividadTecnicos/PROPIO', async (ctx, p) => { const r = doc(ctx, 'actividadTecnicos/PROPIO'); const datos = { tecnico: 'PROPIO', en: horaDelServidor(), uid: p.uid }; await r.set(datos); await r.set(datos); }) },

    // --- Planes ---
    crea('crea un plan', 'planes', ['planes.editar'], (p) => ({ nombre: 'Plan nuevo', actualizadoPor: p.username, actualizadoEn: AHORA })),
    escribe('cambia un plan', 'planes/plan-venta', ['planes.editar'], (ctx, p) => doc(ctx, 'planes/plan-venta').set({ nombre: 'Otro', actualizadoPor: p.username, actualizadoEn: AHORA })),

    // --- Aviso de "alguien revisa esta orden" ---
    { nombre: 'renueva su aviso de orden abierta', esperado: alguno('ordenes.editar'),
      op: conDocumento((p) => `bloqueosOrden/t__${p.username}`, (p) => ({ ticketId: 't', por: p.username, nombre: 'n', desde: 1, venceEn: ahoraMs() + 60000 }),
        (ctx, p) => doc(ctx, `bloqueosOrden/t__${p.username}`).set({ ticketId: 't', por: p.username, nombre: 'n', desde: ahoraMs(), venceEn: ahoraMs() + 120000 })) , limpiaDe: () => Promise.resolve() },
    { nombre: 'borra su aviso de orden abierta', esperado: alguno('ordenes.editar'),
      op: conDocumento((p) => `bloqueosOrden/t__${p.username}`, (p) => ({ ticketId: 't', por: p.username, nombre: 'n', desde: 1, venceEn: ahoraMs() + 60000 }),
        (ctx, p) => doc(ctx, `bloqueosOrden/t__${p.username}`).delete()), limpiaDe: () => Promise.resolve() },

    // --- Registro VN y TA ---
    escribe('corrige una fila del registro VN/TA', 'registroVnTa/r2', ['registro.editar'], (ctx) => doc(ctx, 'registroVnTa/r2').update({ observacion: 'x', actualizadoEn: AHORA })),
    escribe('marca una fila del registro VN/TA como pagada', 'registroVnTa/r2', finanzas, (ctx) => doc(ctx, 'registroVnTa/r2').update({ pagoId: 'pg1', pagadoEn: AHORA })),

    // --- Cierres, historial y estadísticas ---
    escribe('corrige un reporte guardado', 'reports/c1', ['cierres.ejecutar'], (ctx) => doc(ctx, 'reports/c1').update({ tipoReporte: 'OTRO', corregido: true })),
    escribe('corrige el historial de instalaciones', 'historialInstalaciones/h-edita', ['cierres.ejecutar'], (ctx) => doc(ctx, 'historialInstalaciones/h-edita').update({ promotoraClave: 'y' })),
    borra('historialInstalaciones/h-borra', ['cierres.ejecutar']),
    escribe('suma a las estadísticas del mes', 'estadisticasMensuales/2026-11', ['cierres.ejecutar'], (ctx) => doc(ctx, 'estadisticasMensuales/2026-11').update({ instalacionesFinalizadas: 1 })),

    // --- Estaciones: cualquier cuenta activa reporta la suya ---
    { nombre: 'reporta su estación (crea y la vuelve a reportar)', esperado: () => true, limpiaDe: (p) => borrar('estaciones', `est${p.uid}xxxxxxxxxx`),
      op: async (ctx, p) => { const id = `est${p.uid}xxxxxxxxxx`; const r = doc(ctx, `estaciones/${id}`); await r.set(reporteEstacion(p, id)); await r.set(reporteEstacion(p, id, { ultimaSenal: 3 })); } },

    // --- Inventario: descartar una alerta de envío ---
    escribe('descarta una alerta de envío al inventario', 'telecomEnvios/alerta', ['inventario.gestionar'], (ctx, p) => doc(ctx, 'telecomEnvios/alerta').update({ estado: 'DESCARTADO', actualizadoEn: AHORA, descartadoPor: p.username })),

    // --- Finanzas: avisos y pagos a técnicos ---
    escribe('marca resuelto un aviso de orden pagada', 'avisosOrdenPagada/av2', finanzas, (ctx, p) => doc(ctx, 'avisosOrdenPagada/av2').update({ resuelto: true, resueltoPor: p.username, resueltoEn: AHORA })),
    crea('crea un pago a un técnico', 'pagosTecnicos', finanzas, (p) => ({ tecnico: 'OTRO', desde: '2026-12-01', hasta: '2026-12-01', cantidades: {}, tarifas: {}, total: 10, cantidadOrdenes: 1, nota: '', por: p.username, creadoEn: AHORA, anulado: false })),
    escribe('anula un pago a un técnico', 'pagosTecnicos/pg1', finanzas, (ctx, p) => doc(ctx, 'pagosTecnicos/pg1').update(anula(p))),
    escribe('anula el pago de una sola orden', 'pagosTecnicos/pg1', finanzas, (ctx, p) => doc(ctx, 'pagosTecnicos/pg1').update({ ultimaOrdenAnulada: 'o1', anulacionesOrden: [{ id: 'o1', codigo: 'X', concepto: 'INSTALACION', monto: 5, motivo: 'm', por: p.username, en: AHORA }] })),

    // --- Revisión: aprobar, retener y excluir (solo el administrador) ---
    crea('revisa una orden (la crea)', 'revisionPagos', ['revision.aprobar'], (p) => revision(p)),
    escribe('revisa una orden (la corrige)', 'revisionPagos/rv1', ['revision.aprobar'], (ctx, p) => doc(ctx, 'revisionPagos/rv1').set(revision(p))),
    crea('crea un descuento o bono por cambio de técnico', 'ajustesTecnicos', ['revision.aprobar'], (p) => ajuste(p)),
    escribe('vuelve a guardar un descuento o bono sin aplicar', 'ajustesTecnicos/aj1', ['revision.aprobar'], (ctx, p) => doc(ctx, 'ajustesTecnicos/aj1').set(ajuste(p))),

    // --- Finanzas: adelantos, adicionales y descuentos ---
    crea('crea un adelanto', 'adelantosTecnicos', finanzas, (p) => adelanto(p)),
    escribe('anula un adelanto', 'adelantosTecnicos/ad2', finanzas, (ctx, p) => doc(ctx, 'adelantosTecnicos/ad2').update(anula(p))),
    crea('crea un pago adicional', 'pagosAdicionales', finanzas, (p) => adicional(p)),
    escribe('anula un pago adicional', 'pagosAdicionales/pa2', finanzas, (ctx, p) => doc(ctx, 'pagosAdicionales/pa2').update(anula(p))),
    crea('crea un descuento', 'descuentosTecnicos', finanzas, (p) => descuento(p)),
    escribe('anula un descuento', 'descuentosTecnicos/de2', finanzas, (ctx, p) => doc(ctx, 'descuentosTecnicos/de2').update(anula(p))),

    // --- Pagar y anular un pago: un lote con el pago, sus órdenes, la revisión y lo que se descuenta ---
    lote('paga a un técnico (el pago, sus órdenes, la revisión y los descuentos, en un lote)', finanzas, (b, d, p) => {
      b.set(d('pagosTecnicos/pgX'), { tecnico: 'OTRO', desde: '2026-12-01', hasta: '2026-12-01', cantidades: {}, tarifas: {}, total: 10, cantidadOrdenes: 1, nota: '', por: p.username, creadoEn: AHORA, anulado: false, adelantos: [{ id: 'a' }], ajustes: [{ id: 'a' }], descuentosManuales: [{ id: 'a' }], adicionales: [{ id: 'a' }] });
      b.set(d('ordenesPagadas/oX'), { pagoId: 'pgX', tecnico: 'OTRO', concepto: 'INSTALACION', monto: 1, dia: '2026-12-01', codigo: 'X' });
      b.update(d('revisionPagos/rvP'), { pendientePago: false, pagoId: 'pgX' });
      b.update(d('adelantosTecnicos/ad3'), { aplicado: 2, pagoId: 'pgX' });
      b.update(d('ajustesTecnicos/aj3'), { aplicado: 2, pagoId: 'pgX' });
      b.update(d('pagosAdicionales/pa3'), { aplicado: 2, pagoId: 'pgX' });
      b.update(d('descuentosTecnicos/de3'), { aplicado: 2, pagoId: 'pgX' });
    }, ['revisionPagos/rvP', 'adelantosTecnicos/ad3', 'ajustesTecnicos/aj3', 'pagosAdicionales/pa3', 'descuentosTecnicos/de3'],
    async () => { await borrar('pagosTecnicos', 'pgX'); await borrar('ordenesPagadas', 'oX'); }),
    lote('anula un pago entero (el pago, sus órdenes, la revisión y los descuentos, en un lote)', finanzas, (b, d, p) => {
      b.update(d('pagosTecnicos/pgA'), anula(p));
      b.delete(d('ordenesPagadas/oA'));
      b.update(d('revisionPagos/rvA'), { pendientePago: true, pagoId: '' });
      b.update(d('adelantosTecnicos/ad4'), { aplicado: 0 });
      b.update(d('ajustesTecnicos/aj4'), { aplicado: 0 });
      b.update(d('pagosAdicionales/pa4'), { aplicado: 0 });
      b.update(d('descuentosTecnicos/de4'), { aplicado: 0 });
    }, ['pagosTecnicos/pgA', 'ordenesPagadas/oA', 'revisionPagos/rvA', 'adelantosTecnicos/ad4', 'ajustesTecnicos/aj4', 'pagosAdicionales/pa4', 'descuentosTecnicos/de4']),

    // --- Administración: corregir el pago de una orden (el documento de pago, su copia en el cobro y su copia en la orden) ---
    escribe('corrige la copia del pago en el cobro', 'cobrosClientes/corrige', ['cobros.administrar'], (ctx, p) => doc(ctx, 'cobrosClientes/corrige').update({ pagoCliente: pagoCopiado(p.username), actualizadoEn: 2, historial: [{ en: 1 }, { en: 2 }] })),
    // La oficina (ADMIN y USUARIO) edita la orden entera; ADMINISTRACION solo la copia del pago y su historial.
    escribe('corrige la copia del pago en la orden', 'tickets/neutra', ['ordenes.editar', 'cobros.administrar'], (ctx, p) => doc(ctx, 'tickets/neutra').update({ pagoCliente: { tipo: 'PAGO', corregidoPor: p.username }, historialEdiciones: [{ en: 1 }] })),
    escribe('ADMINISTRACION no puede quitar el historial de una orden', 'tickets/con-historial', ['ordenes.editar'], (ctx) => doc(ctx, 'tickets/con-historial').update({ pagoCliente: { tipo: 'PAGO' }, historialEdiciones: [] })),
    escribe('corrige el pago de una orden', 'pagosOrdenes/corrige', ['cobros.administrar'], (ctx) => {
      const antes = SEMILLA['pagosOrdenes/corrige'];
      return doc(ctx, 'pagosOrdenes/corrige').set({ ...antes, notaAdministracion: 'x', actualizadoEn: AHORA + 1, historial: [...antes.historial, { ...antes.historial[0], en: AHORA + 1 }] });
    }),
    crea('reserva una referencia de pago', 'referenciasPago', ['cobros.administrar'], (p) => ({ ticketId: 'ref-pago', codigo: 'X', por: p.username, en: AHORA }), { ademas: esTecnico, id: () => 'ref_nueva' }),

    // --- Caja y Almacén ---
    { nombre: 'recibe el efectivo de una orden', esperado: alguno('caja.recibir'), op: (ctx, p) => doc(ctx, 'cajaRecibos/caja1').set(reciboCaja(p, 'caja1')), limpiaDe: () => borrar('cajaRecibos', 'caja1') },
    escribe('corrige una recepción de efectivo', 'cajaRecibos/cr2', ['caja.anular'], (ctx, p) => doc(ctx, 'cajaRecibos/cr2').set(reciboCaja(p, 'cr2', { recibidoUsd: 8, diferencia: true, motivo: 'faltó' }))),
    escribe('rehace una recepción cuyo efectivo cambió', 'cajaRecibos/cr2', ['caja.recibir'], (ctx, p) => doc(ctx, 'cajaRecibos/cr2').set(reciboCaja(p, 'cr2', { esperadoUsd: 12, recibidoUsd: 12 }))),
    { nombre: 'recibe un equipo', esperado: alguno('almacen.recibir'), op: (ctx, p) => doc(ctx, 'recibosAlmacen/ra-nuevo').set(reciboEquipo(p, 'ra-nuevo')), limpiaDe: () => borrar('recibosAlmacen', 'ra-nuevo') },
    escribe('corrige la recepción de un equipo', 'recibosAlmacen/ra2', ['almacen.anular'], (ctx, p) => doc(ctx, 'recibosAlmacen/ra2').set(reciboEquipo(p, 'ra2', { tipoEquipo: 'MTV' }))),

    // --- Ubicación de los técnicos ---
    { nombre: 'pide la ubicación de un técnico', esperado: alguno('ubicacion.ver'), op: (ctx, p) => doc(ctx, 'solicitudesUbicacion/NUEVO').set(solicitudUbicacion(p)), limpiaDe: () => borrar('solicitudesUbicacion', 'NUEVO') },
    escribe('renueva la solicitud de ubicación', 'solicitudesUbicacion/OTRO', ['ubicacion.ver'], (ctx, p) => doc(ctx, 'solicitudesUbicacion/OTRO').set(solicitudUbicacion(p))),
    { nombre: 'detiene la solicitud de ubicación (el administrador o el propio técnico)', esperado: (p) => puede(p, 'ubicacion.ver') || esTecnico(p), restaura: ['solicitudesUbicacion/PROPIO'],
      op: (ctx, p) => doc(ctx, 'solicitudesUbicacion/PROPIO').update({ detenidaEn: ahoraMs(), detenidaPor: p.username }) },
    { nombre: 'el técnico guarda su posición (crea y actualiza)', esperado: esTecnico, restaura: ['ubicaciones/PROPIO'],
      op: sinDocumento('ubicaciones/PROPIO', async (ctx) => { const r = doc(ctx, 'ubicaciones/PROPIO'); await r.set({ ...punto, en: ahoraMs(), solicitudEn: 1000 }); await r.set({ ...punto, en: ahoraMs(), solicitudEn: 1000 }); }) },
    { nombre: 'borra la posición de un técnico', esperado: (p) => puede(p, 'ubicacion.ver') || esTecnico(p), restaura: ['ubicaciones/PROPIO'], op: (ctx) => doc(ctx, 'ubicaciones/PROPIO').delete() },
    { nombre: 'el técnico guarda su último punto (crea y actualiza)', esperado: esTecnico, restaura: ['ultimaUbicacion/PROPIO'],
      op: sinDocumento('ultimaUbicacion/PROPIO', async (ctx) => { const r = doc(ctx, 'ultimaUbicacion/PROPIO'); await r.set({ ...punto, en: ahoraMs(), motivo: 'camino' }); await r.set({ ...punto, en: ahoraMs(), motivo: 'llegada' }); }) },
    { nombre: 'borra el último punto de un técnico', esperado: (p) => puede(p, 'ubicacion.ver') || esTecnico(p), restaura: ['ultimaUbicacion/PROPIO'], op: (ctx) => doc(ctx, 'ultimaUbicacion/PROPIO').delete() },

    // --- Configuración ---
    borra('config/otra', ['config.editar']),
    borra('config/turnoInstalaciones', ['config.editar']),
  ];
}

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
  // --- Lo agregado después: asignación automática, auditoría, Caja de canceladas y pagos adicionales de Infraestructura ---
  lectura('asignacionesAutomaticas/as1', ['ordenes.asignarAutomatico']),
  crea('reclama la asignación automática de una orden', 'asignacionesAutomaticas', ['ordenes.asignarAutomatico'], (p) => ({ tecnico: 'T', por: p.username, en: AHORA })),
  borra('asignacionesAutomaticas/borrable', ['ordenes.asignarAutomatico']),
  soloLectura('auditoria/au1', ['auditoria.ver']),
  lectura('cajaCanceladas/cc1', ['caja.recibir']),
  { nombre: 'marca para Caja una orden cancelada', esperado: alguno('ordenes.editar'), limpiaDe: () => borrar('cajaCanceladas', 'cancelada'),
    op: (ctx, p) => doc(ctx, 'cajaCanceladas/cancelada').set({ ticketId: 'cancelada', codigo: 'X1', tecnico: 'OTRO', por: p.username, en: AHORA }) },
  crea('agrega un pago adicional de Infraestructura', 'pagosAdicionales', ['infra.agregarPagos', 'finanzas.gestionar'], (p) => ({ ...adicional(p), concepto: 'infraestructura', nombre: 'Infraestructura', nota: 'm' })),
  ...testigosDeEscrituras(),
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
const describir = (p) => `${p.sinPerfil ? 'sin perfil' : p.sinRol ? 'sin rol' : p.role}[${NOMBRES_CASILLAS.filter((c) => p[c]).join(',') || 'sin casillas'}]${p.username === 'lfernandez' ? ' lfernandez' : ''}${p.sesionCerrada === true ? ' sesión cerrada' : p.sesionCerrada === false ? ' volvió a entrar' : ''}${horasDe.has(p.uid) ? ` sesión ${horasDe.get(p.uid)} h${p.disabled === true ? ' deshabilitada' : p.disabled === undefined ? ' sin campo disabled' : ''}` : ''}`;
for (const [n, p] of perfiles.entries()) {
  const antes = reglasAnteriores ? await correr(entornoAnterior, p) : null;
  const ahora = await correr(testEnv, p);
  for (const t of testigos) {
    const real = ahora.get(t);
    const esperado = antes ? antes.get(t) : p.sesionCerrada ? false : t.esperado(p);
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
