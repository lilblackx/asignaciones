// Prueba el envío al inventario del otro sistema (cf-worker/src/inventario.js y src/utils/envioInventario.js) con los dos
// Firebase simulados (el nuestro y el del otro sistema): qué se envía de cada tipo de orden, que un serial inexistente no
// envíe nada y deje alerta y aviso, que reenviar no duplique, los reintentos y los permisos. No toca ningún sistema real.
// Uso: `npm run test:inventario` (corre con --conditions=workerd, igual que test:notify).
import { SignJWT, exportJWK, exportPKCS8, generateKeyPair } from '../cf-worker/node_modules/jose/dist/browser/index.js';
import worker, { depsInventario } from '../cf-worker/src/index.js';
import { MAX_INTENTOS, distintoDeLoEscrito, escritoDe, fechaHoraCaracas, idCorreccion, idRegistro, olvidarSesionInventario, reintentarPendientes } from '../cf-worker/src/inventario.js';
import { avisoOrdenReabierta, payloadEnvioInventario } from '../src/utils/envioInventario.js';
import { USUARIOS_INVENTARIO, veEnviosInventario, vinculaTecnicosInventario } from '../src/utils/accesoInventario.js';
import { readFileSync } from 'node:fs';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

// --- Qué se envía de cada orden (la lógica que comparten la app y el Worker) ---
const FIN = Date.parse('2026-10-15T18:05:09Z'); // 14:05:09 en Venezuela
const base = { id: 'x', codigo: 'IS10', nombre: 'Ana Pérez', tecnico: 'GERARDO MOLERO', estado: 'FINALIZADO', finalizadoEn: FIN };
const instalacion = { ...base, tipoTrabajo: 'INSTALACIÓN', instalacion: { serial: 'hwtc1a2b3c4d', metraje: 120, conectores: { externo: { verde: 1 }, interno: { verde: 1, azul: 1 } } } };
const cambio = { ...base, codigo: 'CE1', tipoTrabajo: 'VISITA', tipoVisita: 'CAMBIO_EQUIPO', serialEquipo: 'ZTEG99887766' };
const recableado = { ...base, codigo: 'R1', tipoTrabajo: 'VISITA', tipoVisita: 'RECABLEADO', metrosCable: 40, conectorExterno: 'VERDE', conectorInterno: 'AZUL' };
const recableadoCambio = { ...recableado, codigo: 'RC1', tipoVisita: 'RECABLEADO_CAMBIO_EQUIPO', serialEquipo: 'ZTEG99887766', tipoEquipoNuevo: 'SM' };
const visitaInterna = { ...base, codigo: 'V1', tipoTrabajo: 'VISITA', tipoVisita: 'CONECTOR_INTERNO', conectoresUsados: { verde: 2, azul: 1 } };
const visitaExterna = { ...base, codigo: 'V2', tipoTrabajo: 'VISITA', tipoVisita: 'CONECTOR_EXTERNO', conectoresUsados: { verde: 1, azul: 0 } };

check('instalación: instalacion_nueva con el serial de la ONU, el metraje y los conectores (verde = APC, azul = UPC)', payloadEnvioInventario(instalacion),
  { codigo: 'IS10', tecnico: 'GERARDO MOLERO', cliente: 'Ana Pérez', finalizadoEn: FIN, accion: 'instalacion_nueva', serial: 'HWTC1A2B3C4D', apc: 2, upc: 1, dropMetros: 120, motivo: '' });
check('cambio de equipo: cambio_equipo con el serial nuevo y sin material', payloadEnvioInventario(cambio),
  { codigo: 'CE1', tecnico: 'GERARDO MOLERO', cliente: 'Ana Pérez', finalizadoEn: FIN, accion: 'cambio_equipo', serial: 'ZTEG99887766', apc: 0, upc: 0, dropMetros: 0, motivo: '' });
check('recableado: avería con el drop y los conectores, el motivo con el tipo de trabajo y la orden', payloadEnvioInventario(recableado),
  { codigo: 'R1', tecnico: 'GERARDO MOLERO', cliente: 'Ana Pérez', finalizadoEn: FIN, accion: 'averia', serial: '', apc: 1, upc: 1, dropMetros: 40, motivo: 'Recableado - Orden #R1' });
check('visita de conector: avería con las cantidades por color y su motivo', [payloadEnvioInventario(visitaInterna), payloadEnvioInventario(visitaExterna)].map((p) => [p.accion, p.apc, p.upc, p.dropMetros, p.motivo]),
  [['averia', 2, 1, 0, 'Visita de conector interno - Orden #V1'], ['averia', 1, 0, 0, 'Visita de conector externo - Orden #V2']]);
check('lo que no es de estos tipos, o no está aprobado, no envía nada', [
  { ...base, tipoTrabajo: 'VISITA', tipoVisita: 'DROP_ATENUADO' }, { ...instalacion, estado: 'PRE-FINALIZADO' }, { ...cambio, estado: 'PENDIENTE' }, { ...base, tipoTrabajo: 'AVERÍA' }, null,
].map(payloadEnvioInventario), [null, null, null, null, null]);
check('configuración de router y fuente averiada, ya finalizadas, no envían nada al inventario',
  ['CONFIG_ROUTER', 'FUENTE_AVERIADA', 'CONFIG_VLAN', 'RECONEXION', 'RETIRO_EQUIPOS'].map((tipoVisita) => payloadEnvioInventario({ ...base, tipoTrabajo: 'VISITA', tipoVisita })), [null, null, null, null, null]);
check('devolver una orden finalizada que envía al inventario avisa a la oficina; las demás órdenes y los demás cambios, no', [avisoOrdenReabierta(instalacion, { ...instalacion, estado: 'PENDIENTE' }) !== '', avisoOrdenReabierta(instalacion, { ...instalacion, estado: 'PRE-FINALIZADO' }) !== '', avisoOrdenReabierta(instalacion, { ...instalacion, estado: 'CANCELADO' }), avisoOrdenReabierta(instalacion, { ...instalacion }), avisoOrdenReabierta({ ...instalacion, estado: 'PENDIENTE' }, { ...instalacion, estado: 'PENDIENTE' }), avisoOrdenReabierta({ ...base, tipoTrabajo: 'AVERÍA' }, { ...base, tipoTrabajo: 'AVERÍA', estado: 'PENDIENTE' })], [true, true, '', '', '', '']);
check('orden sin código: sale "S/C" en el motivo', payloadEnvioInventario({ ...recableado, codigo: '' }).motivo, 'Recableado - Orden #S/C');
check('instalación anterior (sin serial ni conectores): se envía con serial vacío y conectores en 0', (({ serial, apc, upc }) => [serial, apc, upc])(payloadEnvioInventario({ ...instalacion, instalacion: { metraje: 80 } })), ['', 0, 0]);

// --- Quién ve el módulo ---
check('lfernandez (sin importar mayúsculas ni espacios) y todo ADMIN ven el módulo; nadie más', [veEnviosInventario('lfernandez'), veEnviosInventario(' LFernandez '), veEnviosInventario('otro', 'ADMIN'), veEnviosInventario('', 'ADMIN'), veEnviosInventario('otro', 'USUARIO'), veEnviosInventario('otro', 'TECNICO'), veEnviosInventario('admin'), veEnviosInventario(''), veEnviosInventario(null)], [true, true, true, true, false, false, false, false, false]);
check('elegir el nombre de cada técnico en el inventario sigue siendo solo de la lista: ni un ADMIN cualquiera', [vinculaTecnicosInventario('lfernandez'), vinculaTecnicosInventario(' LFernandez '), vinculaTecnicosInventario('admin'), vinculaTecnicosInventario(null)], [true, true, false, false]);
const reglas = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
check('las reglas de Firestore permiten ver el módulo a los mismos usuarios que la app y el Worker (los de la lista y todo ADMIN)', [reglas.includes(`.get('username', '') in [${USUARIOS_INVENTARIO.map((u) => `'${u}'`).join(', ')}]`), /function veInventario\(appId\) \{\s*return isAdminUser\(appId\) \|\|/.test(reglas), /function vinculaInventario\(appId\) \{\s*return isActiveUser\(appId\) && /.test(reglas)], [true, true, true]);

// --- Fecha, hora e id con el formato del otro sistema ---
check('fecha y hora de Venezuela de la orden (no de UTC)', fechaHoraCaracas(FIN), { fecha: '2026-10-15', fechaHora: '2026-10-15 14:05:09' });
check('pasada la medianoche de UTC sigue siendo el día de Venezuela', fechaHoraCaracas(Date.parse('2026-10-16T02:30:00Z')).fecha, '2026-10-15');
check('el id del registro es siempre el mismo para la misma orden y distinto entre órdenes', [idRegistro('abc', FIN) === idRegistro('abc', FIN), idRegistro('abc', FIN) !== idRegistro('abd', FIN)], [true, true]);
check('el id tiene la forma de su id: la hora de la orden con tres decimales', Math.floor(idRegistro('abc', FIN)) === FIN && idRegistro('abc', FIN) - FIN < 1, true);

// --- Servidores simulados ---
const PROJECT = 'proyecto-prueba';
const APP = 'app-prueba';
const TELECOM = 'almacen-prueba';
const TELECOM_APP = 'app-telecom';
const DOCS = `projects/${PROJECT}/databases/(default)/documents/artifacts/${APP}/public/data`;
const DOCS_TELECOM = `projects/${TELECOM}/databases/(default)/documents/artifacts/${TELECOM_APP}/public/data`;

const firebaseKeys = await generateKeyPair('RS256', { extractable: true });
const jwk = { ...(await exportJWK(firebaseKeys.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
const serviceKeys = await generateKeyPair('RS256', { extractable: true });
const serviceAccount = { client_email: 'worker@proyecto-prueba.iam.gserviceaccount.com', private_key: await exportPKCS8(serviceKeys.privateKey) };
const idTokenDe = (uid) => new SignJWT({ auth_time: Math.floor(Date.now() / 1000) }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer(`https://securetoken.google.com/${PROJECT}`).setAudience(PROJECT).setSubject(uid).setIssuedAt().setExpirationTime('1h').sign(firebaseKeys.privateKey);

const env = {
  FIREBASE_PROJECT_ID: PROJECT, APP_ID: APP, ALLOWED_ORIGINS: 'https://x.test', FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(serviceAccount),
  TELECOM_PROJECT_ID: TELECOM, TELECOM_APP_ID: TELECOM_APP, TELECOM_API_KEY: 'api-key-telecom', TELECOM_EMAIL: 'api@tuempresa.com', TELECOM_PASSWORD: 'clave-de-prueba',
};

const s = (v) => ({ stringValue: v });
const n = (v) => ({ integerValue: String(v) });
const enc = (v) => (typeof v === 'string' ? s(v) : typeof v === 'number' ? n(v) : v && typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { nullValue: null });
const fieldsDe = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)]));
const dec = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue : v]));

let materialLogsTelecom = []; // registros de material del almacén: [{ id, campos }]
let registrosTelecom = {}; // materialLogs que ya existen con su contenido: { id: campos } (un reenvío los encuentra ya escritos)
let existentesTelecom = new Set(); // ids de materialLogs que ya existen (por ejemplo, una corrección ya hecha)
let aplicarEscriturasDeEquipo = false; // los commits cambian el inventario simulado (para probar un envío tras liberar)
let sinPermisoAuditoria = false; // sus reglas no dejan escribir auditLogs
let sinPermisoNotificaciones = false; // sus reglas no dejan escribir syncNotifications
let notificacionesTelecom = [];
let reportes = []; // reportes de cierre: [{ createdAt, tickets: [orden] }]
// Cada alerta le llega por push a todos los que ven el módulo (lfernandez y los ADMIN); `avisos()` cuenta las alertas avisadas (una por orden), no los envíos.
const avisos = () => pushes.filter((p) => p.token === 'tok-lf').length;
let roles, ordenes, envios, inventario, tecnicosNuestros, tecnicosTelecom, comportamientoTelecom, llamadasTelecom, commitsTelecom, loginsTelecom, pushes, consultasNuestras;
const respuesta = (cuerpo, status = 200) => new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });

globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  let cuerpo = null;
  try { cuerpo = typeof init.body === 'string' ? JSON.parse(init.body) : null; } catch { /* formulario (token de Google) */ }
  if (u.includes('oauth2.googleapis.com/token')) return respuesta({ access_token: 'AT', expires_in: 3600 });
  if (u.includes('securetoken@system.gserviceaccount.com')) return respuesta({ keys: [jwk] });
  // --- el otro sistema ---
  if (u.includes('identitytoolkit.googleapis.com') && u.includes('signInWithPassword')) {
    loginsTelecom.push(cuerpo);
    if (comportamientoTelecom === 'clave-mala') return respuesta({ error: { message: 'INVALID_PASSWORD' } }, 400);
    return respuesta({ idToken: `TOKEN-${loginsTelecom.length}`, expiresIn: '3600' });
  }
  if (u.includes(`projects/${TELECOM}/`)) {
    llamadasTelecom.push({ url: u, auth: init.headers?.Authorization, cuerpo });
    if (comportamientoTelecom === 'caido') return respuesta('caído', 503);
    if (comportamientoTelecom === 'vencida' && init.headers?.Authorization === 'Bearer TOKEN-1') return respuesta('vencida', 401);
    if (u.includes('/tecnicos?')) return respuesta({ documents: tecnicosTelecom.map((x, i) => ({ name: `${DOCS_TELECOM}/tecnicos/${i}`, fields: fieldsDe({ nombre: x.nombre, estado: x.estado }) })) });
    if (u.endsWith(':runQuery') && cuerpo.structuredQuery.from[0].collectionId === 'materialLogs') {
      const serial = cuerpo.structuredQuery.where.fieldFilter.value.stringValue;
      return respuesta(materialLogsTelecom.filter((l) => l.campos.equipoSerial === serial).map((l) => ({ document: { name: `${DOCS_TELECOM}/materialLogs/${l.id}`, fields: fieldsDe(l.campos) } })).concat([{}]));
    }
    if (u.includes('/materialLogs/') && (!init.method || init.method === 'GET')) {
      if (registrosTelecom[u.split('/materialLogs/')[1]]) return respuesta({ name: u, fields: fieldsDe(registrosTelecom[u.split('/materialLogs/')[1]]) });
      return existentesTelecom.has(u.split('/materialLogs/')[1]) ? respuesta({ name: u, fields: {} }) : respuesta('no existe', 404);
    }
    if (u.endsWith(':runQuery')) {
      const serial = cuerpo.structuredQuery.where.fieldFilter.value.stringValue;
      const item = inventario[serial];
      return respuesta(item ? [{ document: { name: `${DOCS_TELECOM}/inventory/${item.id}`, fields: fieldsDe(item.campos) } }] : [{}]);
    }
    if (u.endsWith(':commit')) {
      if (sinPermisoAuditoria && cuerpo.writes.some((w) => w.update?.name.includes('/auditLogs/'))) return respuesta({ error: { status: 'PERMISSION_DENIED' } }, 403);
      if (cuerpo.writes.every((w) => w.update?.name.includes('/syncNotifications/'))) {
        if (sinPermisoNotificaciones) return respuesta({ error: { status: 'PERMISSION_DENIED' } }, 403);
        notificacionesTelecom.push(...cuerpo.writes);
        return respuesta({});
      }
      commitsTelecom.push(cuerpo.writes);
      if (aplicarEscriturasDeEquipo) {
        for (const w of cuerpo.writes.filter((x) => x.update?.name.includes('/inventory/'))) {
          const item = Object.values(inventario).find((x) => w.update.name.endsWith(`/${x.id}`));
          if (!item) continue;
          const nuevos = dec(w.update.fields);
          for (const campo of w.updateMask.fieldPaths) { if (campo in nuevos) item.campos[campo] = nuevos[campo]; else delete item.campos[campo]; }
        }
      }
      return respuesta({});
    }
  }
  // --- nuestro Firestore ---
  if (u.includes('/users/')) {
    const uid = decodeURIComponent(u.split('/users/')[1]);
    if (!roles[uid]) return respuesta('no existe', 404);
    return respuesta({ fields: { role: s(roles[uid].rol), username: s(roles[uid].username || uid), disabled: { booleanValue: false }, puedeCerrar: { booleanValue: roles[uid].puedeCerrar === true } } });
  }
  if (u.includes('/technicians/')) {
    const id = decodeURIComponent(u.split('/technicians/')[1]);
    return tecnicosNuestros[id] ? respuesta({ name: `${DOCS}/technicians/${id}`, fields: fieldsDe(tecnicosNuestros[id]) }) : respuesta('no existe', 404);
  }
  if (u.includes('/tickets/')) {
    const id = decodeURIComponent(u.split('/tickets/')[1]);
    return ordenes[id] ? respuesta({ name: `${DOCS}/tickets/${id}`, fields: ordenes[id] }) : respuesta('no existe', 404);
  }
  if (u.includes('/telecomEnvios/') && (!init.method || init.method === 'GET')) {
    const id = decodeURIComponent(u.split('/telecomEnvios/')[1]);
    return envios[id] ? respuesta({ name: `${DOCS}/telecomEnvios/${id}`, fields: envios[id] }) : respuesta('no existe', 404);
  }
  if (u.includes(`projects/${PROJECT}/`) && u.endsWith(':commit')) {
    for (const w of cuerpo.writes) {
      if (w.update?.name.includes('/telecomEnvios/')) envios[w.update.name.split('/').pop()] = w.update.fields;
      if (w.delete?.includes('/telecomEnvios/')) delete envios[w.delete.split('/').pop()];
    }
    return respuesta({});
  }
  if (u.includes(`projects/${PROJECT}/`) && u.endsWith(':runQuery')) {
    const q = cuerpo.structuredQuery;
    consultasNuestras.push(q);
    const col = q.from[0].collectionId;
    if (col === 'telecomEnvios') {
      const campo = q.where.fieldFilter.field.fieldPath;
      const valor = q.where.fieldFilter.value.stringValue;
      return respuesta(Object.entries(envios).filter(([, f]) => f[campo]?.stringValue === valor).map(([id, f]) => ({ document: { name: `${DOCS}/telecomEnvios/${id}`, fields: f } })));
    }
    if (col === 'reports') {
      const desde = Number(q.where.fieldFilter.value.integerValue);
      return respuesta(reportes.filter((x) => x.createdAt >= desde).sort((a, b) => a.createdAt - b.createdAt).slice(0, q.limit).map((x, i) => ({ document: { name: `${DOCS}/reports/r${i}`, fields: { createdAt: n(x.createdAt), ticketsDetalle: { arrayValue: { values: x.tickets.map((t) => ({ mapValue: { fields: fieldsDe(t) } })) } } } } })));
    }
    if (col === 'users') {
      // Los avisos se buscan por nombre de usuario; solo lfernandez tiene un dispositivo registrado.
      // Los ADMIN también reciben los avisos: lfernandez (que es ADMIN) sale en las dos búsquedas y no debe avisarse dos veces.
      const campo = q.where.fieldFilter.field.fieldPath;
      const valor = q.where.fieldFilter.value.stringValue;
      const lf = { document: { name: `${DOCS}/users/lf-uid`, fields: { fcmTokens: { arrayValue: { values: [s('tok-lf')] } } } } };
      const otroAdmin = { document: { name: `${DOCS}/users/admin-uid`, fields: { fcmTokens: { arrayValue: { values: [s('tok-admin')] } } } } };
      if (campo === 'username' && valor === 'lfernandez') return respuesta([lf]);
      if (campo === 'role' && valor === 'ADMIN') return respuesta([lf, otroAdmin]);
      return respuesta([{}]);
    }
  }
  if (u.includes('fcm.googleapis.com')) { pushes.push(cuerpo.message); return respuesta({ name: 'ok' }); }
  throw new Error(`Llamada inesperada: ${u}`);
};

const reiniciar = () => {
  olvidarSesionInventario();
  roles = { 'lf-uid': { rol: 'ADMIN', username: 'lfernandez' }, 'admin-uid': { rol: 'ADMIN' }, 'usuario-uid': { rol: 'USUARIO' }, 'cierra-uid': { rol: 'TECNICO', puedeCerrar: true }, 'tecnico-uid': { rol: 'TECNICO' } };
  ordenes = {
    inst1: fieldsDe({ ...instalacion, estado: 'FINALIZADO', tipoTrabajo: 'INSTALACIÓN' }),
    cambio1: fieldsDe(cambio),
    rec1: fieldsDe(recableado),
    reccambio1: fieldsDe(recableadoCambio),
    visita1: fieldsDe(visitaInterna),
    pre1: fieldsDe({ ...instalacion, estado: 'PRE-FINALIZADO' }),
    otra1: fieldsDe({ ...base, tipoTrabajo: 'AVERÍA' }),
  };
  envios = {};
  inventario = {
    HWTC1A2B3C4D: { id: 'inv-1', campos: { serial: 'HWTC1A2B3C4D', estado: 'Con Técnico', modelo: 'HG8145', tecnico: 'GERARDO MOLERO' } },
    ZTEG99887766: { id: 'inv-2', campos: { serial: 'ZTEG99887766', estado: 'Con Técnico', tecnico: 'GERARDO MOLERO' } },
  };
  // El técnico de las órdenes ya tiene elegido su nombre en el inventario, y allá está activo.
  tecnicosNuestros = { 'GERARDO MOLERO': { name: 'GERARDO MOLERO', tecnicoInventario: 'GERARDO MOLERO' } };
  tecnicosTelecom = [{ nombre: 'GERARDO MOLERO', estado: 'Activo' }, { nombre: 'OTRO TECNICO', estado: 'Activo' }];
  comportamientoTelecom = 'ok';
  sinPermisoNotificaciones = false; notificacionesTelecom = [];
  llamadasTelecom = []; commitsTelecom = []; loginsTelecom = []; pushes = []; consultasNuestras = []; reportes = [];
  materialLogsTelecom = []; registrosTelecom = {}; existentesTelecom = new Set(); aplicarEscriturasDeEquipo = false;
};

async function llamar(ruta, uid, cuerpo, e = env) {
  const res = await worker.fetch(new Request(`https://worker.test${ruta}`, {
    method: 'POST', headers: { Authorization: `Bearer ${await idTokenDe(uid)}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
  }), e);
  const texto = await res.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* texto de error */ }
  return { status: res.status, json };
}
const enviar = (ticketId, uid = 'admin-uid', e = env) => llamar('/inventario/enviar', uid, { ticketId }, e);
const reintentar = (ticketId, uid = 'lf-uid') => llamar('/inventario/reintentar', uid, { ticketId });
const envio = (id) => (envios[id] ? dec(envios[id]) : null);
const escrituraDe = (writes, coleccion) => writes.find((w) => w.update.name.includes(`/${coleccion}/`));

// 1) Instalación con el serial en el inventario
reiniciar();
let r = await enviar('inst1');
check('instalación: se envía', [r.status, r.json.estado], [200, 'ENVIADO']);
check('una sola escritura atómica al otro sistema: el equipo, el registro de material y la auditoría', commitsTelecom.length === 1 && commitsTelecom[0].length === 3, true);
const equipoEscrito = escrituraDe(commitsTelecom[0], 'inventory');
check('el equipo pasa a "Instalado" con el cliente y la fecha, tocando solo esos campos y sin crearlo', [dec(equipoEscrito.update.fields), equipoEscrito.updateMask.fieldPaths, equipoEscrito.currentDocument],
  [{ estado: 'Instalado', cliente: 'Ana Pérez', fechaInstalacion: '2026-10-15', fechaHoraInstalacion: '2026-10-15 14:05:09' }, ['estado', 'cliente', 'fechaInstalacion', 'fechaHoraInstalacion'], { exists: true }]);
const registro = escrituraDe(commitsTelecom[0], 'materialLogs');
const idEsperado = idRegistro('inst1', FIN);
check('el registro de material va en negativo (el drop en km), con el serial y la hora de la orden', [registro.update.name.endsWith(`/materialLogs/${idEsperado}`), registro.update.fields.id, dec(registro.update.fields)],
  [true, { doubleValue: idEsperado }, { id: idEsperado, fecha: '2026-10-15', fechaHora: '2026-10-15 14:05:09', tecnico: 'GERARDO MOLERO', apc: -2, upc: -1, drop: -0.12, grapas: 'Instalación Nueva', equipoSerial: 'HWTC1A2B3C4D', cliente: 'Ana Pérez' }]);
const auditoria = escrituraDe(commitsTelecom[0], 'auditLogs');
check('la auditoría lleva el mismo id de la orden, el usuario fijo y el detalle con el consumo (drop en metros)', [auditoria.update.name.endsWith(`/auditLogs/${idEsperado}`), dec(auditoria.update.fields)],
  [true, { id: idEsperado, fechaHora: '2026-10-15 14:05:09', usuario: 'Usuario Asignaciones', accion: 'Instalación a Cliente', detalle: "INSTALACIÓN NUEVA: Serial [HWTC1A2B3C4D] a 'Ana Pérez'. Téc: 'GERARDO MOLERO'. (Consumo: 2 APC, 1 UPC, 120m Drop)." }]);
check('entra con su usuario y clave y escribe con esa sesión', [loginsTelecom[0], llamadasTelecom.every((l) => l.auth === 'Bearer TOKEN-1')],
  [{ email: 'api@tuempresa.com', password: 'clave-de-prueba', returnSecureToken: true }, true]);
check('queda guardado como ENVIADO en nuestra base, con lo que se envió', (({ estado, intentos, accion, serial, apc, upc, dropMetros, codigo }) => ({ estado, intentos, accion, serial, apc, upc, dropMetros, codigo }))(envio('inst1')),
  { estado: 'ENVIADO', intentos: 1, accion: 'instalacion_nueva', serial: 'HWTC1A2B3C4D', apc: 2, upc: 1, dropMetros: 120, codigo: 'IS10' });
check('un envío correcto no avisa a nadie', avisos(), 0);

// 2) Reenviar no duplica
llamadasTelecom = [];
r = await enviar('inst1');
check('reenviar la misma orden no vuelve a escribir en el otro sistema', [r.json.estado, r.json.repetido, llamadasTelecom.length], ['ENVIADO', true, 0]);

// 3) Serial inexistente: no se envía nada, alerta y aviso
reiniciar();
inventario = {};
r = await enviar('inst1');
check('serial inexistente: no se envía nada de la orden (ni el material)', [r.json.estado, commitsTelecom.length], ['SERIAL_NO_ENCONTRADO', 0]);
check('queda la alerta guardada con lo necesario para revisarla', (({ estado, codigo, serial, cliente, tecnico }) => ({ estado, codigo, serial, cliente, tecnico }))(envio('inst1')),
  { estado: 'SERIAL_NO_ENCONTRADO', codigo: 'IS10', serial: 'HWTC1A2B3C4D', cliente: 'Ana Pérez', tecnico: 'GERARDO MOLERO' });
check('se avisa por push a quienes ven el módulo (lfernandez y los ADMIN, cada uno una vez), de tipo inventario y con el serial', [pushes.length, pushes.map((p) => p.token).sort(), pushes[0].data.title, pushes[0].data.tipo, pushes[0].data.body.includes('IS10') && pushes[0].data.body.includes('HWTC1A2B3C4D')], [2, ['tok-admin', 'tok-lf'], 'Orden no enviada al inventario', 'inventario', true]);
await enviar('inst1');
check('repetir sin que cambie nada no vuelve a avisar', avisos(), 1);

// 3b) Reintentar cuando ya lo dieron de alta en el inventario
inventario = { HWTC1A2B3C4D: { id: 'inv-1', campos: { serial: 'HWTC1A2B3C4D', estado: 'Con Técnico' } } };
r = await reintentar('inst1');
check('reintentar tras ingresar el serial al almacén lo envía', [r.json.estado, commitsTelecom.length, envio('inst1').estado], ['ENVIADO', 1, 'ENVIADO']);
check('reintentar es de quienes ven el módulo (lfernandez y todo ADMIN): ni un USUARIO ni quien cierra pueden', [(await reintentar('inst1', 'usuario-uid')).status, (await reintentar('inst1', 'cierra-uid')).status, (await reintentar('inst1', 'tecnico-uid')).status], [403, 403, 403]);

// 3c) La oficina corrige el serial de la orden (Editar orden) después de una alerta: reintentar envía el serial corregido
reiniciar();
inventario = { HWTC9Z8Y7X6W: { id: 'inv-9', campos: { serial: 'HWTC9Z8Y7X6W', estado: 'Con Técnico' } } };
r = await enviar('inst1');
check('con el serial mal escrito queda la alerta con ese serial', [r.json.estado, envio('inst1').serial, commitsTelecom.length], ['SERIAL_NO_ENCONTRADO', 'HWTC1A2B3C4D', 0]);
ordenes.inst1 = fieldsDe({ ...instalacion, estado: 'FINALIZADO', tipoTrabajo: 'INSTALACIÓN', instalacion: { ...instalacion.instalacion, serial: 'HWTC9Z8Y7X6W', metraje: 95 } });
r = await reintentar('inst1');
check('reintentar envía lo que dice la orden ahora (serial y metraje corregidos), no lo que se guardó antes', [r.json.estado, envio('inst1').serial, envio('inst1').dropMetros, dec(escrituraDe(commitsTelecom[0], 'materialLogs').update.fields).equipoSerial, dec(escrituraDe(commitsTelecom[0], 'materialLogs').update.fields).drop], ['ENVIADO', 'HWTC9Z8Y7X6W', 95, 'HWTC9Z8Y7X6W', -0.095]);
reiniciar();
inventario = {};
await enviar('inst1');
ordenes = {};
check('si la orden ya se archivó, reintentar usa lo que quedó guardado del envío', [(await reintentar('inst1')).json.estado, envio('inst1').serial], ['SERIAL_NO_ENCONTRADO', 'HWTC1A2B3C4D']);
// Un envío guardado con un serial TP-Link sin la G (TPLH...), de una orden ya archivada: al reintentar se envía con TPLG y se encuentra
reiniciar();
inventario = {};
await enviar('inst1');
envios.inst1.serial = { stringValue: 'TPLHBDAA8C10' }; // como lo dejó una versión anterior del Worker, que no corregía la G
inventario = { TPLGBDAA8C10: { id: 'inv-tp', campos: { serial: 'TPLGBDAA8C10', estado: 'Con Técnico' } } };
ordenes = {};
r = await reintentar('inst1');
check('orden archivada con el serial TPLH... guardado: reintentar lo envía como TPLG... y lo encuentra', [r.json.estado, envio('inst1').serial], ['ENVIADO', 'TPLGBDAA8C10']);
reiniciar();
inventario = {};
await enviar('inst1');
ordenes.inst1 = fieldsDe({ ...instalacion, estado: 'FINALIZADO', tipoTrabajo: 'INSTALACIÓN', instalacion: { serial: 'HWTC1A2B3C4D' } });
check('si la corrección deja la orden sin nada que enviar (sin metraje), reintentar borra la alerta', [(await reintentar('inst1')).json.estado, envio('inst1'), commitsTelecom.length], ['OMITIDO', null, 0]);

// 3d) Una orden ya cerrada vive dentro de su reporte de cierre: ahí la lee el Worker, con lo que la oficina corrigió
const archivada = { ...instalacion, id: 'inst1', estado: 'FINALIZADO', tipoTrabajo: 'INSTALACIÓN' };
reiniciar();
inventario = {};
await enviar('inst1');
ordenes = {};
reportes = [{ createdAt: FIN + 3600000, tickets: [{ ...archivada, id: 'otra', codigo: 'X9' }, { ...archivada, instalacion: { ...archivada.instalacion, serial: 'HWTC9Z8Y7X6W', metraje: 95 } }] }];
inventario = { HWTC9Z8Y7X6W: { id: 'inv-9', campos: { serial: 'HWTC9Z8Y7X6W', estado: 'Con Técnico', tecnico: 'GERARDO MOLERO' } } };
r = await reintentar('inst1');
check('orden archivada con su reporte de cierre: reintentar envía lo que dice el reporte (serial y metraje corregidos), no lo guardado', [r.json.estado, envio('inst1').serial, envio('inst1').dropMetros], ['ENVIADO', 'HWTC9Z8Y7X6W', 95]);
reiniciar();
inventario = {};
await enviar('inst1');
ordenes = {};
reportes = [{ createdAt: FIN - 3600000, tickets: [{ ...archivada, instalacion: { ...archivada.instalacion, serial: 'OTRO0000' } }] }];
check('un reporte creado antes de que se finalizara la orden no se mira: se usa lo guardado', [(await reintentar('inst1')).json.estado, envio('inst1').serial], ['SERIAL_NO_ENCONTRADO', 'HWTC1A2B3C4D']);

// 3e) Reenviar una orden ya ENVIADA con lo corregido (el serial estaba mal): el equipo bueno pasa a Instalado y el registro de material se sobrescribe
reiniciar();
inventario.HWTC9Z8Y7X6W = { id: 'inv-9', campos: { serial: 'HWTC9Z8Y7X6W', estado: 'Con Técnico', tecnico: 'GERARDO MOLERO' } };
await enviar('inst1');
check('la orden queda enviada con el serial malo', [envio('inst1').estado, envio('inst1').serial, commitsTelecom.length], ['ENVIADO', 'HWTC1A2B3C4D', 1]);
check('reintentar no reenvía una orden ya enviada', [(await reintentar('inst1')).json, commitsTelecom.length], [{ estado: 'ENVIADO', repetido: true }, 1]);
ordenes = {};
reportes = [{ createdAt: FIN + 3600000, tickets: [{ ...archivada, instalacion: { ...archivada.instalacion, serial: 'HWTC9Z8Y7X6W' } }] }];
const reenviar = (ticketId, uid = 'lf-uid') => llamar('/inventario/reenviar', uid, { ticketId });
r = await reenviar('inst1');
const registroViejo = dec(escrituraDe(commitsTelecom[0], 'materialLogs').update.fields);
const registroNuevo = dec(escrituraDe(commitsTelecom[1], 'materialLogs').update.fields);
check('reenviar manda otra vez la orden con el serial corregido y deja el envío con ese serial', [r.json.estado, envio('inst1').serial, envio('inst1').estado, commitsTelecom.length], ['ENVIADO', 'HWTC9Z8Y7X6W', 'ENVIADO', 2]);
check('el equipo corregido pasa a Instalado con el cliente de la orden', [escrituraDe(commitsTelecom[1], 'inventory').update.name.endsWith('/inv-9'), dec(escrituraDe(commitsTelecom[1], 'inventory').update.fields).estado, dec(escrituraDe(commitsTelecom[1], 'inventory').update.fields).cliente], [true, 'Instalado', 'Ana Pérez']);
check('el registro de material tiene el mismo id (se sobrescribe, no se duplica) y ahora lleva el serial corregido', [escrituraDe(commitsTelecom[1], 'materialLogs').update.name === escrituraDe(commitsTelecom[0], 'materialLogs').update.name, registroViejo.equipoSerial, registroNuevo.equipoSerial, registroNuevo.drop === registroViejo.drop], [true, 'HWTC1A2B3C4D', 'HWTC9Z8Y7X6W', true]);
check('reenviar es de quienes ven el módulo (todo ADMIN, no un USUARIO) y pide que exista un envío', [(await reenviar('inst1', 'usuario-uid')).status, (await reenviar('noexiste', 'admin-uid')).status, (await reenviar('noexiste')).status], [403, 404, 404]);

// 3f) La orden se envía con un serial mal escrito, se devuelve, se corrige y se aprueba otra vez (el caso IN34 / IN33): el equipo y el material del primer envío no pueden quedarse en el almacén.
reiniciar();
inventario.HWTC9Z8Y7X6W = { id: 'inv-9', campos: { serial: 'HWTC9Z8Y7X6W', estado: 'Con Técnico', tecnico: 'GERARDO MOLERO' } };
await enviar('inst1');
// El almacén ya tiene el equipo malo instalado a este cliente (nuestro simulador no lo cambia solo).
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Instalado', cliente: 'Ana Pérez', tecnico: 'GERARDO MOLERO', fechaInstalacion: '2026-10-15', fechaHoraInstalacion: '2026-10-15 14:05:09' };
const idPrimero = idRegistro('inst1', FIN);
check('el envío guarda lo que dejó escrito en el almacén (serial, material y hora)', [envio('inst1').escritoSerial, envio('inst1').escritoCliente, envio('inst1').escritoApc, envio('inst1').escritoUpc, envio('inst1').escritoDrop, envio('inst1').escritoFinalizadoEn], ['HWTC1A2B3C4D', 'Ana Pérez', 2, 1, 120, FIN]);
const nuevaFin = FIN + 3600000;
const ordenCorregida = (extra = {}, instalacionExtra = {}) => fieldsDe({ ...instalacion, estado: 'FINALIZADO', tipoTrabajo: 'INSTALACIÓN', finalizadoEn: nuevaFin, ...extra, instalacion: { ...instalacion.instalacion, ...instalacionExtra } });
ordenes.inst1 = ordenCorregida();
llamadasTelecom = []; commitsTelecom = [];
r = await enviar('inst1');
check('aprobar otra vez la misma orden, solo con otra hora de finalización, no reenvía nada ni toca el almacén', [r.json.estado, r.json.repetido, llamadasTelecom.length, commitsTelecom.length], ['ENVIADO', true, 0, 0]);
ordenes.inst1 = ordenCorregida({}, { serial: 'HWTC9Z8Y7X6W' });
llamadasTelecom = []; commitsTelecom = [];
r = await enviar('inst1');
check('aprobar otra vez con el serial corregido envía lo nuevo y corrige lo anterior en un solo commit', [r.json.estado, commitsTelecom.length, envio('inst1').serial, envio('inst1').escritoSerial], ['ENVIADO', 1, 'HWTC9Z8Y7X6W', 'HWTC9Z8Y7X6W']);
const escrituras = commitsTelecom[0];
const equipos = escrituras.filter((w) => w.update.name.includes('/inventory/'));
const liberado = equipos.find((w) => w.update.name.endsWith('/inv-1'));
check('el equipo nuevo pasa a Instalado con el cliente', [equipos.find((w) => w.update.name.endsWith('/inv-9')).update.fields.estado.stringValue, dec(equipos.find((w) => w.update.name.endsWith('/inv-9')).update.fields).cliente], ['Instalado', 'Ana Pérez']);
check('el equipo del serial malo se libera: vuelve a "Con Técnico" y se le quitan el cliente y las fechas', [dec(liberado.update.fields), liberado.updateMask.fieldPaths, liberado.currentDocument], [{ estado: 'Con Técnico' }, ['estado', 'cliente', 'fechaInstalacion', 'fechaHoraInstalacion'], { exists: true }]);
const materiales = escrituras.filter((w) => w.update.name.includes('/materialLogs/'));
const nuevoMaterial = materiales.find((w) => w.update.name.endsWith(`/${idRegistro('inst1', nuevaFin)}`));
const correccion = materiales.find((w) => w.update.name.endsWith(`/${idCorreccion(idPrimero)}`));
check('el registro de material nuevo lleva el serial corregido y va en negativo', [Boolean(nuevoMaterial), dec(nuevoMaterial.update.fields).equipoSerial, dec(nuevoMaterial.update.fields).apc, dec(nuevoMaterial.update.fields).drop], [true, 'HWTC9Z8Y7X6W', -2, -0.12]);
check('el material del primer envío se devuelve con un registro de corrección en positivo, que solo se puede crear y sin serial', [Boolean(correccion), dec(correccion.update.fields).apc, dec(correccion.update.fields).upc, dec(correccion.update.fields).drop, dec(correccion.update.fields).grapas, 'equipoSerial' in correccion.update.fields, correccion.currentDocument], [true, 2, 1, 0.12, 'Corrección', false, { exists: false }]);
check('el registro de corrección es del mismo técnico y dice a qué orden corresponde', [dec(correccion.update.fields).tecnico, dec(correccion.update.fields).cliente.includes('Corrección') && dec(correccion.update.fields).cliente.includes('IS10')], ['GERARDO MOLERO', true]);
const auditorias = escrituras.filter((w) => w.update.name.includes('/auditLogs/'));
check('la auditoría lleva dos líneas: la del envío nuevo y la de la corrección, con el equipo liberado y el material devuelto', [auditorias.length, auditorias.map((w) => dec(w.update.fields).accion), dec(auditorias.find((w) => w.update.name.endsWith(`/${idCorreccion(idPrimero)}`)).update.fields).detalle.includes('[HWTC1A2B3C4D]')], [2, ['Instalación a Cliente', 'Corrección de envío'], true]);
check('el envío queda ENVIADO y su mensaje cuenta lo que se limpió', [envio('inst1').estado, envio('inst1').mensaje.includes('HWTC1A2B3C4D'), envio('inst1').mensaje.includes('material')], ['ENVIADO', true, true]);
llamadasTelecom = []; commitsTelecom = [];
r = await enviar('inst1');
check('aprobar una tercera vez sin cambios no vuelve a corregir nada', [r.json.repetido, llamadasTelecom.length, commitsTelecom.length], [true, 0, 0]);

// 3g) Reenviar a mano desde el módulo (Corregir la orden + Reenviar): igual que arriba, con la misma hora de finalización no hay registro de corrección (el material se sobrescribe), pero el equipo malo sí se libera.
reiniciar();
inventario.HWTC9Z8Y7X6W = { id: 'inv-9', campos: { serial: 'HWTC9Z8Y7X6W', estado: 'Con Técnico', tecnico: 'GERARDO MOLERO' } };
await enviar('inst1');
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Instalado', cliente: 'Ana Pérez', tecnico: 'GERARDO MOLERO' };
ordenes.inst1 = fieldsDe({ ...instalacion, estado: 'FINALIZADO', tipoTrabajo: 'INSTALACIÓN', instalacion: { ...instalacion.instalacion, serial: 'HWTC9Z8Y7X6W' } });
commitsTelecom = [];
r = await llamar('/inventario/reenviar', 'lf-uid', { ticketId: 'inst1' });
check('reenviar con la misma hora de finalización: libera el equipo viejo y sobrescribe el material sin crear corrección', [r.json.estado, commitsTelecom[0].some((w) => w.update.name.endsWith('/inv-1')), commitsTelecom[0].filter((w) => w.update.name.includes('/materialLogs/')).length, commitsTelecom[0].some((w) => w.update.name.endsWith(`/${idCorreccion(idRegistro('inst1', FIN))}`) && w.update.name.includes('/materialLogs/'))], ['ENVIADO', true, 1, false]);

// 3h) Si el equipo del envío anterior ya no figura instalado a este cliente (otra persona lo cambió en el almacén), no se toca y se avisa en el mensaje.
reiniciar();
inventario.HWTC9Z8Y7X6W = { id: 'inv-9', campos: { serial: 'HWTC9Z8Y7X6W', estado: 'Con Técnico', tecnico: 'GERARDO MOLERO' } };
await enviar('inst1');
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Instalado', cliente: 'Otro Cliente', tecnico: 'GERARDO MOLERO' };
ordenes.inst1 = ordenCorregida({}, { serial: 'HWTC9Z8Y7X6W' });
commitsTelecom = [];
r = await enviar('inst1');
check('un equipo anterior que ya figura con otro cliente no se libera, y el mensaje lo dice', [r.json.estado, commitsTelecom[0].some((w) => w.update.name.endsWith('/inv-1')), envio('inst1').mensaje.includes('revísalo')], ['ENVIADO', false, true]);

// 3i) Un reenvío que falla no borra lo que ya quedó escrito: cuando por fin sale, se limpia lo del primer envío.
reiniciar();
await enviar('inst1');
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Instalado', cliente: 'Ana Pérez', tecnico: 'GERARDO MOLERO' };
ordenes.inst1 = ordenCorregida({}, { serial: 'HWTC9Z8Y7X6W' });
commitsTelecom = [];
r = await enviar('inst1');
check('aprobar otra vez con un serial que el almacén no tiene: queda la alerta y no se toca nada', [r.json.estado, commitsTelecom.length, envio('inst1').serial, envio('inst1').escritoSerial], ['SERIAL_NO_ENCONTRADO', 0, 'HWTC9Z8Y7X6W', 'HWTC1A2B3C4D']);
inventario.HWTC9Z8Y7X6W = { id: 'inv-9', campos: { serial: 'HWTC9Z8Y7X6W', estado: 'Con Técnico', tecnico: 'GERARDO MOLERO' } };
commitsTelecom = [];
r = await reintentar('inst1');
check('cuando el almacén lo tiene, reintentar envía lo nuevo y libera el equipo del primer envío', [r.json.estado, commitsTelecom[0].some((w) => w.update.name.endsWith('/inv-1')), commitsTelecom[0].some((w) => w.update.name.endsWith(`/${idCorreccion(idRegistro('inst1', FIN))}`)), envio('inst1').escritoSerial], ['ENVIADO', true, true, 'HWTC9Z8Y7X6W']);

// 3j) Un envío ENVIADO de antes de este cambio (sin los campos "escrito...") también se limpia, con lo que tiene guardado.
reiniciar();
inventario.HWTC9Z8Y7X6W = { id: 'inv-9', campos: { serial: 'HWTC9Z8Y7X6W', estado: 'Con Técnico', tecnico: 'GERARDO MOLERO' } };
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Instalado', cliente: 'Ana Pérez', tecnico: 'GERARDO MOLERO' };
envios.inst1 = fieldsDe({ ticketId: 'inst1', estado: 'ENVIADO', mensaje: '', intentos: 1, accion: 'instalacion_nueva', codigo: 'IS10', tecnico: 'GERARDO MOLERO', tecnicoOrden: 'GERARDO MOLERO', cliente: 'Ana Pérez', serial: 'HWTC1A2B3C4D', apc: 2, upc: 1, dropMetros: 120, motivo: '', finalizadoEn: FIN });
ordenes.inst1 = ordenCorregida({}, { serial: 'HWTC9Z8Y7X6W' });
commitsTelecom = [];
r = await enviar('inst1');
check('un envío anterior sin los campos nuevos se limpia igual', [r.json.estado, commitsTelecom[0].some((w) => w.update.name.endsWith('/inv-1')), envio('inst1').escritoSerial], ['ENVIADO', true, 'HWTC9Z8Y7X6W']);
check('escritoDe y distintoDeLoEscrito: sin envío no hay nada escrito, y la hora de finalización no cuenta como cambio', [escritoDe(null), escritoDe({ estado: 'PENDIENTE', serial: 'X' }), distintoDeLoEscrito({ accion: 'a', serial: 'X', cliente: 'Ana Pérez', tecnico: 'T', apc: 1, upc: 0, dropMetros: 5, finalizadoEn: 9 }, { accion: 'a', serial: 'X', cliente: ' ANA PEREZ ', tecnico: 'T', apc: 1, upc: 0, dropMetros: 5, finalizadoEn: 1 }), distintoDeLoEscrito({ accion: 'a', serial: 'Y', cliente: 'Ana', tecnico: 'T', apc: 1, upc: 0, dropMetros: 5 }, { accion: 'a', serial: 'X', cliente: 'Ana', tecnico: 'T', apc: 1, upc: 0, dropMetros: 5 })], [null, null, false, true]);

// 3k) Liberar un equipo que un envío anterior dejó "Instalado" a otro cliente (el caso IN33 / IN34): se comprueba antes de tocar nada, y si se comprueba se libera, se devuelve el material viejo y se reintenta la orden.
const liberar = (ticketId, uid = 'lf-uid') => llamar('/inventario/liberar', uid, { ticketId });
const prepararCasoLiberar = ({ envioDelOtro = true, serialDelOtro = 'HWTC9Z8Y7X6W', estadoEquipo = 'Instalado', clienteEquipo = 'Nancy Pineda', tecnicoEquipo = 'GERARDO MOLERO' } = {}) => {
  reiniciar();
  aplicarEscriturasDeEquipo = true;
  inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: estadoEquipo, cliente: clienteEquipo, tecnico: tecnicoEquipo, fechaInstalacion: '2026-11-06', fechaHoraInstalacion: '2026-11-06 14:09:45' };
  envios.inst1 = fieldsDe({ ticketId: 'inst1', estado: 'SERIAL_YA_INSTALADO', mensaje: 'ocupado', intentos: 1, accion: 'instalacion_nueva', codigo: 'IS10', tecnico: 'GERARDO MOLERO', tecnicoOrden: 'GERARDO MOLERO', cliente: 'Ana Pérez', serial: 'HWTC1A2B3C4D', apc: 2, upc: 1, dropMetros: 120, motivo: '', finalizadoEn: FIN });
  if (envioDelOtro) envios.nancy = fieldsDe({ ticketId: 'nancy', estado: 'ENVIADO', mensaje: '', intentos: 1, accion: 'instalacion_nueva', codigo: 'IS11', tecnico: 'GERARDO MOLERO', tecnicoOrden: 'GERARDO MOLERO', cliente: 'Nancy Pineda', serial: serialDelOtro, apc: 1, upc: 1, dropMetros: 85, motivo: '', finalizadoEn: FIN - 7200000 });
  materialLogsTelecom = [
    { id: '1793988585597.123', campos: { equipoSerial: 'HWTC1A2B3C4D', cliente: 'Nancy Pineda', tecnico: 'GERARDO MOLERO', apc: -2, upc: -1, drop: -0.085, grapas: 'Instalación Nueva' } },
    { id: '1793988585000.5', campos: { equipoSerial: 'HWTC1A2B3C4D', cliente: 'Otro Cliente', tecnico: 'GERARDO MOLERO', apc: -1, upc: 0, drop: -0.01, grapas: 'Instalación Nueva' } },
  ];
};
prepararCasoLiberar();
r = await liberar('inst1');
const commitLiberar = commitsTelecom[0] || [];
check('liberar: se comprueba, se libera, se devuelve el material y la orden queda enviada (dos commits: la liberación y el envío)', [r.json.estado, commitsTelecom.length, envio('inst1').estado], ['ENVIADO', 2, 'ENVIADO']);
const equipoLiberado = commitLiberar.find((w) => w.update.name.endsWith('/inv-1'));
check('el equipo vuelve a "Con Técnico" sin cliente ni fechas, tocando solo esos campos', [dec(equipoLiberado.update.fields), equipoLiberado.updateMask.fieldPaths, equipoLiberado.currentDocument], [{ estado: 'Con Técnico' }, ['estado', 'cliente', 'fechaInstalacion', 'fechaHoraInstalacion'], { exists: true }]);
const correcciones = commitLiberar.filter((w) => w.update.name.includes('/materialLogs/'));
check('solo se devuelve el material del registro de ese serial y ese cliente (no el de otro cliente), en positivo y solo creando', [correcciones.length, correcciones[0].update.name.endsWith(`/${idCorreccion(1793988585597.123)}`), correcciones[0].currentDocument, (({ apc, upc, drop, grapas, tecnico }) => ({ apc, upc, drop, grapas, tecnico }))(dec(correcciones[0].update.fields)), 'equipoSerial' in correcciones[0].update.fields], [1, true, { exists: false }, { apc: 2, upc: 1, drop: 0.085, grapas: 'Corrección', tecnico: 'GERARDO MOLERO' }, false]);
check('la auditoría explica la liberación', (({ accion, usuario, detalle }) => [accion, usuario, detalle.includes('[HWTC1A2B3C4D]') && detalle.includes('Nancy Pineda') && detalle.includes('IS11') && detalle.includes('IS10')])(dec(commitLiberar.find((w) => w.update.name.includes('/auditLogs/')).update.fields)), ['Corrección de envío', 'Usuario Asignaciones', true]);
check('después se envía la orden: el equipo queda instalado a su cliente', [inventario.HWTC1A2B3C4D.campos.estado, inventario.HWTC1A2B3C4D.campos.cliente], ['Instalado', 'Ana Pérez']);
check('la respuesta cuenta lo que se hizo', [r.json.liberado, r.json.devueltos, r.json.mensaje.includes('Se liberó el equipo HWTC1A2B3C4D'), r.json.mensaje.includes('material de 1 registro')], ['HWTC1A2B3C4D', 1, true, true]);

prepararCasoLiberar();
existentesTelecom.add(String(idCorreccion(1793988585597.123)));
r = await liberar('inst1');
check('un registro que ya tiene su corrección no se vuelve a compensar', [r.json.estado, r.json.devueltos, (commitsTelecom[0] || []).filter((w) => w.update.name.includes('/materialLogs/')).length], ['ENVIADO', 0, 0]);

prepararCasoLiberar({ envioDelOtro: false });
r = await liberar('inst1');
check('sin una orden del otro cliente ya enviada con otro serial no se puede comprobar: no se escribe nada', [r.json.estado, commitsTelecom.length, r.json.mensaje.includes('no puedo comprobar'), inventario.HWTC1A2B3C4D.campos.estado, envio('inst1').estado], ['NO_LIBERADO', 0, true, 'Instalado', 'SERIAL_YA_INSTALADO']);

prepararCasoLiberar({ serialDelOtro: 'HWTC1A2B3C4D' });
r = await liberar('inst1');
check('si el otro cliente se envió con ese mismo serial, el equipo es suyo y no se libera', [r.json.estado, commitsTelecom.length, r.json.mensaje.includes('es de Nancy Pineda')], ['NO_LIBERADO', 0, true]);

prepararCasoLiberar();
envios.nancy = fieldsDe({ ticketId: 'nancy', estado: 'SERIAL_NO_ENCONTRADO', accion: 'instalacion_nueva', codigo: 'IS11', cliente: 'Nancy Pineda', serial: 'HWTC9Z8Y7X6W', apc: 1, upc: 1, dropMetros: 85, finalizadoEn: FIN });
r = await liberar('inst1');
check('una orden del otro cliente que no se llegó a enviar no sirve de prueba', [r.json.estado, commitsTelecom.length], ['NO_LIBERADO', 0]);

prepararCasoLiberar({ clienteEquipo: 'Ana Pérez' });
r = await liberar('inst1');
check('el equipo ya figura con este mismo cliente: no hay nada que liberar', [r.json.estado, commitsTelecom.length, r.json.mensaje.includes('Reintentar')], ['NO_LIBERADO', 0, true]);

prepararCasoLiberar({ estadoEquipo: 'Con Técnico', clienteEquipo: '' });
r = await liberar('inst1');
check('el equipo ya no figura instalado: no hay nada que liberar', [r.json.estado, commitsTelecom.length, r.json.mensaje.includes('Reintentar')], ['NO_LIBERADO', 0, true]);

prepararCasoLiberar();
envios.inst1 = fieldsDe({ ...dec(envios.inst1), estado: 'SERIAL_NO_ENCONTRADO' });
r = await liberar('inst1');
check('solo vale para la alerta "Ya instalado"', [r.json.estado, commitsTelecom.length], ['NO_LIBERADO', 0]);

prepararCasoLiberar({ tecnicoEquipo: 'OTRO TECNICO' });
r = await liberar('inst1');
check('si tras liberar el reintento topa con otra alerta, se dice lo liberado y el motivo, y la alerta nueva queda guardada', [r.json.estado, r.json.mensaje.startsWith('Se liberó el equipo HWTC1A2B3C4D'), r.json.mensaje.includes('otro técnico') || r.json.mensaje.includes('OTRO TECNICO'), envio('inst1').estado, inventario.HWTC1A2B3C4D.campos.estado], ['EQUIPO_OTRO_TECNICO', true, true, 'EQUIPO_OTRO_TECNICO', 'Con Técnico']);

prepararCasoLiberar();
check('liberar es de quienes ven el módulo (todo ADMIN, no un USUARIO ni quien cierra ni un técnico) y pide un envío y un id válido', [(await liberar('inst1', 'usuario-uid')).status, (await liberar('inst1', 'cierra-uid')).status, (await liberar('inst1', 'tecnico-uid')).status, (await liberar('noexiste')).status, (await liberar('../x')).status, commitsTelecom.length], [403, 403, 403, 404, 400, 0]);
reiniciar();
r = await liberar('inst1', 'lf-uid');
check('sin un envío guardado para esa orden: 404 y no escribe nada', [r.status, commitsTelecom.length], [404, 0]);

// 4) Equipo ya instalado a otro cliente
reiniciar();
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Instalado', cliente: 'Otro Cliente' };
r = await enviar('inst1');
check('equipo ya instalado a otro cliente: no se toca y queda alerta', [r.json.estado, commitsTelecom.length, avisos()], ['SERIAL_YA_INSTALADO', 0, 1]);
reiniciar();
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Instalado', cliente: 'Ana Pérez' };
r = await enviar('inst1');
check('equipo instalado a este mismo cliente (un reenvío parcial anterior): se completa', [r.json.estado, commitsTelecom.length], ['ENVIADO', 1]);

// 4b) Solo se descuenta el equipo que figura "Con Técnico"
reiniciar();
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'En Almacén' };
r = await enviar('inst1');
check('equipo que sigue "En Almacén": no se toca nada de la orden y queda alerta con el motivo', [r.json.estado, commitsTelecom.length, envio('inst1').mensaje.includes('En Almacén')], ['EQUIPO_NO_ASIGNADO', 0, true]);
check('y se avisa por push solo una vez', [avisos(), pushes[0].token, (await enviar('inst1'), avisos())], [1, 'tok-lf', 1]);
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Con Técnico' };
r = await reintentar('inst1');
check('cuando el almacén lo asigna al técnico, reintentar lo envía', [r.json.estado, commitsTelecom.length], ['ENVIADO', 1]);
reiniciar();
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Dañado' };
check('cualquier otro estado tampoco se toca', [(await enviar('inst1')).json.estado, commitsTelecom.length], ['EQUIPO_NO_ASIGNADO', 0]);
reiniciar();
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'CON TECNICO' };
check('"Con Técnico" se reconoce sin importar mayúsculas ni tildes', [(await enviar('inst1')).json.estado, commitsTelecom.length], ['ENVIADO', 1]);
reiniciar();
inventario.ZTEG99887766.campos = { serial: 'ZTEG99887766', estado: 'En Almacén' };
check('un cambio de equipo con el equipo nuevo en almacén tampoco se envía', [(await enviar('cambio1')).json.estado, commitsTelecom.length], ['EQUIPO_NO_ASIGNADO', 0]);

reiniciar();
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Instalado', cliente: '  ANA   PEREZ ' };
r = await enviar('inst1');
check('el mismo cliente escrito distinto en su inventario (mayúsculas, sin tilde, espacios) no es "otro cliente"', [r.json.estado, commitsTelecom.length], ['ENVIADO', 1]);

// 4b) Si sus reglas no dejan escribir la auditoría, el descuento del inventario sigue adelante sin ella
reiniciar();
sinPermisoAuditoria = true;
r = await enviar('inst1');
check('sin permiso para auditLogs: se envía igual, con el equipo y el material y sin la auditoría', [r.json.estado, commitsTelecom.length, commitsTelecom[0]?.length, Boolean(escrituraDe(commitsTelecom[0] || [], 'auditLogs'))], ['ENVIADO', 1, 2, false]);
sinPermisoAuditoria = false;

// 5) Cambio de equipo: solo el equipo, sin registro de material
reiniciar();
r = await enviar('cambio1');
check('cambio de equipo: se marca el equipo nuevo como instalado y se audita, sin registro de material', [r.json.estado, commitsTelecom[0].length, commitsTelecom[0][0].update.name.includes('/inventory/inv-2'), Boolean(escrituraDe(commitsTelecom[0], 'materialLogs'))], ['ENVIADO', 2, true, false]);
const auditoriaCambio = dec(escrituraDe(commitsTelecom[0], 'auditLogs').update.fields);
check('cambio de equipo: acción y detalle propios', [auditoriaCambio.accion, auditoriaCambio.usuario, auditoriaCambio.detalle.startsWith('CAMBIO DE EQUIPO: Serial [ZTEG99887766]')], ['Cambio de Equipo', 'Usuario Asignaciones', true]);

// 6) Recableado y visita: solo el material, como avería
reiniciar();
r = await enviar('rec1');
const averia = escrituraDe(commitsTelecom[0], 'materialLogs').update.fields;
check('recableado: el registro de material y la auditoría, sin buscar equipo', [r.json.estado, commitsTelecom[0].length, llamadasTelecom.some((l) => l.url.endsWith(':runQuery'))], ['ENVIADO', 2, false]);
const auditoriaAveria = dec(escrituraDe(commitsTelecom[0], 'auditLogs').update.fields);
check('recableado: la auditoría es una avería con el motivo y su consumo', [auditoriaAveria.accion, auditoriaAveria.detalle], ['Avería', "AVERÍA: 'Ana Pérez' (Recableado - Orden #R1). Téc: 'GERARDO MOLERO'. (Consumo: 1 APC, 1 UPC, 40m Drop)."]);
check('recableado: avería con el motivo pegado al nombre del cliente, sin serial', [dec(averia).grapas, dec(averia).cliente, dec(averia).apc, dec(averia).upc, dec(averia).drop, 'equipoSerial' in averia], ['Avería', 'Ana Pérez (Incidente: Recableado - Orden #R1)', -1, -1, -0.04, false]);
r = await enviar('visita1');
check('visita de conector: avería con sus conectores y sin drop', (({ cliente, apc, upc, drop }) => [cliente, apc, upc, drop])(dec(escrituraDe(commitsTelecom[1], 'materialLogs').update.fields)), ['Ana Pérez (Incidente: Visita de conector interno - Orden #V1)', -2, -1, 0]);
// 6b) Recableado + cambio de equipo: el material de la avería Y el equipo nuevo pasa a Instalado
reiniciar();
r = await enviar('reccambio1');
const materialCambio = dec(escrituraDe(commitsTelecom[0], 'materialLogs').update.fields);
const auditoriaRC = dec(escrituraDe(commitsTelecom[0], 'auditLogs').update.fields);
check('recableado + cambio: marca el equipo nuevo como instalado y descuenta el material de la avería, en el mismo envío',
  [r.json.estado, commitsTelecom[0].length, commitsTelecom[0][0].update.name.includes('/inventory/inv-2'), materialCambio.grapas, materialCambio.equipoSerial, materialCambio.apc, materialCambio.upc, materialCambio.drop],
  ['ENVIADO', 3, true, 'Avería', 'ZTEG99887766', -1, -1, -0.04]);
check('recableado + cambio: la auditoría dice qué equipo se cambió', [auditoriaRC.accion, auditoriaRC.detalle.includes('Equipo cambiado: Serial [ZTEG99887766]')], ['Avería', true]);
reiniciar();
inventario.ZTEG99887766.campos = { serial: 'ZTEG99887766', estado: 'En Almacén' };
r = await enviar('reccambio1');
check('recableado + cambio con el equipo nuevo en almacén: no se envía nada (ni el material) y queda la alerta', [r.json.estado, commitsTelecom.length], ['EQUIPO_NO_ASIGNADO', 0]);
// La avería ya se había enviado sola (sin el cambio de equipo), la orden se corrigió a recableado + cambio y se reenvía (el caso de AN10)
reiniciar();
r = await enviar('rec1');
check('la avería sola se envía primero (sin equipo)', [r.json.estado, commitsTelecom.length, inventario.ZTEG99887766.campos.estado], ['ENVIADO', 1, 'Con Técnico']);
ordenes.rec1 = fieldsDe({ ...recableadoCambio, codigo: 'R1' });
r = await llamar('/inventario/reenviar', 'lf-uid', { ticketId: 'rec1' });
check('al corregirla a recableado + cambio y reenviar, el equipo nuevo pasa a instalado y el material no se descuenta dos veces',
  [r.json.estado, commitsTelecom[1].some((w) => w.update.name.endsWith('/inv-2')), commitsTelecom[1].filter((w) => w.update.name.includes('/materialLogs/')).length, commitsTelecom[1].some((w) => dec(w.update.fields).grapas === 'Corrección')],
  ['ENVIADO', true, 1, false]);

// 6c) Un reenvío no reescribe lo que ya está escrito (su sistema solo deja crear registros: reescribir uno existente da 403 y frena todo el envío; el caso de AN10)
reiniciar();
r = await enviar('rec1');
const primero = dec(escrituraDe(commitsTelecom[0], 'materialLogs').update.fields);
const FIN2 = FIN + 70 * 60 * 1000; // la orden se volvió a finalizar más tarde: otro id de registro
const idSegundo = idRegistro('rec1', FIN2);
// El segundo envío (con el cambio de equipo) ya escribió su material y dejó el equipo instalado; se reenvía otra vez y debe devolver solo el primero.
registrosTelecom[idSegundo] = { ...primero, id: idSegundo, cliente: 'Ana Pérez (Incidente: Recableado + cambio de equipo - Orden #R1)', equipoSerial: 'ZTEG99887766' };
inventario.ZTEG99887766.campos = { serial: 'ZTEG99887766', estado: 'Instalado', cliente: 'Ana Pérez', tecnico: 'GERARDO MOLERO' };
ordenes.rec1 = fieldsDe({ ...recableadoCambio, codigo: 'R1', finalizadoEn: FIN2 });
r = await llamar('/inventario/reenviar', 'lf-uid', { ticketId: 'rec1' });
const escrituras6c = commitsTelecom[1] || [];
check('reenviar con un material ya escrito: no lo reescribe, devuelve el primero con una corrección y no vuelve a tocar el equipo ya instalado',
  [r.json.estado, escrituras6c.some((w) => w.update.name.endsWith(`/materialLogs/${idSegundo}`)), escrituras6c.some((w) => dec(w.update.fields).grapas === 'Corrección'), escrituras6c.some((w) => w.update.name.includes('/inventory/'))],
  ['ENVIADO', false, true, false]);
// y si el material existente es distinto (otros metros), sí se escribe
reiniciar();
r = await enviar('rec1');
registrosTelecom[idSegundo] = { ...primero, id: idSegundo, drop: -0.999 };
ordenes.rec1 = fieldsDe({ ...recableadoCambio, codigo: 'R1', finalizadoEn: FIN2 });
r = await llamar('/inventario/reenviar', 'lf-uid', { ticketId: 'rec1' });
check('si el material ya escrito es distinto de lo que dice la orden, sí se escribe', (commitsTelecom[1] || []).some((w) => w.update.name.endsWith(`/materialLogs/${idSegundo}`)), true);
// y si ya está escrito con lo mismo pero con otro texto de cliente y sin serial (la orden se había enviado antes como avería simple; el caso de AO225): no se reescribe
reiniciar();
const { equipoSerial: _sinSerial, ...sinSerial } = primero;
registrosTelecom[idRegistro('rec1', FIN)] = { ...sinSerial, cliente: 'Ana Pérez (Incidente: Recableado - Orden #R1)' };
ordenes.rec1 = fieldsDe({ ...recableadoCambio, codigo: 'R1' });
r = await enviar('rec1');
check('material ya escrito con otro texto de cliente y sin serial: no se reescribe, pero el equipo sí se instala', [r.json.estado, (commitsTelecom[0] || []).some((w) => w.update.name.includes('/materialLogs/')), (commitsTelecom[0] || []).some((w) => w.update.name.includes('/inventory/'))], ['ENVIADO', false, true]);

check('la sesión del otro sistema se reutiliza entre órdenes (un solo inicio de sesión)', loginsTelecom.length, 1);

// 7) Lo que no corresponde
reiniciar();
check('una orden que aún no está aprobada no envía nada', (await enviar('pre1')).json.estado, 'OMITIDO');
check('una orden de otro tipo no envía nada', (await enviar('otra1')).json.estado, 'OMITIDO');
check('una orden que no existe: 404', (await enviar('nadie')).status, 404);
check('quien no aprueba ni finaliza (un técnico) no puede enviar', (await enviar('inst1', 'tecnico-uid')).status, 403);
check('quien cierra sin ser ADMIN sí puede', (await enviar('inst1', 'cierra-uid')).json.estado, 'ENVIADO');
check('un USUARIO (que finaliza órdenes) sí puede', (await enviar('rec1', 'usuario-uid')).json.estado, 'ENVIADO');
check('ticketId inválido: 400', (await enviar('../x')).status, 400);
check('nada se escribió en el otro sistema por las que no correspondían', commitsTelecom.length, 2);

// 8) Sin la configuración el envío está apagado
reiniciar();
llamadasTelecom = [];
r = await enviar('inst1', 'admin-uid', { ...env, TELECOM_PASSWORD: undefined });
check('sin los secretos el envío está apagado: no escribe, no guarda estado ni avisa', [r.json.estado, llamadasTelecom.length, envio('inst1'), avisos()], ['DESHABILITADO', 0, null, 0]);

// 9) Falla de red del otro sistema: queda PENDIENTE y el cron lo reintenta; tras varios fallos pide ayuda
reiniciar();
comportamientoTelecom = 'caido';
r = await enviar('inst1');
check('si el otro sistema no responde queda PENDIENTE, sin alerta ni aviso', [r.json.estado, envio('inst1').intentos, avisos()], ['PENDIENTE', 1, 0]);
const T0 = Date.parse('2026-10-15T18:00:00Z'); // minuto 0: toca reintentar
check('el cron no reintenta fuera de los cuartos de hora', (await reintentarPendientes(env, depsInventario, Date.parse('2026-10-15T18:05:00Z'))).reintentados, 0);
comportamientoTelecom = 'ok';
check('cuando vuelve, el cron lo envía', [(await reintentarPendientes(env, depsInventario, T0)).reintentados, envio('inst1').estado, envio('inst1').intentos, commitsTelecom.length], [1, 'ENVIADO', 2, 1]);
check('lo ENVIADO ya no se reintenta', (await reintentarPendientes(env, depsInventario, T0)).reintentados, 0);

reiniciar();
comportamientoTelecom = 'caido';
await enviar('inst1');
for (let i = 1; i < MAX_INTENTOS; i++) await reintentarPendientes(env, depsInventario, T0 + i * 900000);
check(`tras ${MAX_INTENTOS} intentos fallidos pasa a ERROR y avisa una vez`, [envio('inst1').estado, envio('inst1').intentos, avisos()], ['ERROR', MAX_INTENTOS, 1]);
check('lo que está en ERROR no se reintenta solo', (await reintentarPendientes(env, depsInventario, T0 + 10 * 900000)).reintentados, 0);
comportamientoTelecom = 'ok';
r = await reintentar('inst1');
check('desde la alerta se puede reintentar a mano (con los intentos de cero)', [r.json.estado, envio('inst1').intentos], ['ENVIADO', 1]);

// 9b) La marca que deja la app al aprobar (sin datos de la orden): si la app no alcanzó a llamar, la recoge el cron
reiniciar();
const marca = (id) => { envios[id] = fieldsDe({ ticketId: id, estado: 'PENDIENTE', intentos: 0 }); };
marca('inst1');
check('una marca sin datos la recoge el cron y envía lo que dice la propia orden', [(await reintentarPendientes(env, depsInventario, T0)).reintentados, envio('inst1').estado, envio('inst1').serial, escrituraDe(commitsTelecom[0], 'materialLogs') ? 'con material' : 'sin material'],
  [1, 'ENVIADO', 'HWTC1A2B3C4D', 'con material']);
reiniciar();
marca('inst1');
r = await enviar('inst1');
check('si la app sí llama, la marca se envía al momento y queda ENVIADO', [r.json.estado, envio('inst1').estado, commitsTelecom.length], ['ENVIADO', 'ENVIADO', 1]);
reiniciar();
marca('fantasma');
await reintentarPendientes(env, depsInventario, T0);
check('una marca de una orden que ya no existe (archivada antes de enviarse) pasa a ERROR y avisa', [envio('fantasma').estado, envio('fantasma').mensaje.includes('archivó'), avisos(), commitsTelecom.length], ['ERROR', true, 1, 0]);
reiniciar();
marca('otra1');
await reintentarPendientes(env, depsInventario, T0);
check('una marca de una orden que no corresponde enviar se borra, sin avisar', [envio('otra1'), avisos(), commitsTelecom.length], [null, 0, 0]);
reiniciar();
marca('pre1');
r = await enviar('pre1');
check('una marca de una orden aún no aprobada se borra al llamar a enviar', [r.json.estado, envio('pre1')], ['OMITIDO', null]);
reiniciar();
marca('inst1'); marca('cambio1'); marca('rec1'); marca('visita1'); marca('otra1'); marca('pre1'); marca('fantasma');
check('el cron procesa de a pocos por vez (el plan gratuito limita las llamadas externas)', (await reintentarPendientes(env, depsInventario, T0)).reintentados <= 5, true);

// 10) Credenciales rechazadas y sesión vencida
reiniciar();
comportamientoTelecom = 'clave-mala';
r = await enviar('inst1');
check('si rechazan la clave queda PENDIENTE con el motivo (no se pierde la orden)', [r.json.estado, envio('inst1').mensaje.includes('INVALID_PASSWORD'), commitsTelecom.length], ['PENDIENTE', true, 0]);
reiniciar();
comportamientoTelecom = 'vencida';
r = await enviar('inst1');
check('si la sesión venció a mitad de camino se renueva y se envía', [r.json.estado, loginsTelecom.length, commitsTelecom.length], ['ENVIADO', 2, 1]);

// 11) El técnico: su nombre en el inventario (el que elige la oficina), que esté en su lista y activo, y que el equipo sea suyo
const orden = (id, tecnico) => { ordenes[id] = fieldsDe({ ...instalacion, estado: 'FINALIZADO', tipoTrabajo: 'INSTALACIÓN', tecnico }); };
reiniciar();
tecnicosNuestros = {};
r = await enviar('inst1');
check('técnico sin nombre elegido en el inventario: no se envía nada (ni el equipo) y queda alerta con el técnico de la orden', [r.json.estado, commitsTelecom.length, llamadasTelecom.some((l) => l.url.endsWith(':runQuery')), envio('inst1').tecnicoOrden, envio('inst1').mensaje.includes('GERARDO MOLERO'), avisos()], ['TECNICO_NO_VINCULADO', 0, false, 'GERARDO MOLERO', true, 1]);
tecnicosNuestros = { 'GERARDO MOLERO': { name: 'GERARDO MOLERO', tecnicoInventario: 'GERARDO MOLERO' } };
check('al elegirlo, reintentar lo envía', [(await reintentar('inst1')).json.estado, commitsTelecom.length], ['ENVIADO', 1]);
reiniciar();
tecnicosNuestros = {};
check('una avería (solo material) tampoco se envía sin el nombre elegido', [(await enviar('rec1')).json.estado, commitsTelecom.length], ['TECNICO_NO_VINCULADO', 0]);

reiniciar();
orden('inst1', 'GERARDO');
tecnicosNuestros = { GERARDO: { name: 'GERARDO', tecnicoInventario: 'GERARDO MOLERO' } };
r = await enviar('inst1');
const logCorto = dec(escrituraDe(commitsTelecom[0], 'materialLogs').update.fields);
const auditoriaCorta = dec(escrituraDe(commitsTelecom[0], 'auditLogs').update.fields);
check('el técnico "GERARDO" de la orden se escribe con el nombre elegido del inventario, en el material y en la auditoría', [r.json.estado, logCorto.tecnico, auditoriaCorta.detalle.includes("Téc: 'GERARDO MOLERO'"), envio('inst1').tecnico, envio('inst1').tecnicoOrden], ['ENVIADO', 'GERARDO MOLERO', true, 'GERARDO MOLERO', 'GERARDO']);

reiniciar();
tecnicosNuestros = { 'GERARDO MOLERO': { name: 'GERARDO MOLERO', tecnicoInventario: 'gerardo  molero' } };
r = await enviar('inst1');
check('el nombre elegido se compara sin mayúsculas ni espacios de más y se escribe como lo tiene el inventario', [r.json.estado, dec(escrituraDe(commitsTelecom[0], 'materialLogs').update.fields).tecnico], ['ENVIADO', 'GERARDO MOLERO']);

reiniciar();
tecnicosNuestros = { 'GERARDO MOLERO': { name: 'GERARDO MOLERO', tecnicoInventario: 'GERARDO' } };
r = await enviar('inst1');
check('un nombre elegido que ya no está en la lista del inventario no se envía (no se inventa una cuenta nueva)', [r.json.estado, commitsTelecom.length, avisos()], ['TECNICO_NO_ENCONTRADO', 0, 1]);

reiniciar();
tecnicosTelecom = [{ nombre: 'GERARDO MOLERO', estado: 'Inactivo' }];
r = await enviar('inst1');
check('técnico activo en Asignaciones pero inactivo en el inventario: no se envía nada hasta confirmarlo, con aviso', [r.json.estado, commitsTelecom.length, envio('inst1').mensaje.includes('Inactivo'), avisos()], ['TECNICO_INACTIVO', 0, true, 1]);
check('mientras siga inactivo, reintentar sigue sin enviar', [(await reintentar('inst1')).json.estado, commitsTelecom.length], ['TECNICO_INACTIVO', 0]);
tecnicosTelecom = [{ nombre: 'GERARDO MOLERO', estado: 'Activo' }];
check('cuando lo activan en el inventario, reintentar lo envía', [(await reintentar('inst1')).json.estado, commitsTelecom.length], ['ENVIADO', 1]);
reiniciar();
tecnicosTelecom = [{ nombre: 'GERARDO MOLERO', estado: 'Inactivo' }];
check('el cron no lo reenvía solo mientras esté inactivo (no es un fallo de red)', [(await enviar('rec1')).json.estado, (await reintentarPendientes(env, depsInventario, T0)).reintentados, commitsTelecom.length], ['TECNICO_INACTIVO', 0, 0]);

reiniciar();
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Con Técnico', tecnico: 'OTRO TECNICO' };
r = await enviar('inst1');
check('equipo asignado a otro técnico en el inventario: no se envía nada y queda alerta con los dos nombres', [r.json.estado, commitsTelecom.length, envio('inst1').mensaje.includes('OTRO TECNICO') && envio('inst1').mensaje.includes('GERARDO MOLERO')], ['EQUIPO_OTRO_TECNICO', 0, true]);
reiniciar();
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Con Técnico', tecnico: 'gerardo molero' };
check('el técnico del equipo se compara sin mayúsculas', (await enviar('inst1')).json.estado, 'ENVIADO');

// Lista de técnicos del inventario, para elegir (solo el usuario del módulo)
reiniciar();
tecnicosTelecom = [{ nombre: 'OTRO TECNICO', estado: 'Activo' }, { nombre: 'ÁNGEL RUIZ', estado: 'Inactivo' }, { nombre: 'GERARDO MOLERO', estado: 'Activo' }];
r = await llamar('/inventario/tecnicos', 'lf-uid', {});
check('el usuario del módulo recibe la lista de técnicos del inventario, ordenada y con su estado', [r.status, r.json.tecnicos.map((x) => [x.nombre, x.activo])], [200, [['ÁNGEL RUIZ', false], ['GERARDO MOLERO', true], ['OTRO TECNICO', true]]]);
check('nadie más la ve: ni otro ADMIN (es de quien elige el nombre de cada técnico), ni un USUARIO', [(await llamar('/inventario/tecnicos', 'admin-uid', {})).status, (await llamar('/inventario/tecnicos', 'usuario-uid', {})).status], [403, 403]);
check('sin los secretos la lista viene vacía y apagada', (await llamar('/inventario/tecnicos', 'lf-uid', {}, { ...env, TELECOM_PASSWORD: undefined })).json, { estado: 'DESHABILITADO', tecnicos: [] });
check('las reglas de Firestore dejan elegir el nombre en el inventario solo a la lista (vinculaInventario; los demás ADMIN no lo ponen ni lo cambian)', [reglas.includes("allow create: if isAdminUser(appId) && (!('tecnicoInventario' in request.resource.data) || vinculaInventario(appId))"), reglas.includes("&& (perfilVinculaInventario(perfil) || !request.resource.data.diff(resource.data).affectedKeys().hasAny(['tecnicoInventario']))"), /function perfilVinculaInventario\(perfil\) \{\s*return perfil\.get\('username', ''\) in \[/.test(reglas)], [true, true, true]);

// Notificaciones para el módulo del otro sistema (syncNotifications)
reiniciar();
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Con Técnico', tecnico: 'OTRO TECNICO' };
await enviar('inst1');
const notif = notificacionesTelecom.map((w) => ({ ruta: w.update.name.split('/public/data/')[1].split('/')[0], campos: dec(w.update.fields) }));
check('una alerta deja un documento en syncNotifications con el formato del otro sistema', [notif.length, notif[0]?.ruta, Object.keys(notif[0]?.campos || {}).sort(), notif[0]?.campos.tipo, notif[0]?.campos.estado, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(notif[0]?.campos.fechaHora)],
  [1, 'syncNotifications', ['estado', 'fechaHora', 'id', 'mensaje', 'tipo'], 'Error de Descuento', 'Pendiente', true]);
check('el mensaje dice la orden, el técnico, el serial y el motivo', ['IS10', "'GERARDO MOLERO'", 'HWTC1A2B3C4D', 'OTRO TECNICO'].map((t) => notif[0].campos.mensaje.includes(t)), [true, true, true, true]);
check('el id del documento es el id numérico y va en el campo id', notificacionesTelecom[0].update.name.endsWith(`/${notif[0].campos.id}`), true);

reiniciar();
await enviar('inst1');
check('un envío correcto no deja notificación', notificacionesTelecom.length, 0);

reiniciar();
sinPermisoNotificaciones = true;
inventario.HWTC1A2B3C4D.campos = { serial: 'HWTC1A2B3C4D', estado: 'Con Técnico', tecnico: 'OTRO TECNICO' };
r = await enviar('inst1');
check('si sus reglas no dejan escribir la notificación, el envío igual queda con su alerta', [r.status, r.json.estado, envio('inst1').estado], [200, 'EQUIPO_OTRO_TECNICO', 'EQUIPO_OTRO_TECNICO']);

console.log(failures ? `\n${failures} prueba(s) fallaron.` : '\nTodas las pruebas pasaron.');
process.exit(failures ? 1 : 0);
