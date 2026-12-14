// Prueba el Worker de notificaciones (cf-worker/src/index.js) con FCM y Firestore simulados:
// el mensaje que sale hacia FCM (datos, prioridad alta, tag, id de la orden), el reintento
// simple si FCM rechaza las opciones de prioridad, y la limpieza de tokens muertos.
// No necesita emulador ni credenciales. Uso: `npm run test:notify`
// (corre con --conditions=workerd para que jose use fetch, como en Cloudflare).
import { SignJWT, exportJWK, exportPKCS8, generateKeyPair } from '../cf-worker/node_modules/jose/dist/browser/index.js';
import worker, { incrementosMensuales } from '../cf-worker/src/index.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}, llegó ${a}`); }
}

const PROJECT = 'proyecto-prueba';
const APP = 'app-prueba';
const DOCS = `projects/${PROJECT}/databases/(default)/documents`;
const USER_DOC = (uid) => `${DOCS}/artifacts/${APP}/public/data/users/${uid}`;

// Claves de prueba: una firma el token del usuario (como Firebase Auth), otra es la cuenta de servicio.
const firebaseKeys = await generateKeyPair('RS256', { extractable: true });
const jwk = { ...(await exportJWK(firebaseKeys.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
const serviceKeys = await generateKeyPair('RS256', { extractable: true });
const serviceAccount = { client_email: 'worker@proyecto-prueba.iam.gserviceaccount.com', private_key: await exportPKCS8(serviceKeys.privateKey) };

const idTokenDe = (uid, authTime = Math.floor(Date.now() / 1000)) => new SignJWT({ auth_time: authTime })
  .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
  .setIssuer(`https://securetoken.google.com/${PROJECT}`)
  .setAudience(PROJECT)
  .setSubject(uid)
  .setIssuedAt()
  .setExpirationTime('1h')
  .sign(firebaseKeys.privateKey);

const env = {
  FIREBASE_PROJECT_ID: PROJECT,
  APP_ID: APP,
  ALLOWED_ORIGINS: 'https://seguimientons-f2026.web.app',
  FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(serviceAccount),
};

// --- Servidores simulados ---
let roles; // uid -> rol del perfil
let conPermisoVentas; // uids con puedeCrearVentas
let busquedas; // filtros de las búsquedas de perfiles (runQuery)
let tokensDelTecnico; // fcmTokens del perfil del técnico destino
let comportamientoFcm; // token -> 'ok' | 'muerto' | 'rechaza-opciones'
let enviosFcm;
let commits;

const respuesta = (cuerpo, status = 200) => new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });

globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.includes('oauth2.googleapis.com/token')) return respuesta({ access_token: 'AT', expires_in: 3600 });
  if (u.includes('securetoken@system.gserviceaccount.com')) return respuesta({ keys: [jwk] });
  if (u.includes('/users/')) {
    const uid = decodeURIComponent(u.split('/users/')[1]);
    if (!roles[uid]) return respuesta('no existe', 404);
    return respuesta({ fields: { role: { stringValue: roles[uid] }, disabled: { booleanValue: false }, puedeCrearVentas: { booleanValue: conPermisoVentas.has(uid) } } });
  }
  if (u.includes(':runQuery')) {
    busquedas.push(JSON.parse(init.body).structuredQuery.where?.fieldFilter);
    return respuesta([{ document: { name: USER_DOC('tecnico-uid'), fields: { fcmTokens: { arrayValue: { values: tokensDelTecnico.map((t) => ({ stringValue: t })) } } } } }]);
  }
  if (u.includes(':commit')) {
    commits.push(JSON.parse(init.body));
    return respuesta({});
  }
  if (u.includes('fcm.googleapis.com')) {
    const { message } = JSON.parse(init.body);
    enviosFcm.push(message);
    const comportamiento = comportamientoFcm[message.token] || 'ok';
    if (comportamiento === 'muerto') return respuesta({ error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }, 404);
    if (comportamiento === 'rechaza-opciones' && message.webpush) return respuesta({ error: { status: 'INVALID_ARGUMENT', message: 'Invalid JSON payload' } }, 400);
    return respuesta({ name: 'ok' });
  }
  throw new Error(`Llamada inesperada: ${u}`);
};

async function enviar(uid, cuerpo) {
  const req = new Request('https://worker.test/', {
    method: 'POST',
    headers: { Authorization: `Bearer ${await idTokenDe(uid)}`, Origin: env.ALLOWED_ORIGINS, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const res = await worker.fetch(req, env);
  const texto = await res.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* respuesta de texto (errores) */ }
  return { status: res.status, json };
}

const aviso = {
  target: { type: 'tecnico', name: 'GERARDO MOLERO' },
  title: 'Nueva asignación',
  body: 'Te asignaron la orden AS9 - Cliente Nuevo.',
  tipo: 'nuevaAsignacion',
  ticketId: 'abc123',
};

function reiniciar() {
  busquedas = [];
  roles = { 'admin-uid': 'ADMIN', 'tecnico-uid': 'TECNICO' };
  conPermisoVentas = new Set();
  tokensDelTecnico = ['tok-bueno'];
  comportamientoFcm = {};
  enviosFcm = [];
  commits = [];
}

// 1) Mensaje normal: datos + prioridad alta + tag + id de la orden
reiniciar();
let r = await enviar('admin-uid', aviso);
check('responde 200 con 1 dispositivo enviado', [r.status, r.json], [200, { sent: 1, dispositivos: 1 }]);
check('un solo envío a FCM', enviosFcm.length, 1);

// Sesión: 24 horas desde que la persona escribió su clave (10 min de margen), y 7 días si es técnico. Aunque el token en sí no haya vencido.
{
  const llamar = async (uid, authTime, cuerpo = aviso) => {
    const req = new Request('https://worker.test/', { method: 'POST', headers: { Authorization: `Bearer ${await idTokenDe(uid, authTime)}`, Origin: env.ALLOWED_ORIGINS, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    const res = await worker.fetch(req, env);
    return { status: res.status, texto: await res.text() };
  };
  const hace = (horas, minutos = 0) => Math.floor(Date.now() / 1000) - horas * 3600 - minutos * 60;
  const dias = (d, minutos = 0) => hace(d * 24, minutos);
  const alOficina = { target: { type: 'oficina' }, title: 'Consulta de cobro', body: 'x', tipo: 'consultaCobro', ticketId: 'abc123' };
  const guardado = { busquedas, roles, conPermisoVentas, tokensDelTecnico, comportamientoFcm, enviosFcm, commits };
  reiniciar();
  const reciente = await llamar('admin-uid', hace(23));
  const enviosAntes = enviosFcm.length;
  const vencido = await llamar('admin-uid', hace(24, 15));
  const sinHora = await llamar('admin-uid', null);
  check('sesión: con el inicio de sesión de hace 23 h el aviso sale', reciente.status, 200);
  check('sesión: la oficina con más de 24 h y 10 min responde 401 y no envía nada', [vencido.status, vencido.texto.includes('sesión venció'), enviosFcm.length - enviosAntes], [401, true, 0]);
  check('sesión: un token sin hora de inicio de sesión responde 401', sinHora.status, 401);
  const tecnico3 = await llamar('tecnico-uid', dias(3), alOficina);
  const tecnico6 = await llamar('tecnico-uid', dias(6, 23 * 60), alOficina);
  const tecnico8 = await llamar('tecnico-uid', dias(8), alOficina);
  check('sesión técnico: con 3 días y con 6 días y 23 h el aviso sale', [tecnico3.status, tecnico6.status], [200, 200]);
  check('sesión técnico: pasados 7 días responde 401', [tecnico8.status, tecnico8.texto.includes('sesión venció')], [401, true]);
  const oficina3 = await llamar('admin-uid', dias(3));
  check('sesión: la oficina con 3 días responde 401 (los 7 días son solo del técnico)', oficina3.status, 401);
  // Una sesión de más de 24 h consulta el rol una vez más; una de menos de 24 h no lo consulta de más.
  const consultasDeRol = [];
  const fetchAnterior = globalThis.fetch;
  globalThis.fetch = async (url, init) => { if (String(url).includes('/users/')) consultasDeRol.push(String(url)); return fetchAnterior(url, init); };
  await llamar('tecnico-uid', hace(1), alOficina);
  const consultasConSesionReciente = consultasDeRol.length;
  consultasDeRol.length = 0;
  await llamar('tecnico-uid', dias(3), alOficina);
  globalThis.fetch = fetchAnterior;
  check('sesión: el Worker consulta una vez el rol de más solo cuando la sesión pasa de 24 h', consultasDeRol.length - consultasConSesionReciente, 1);
  ({ busquedas, roles, conPermisoVentas, tokensDelTecnico, comportamientoFcm, enviosFcm, commits } = guardado);
}

// Tope de llamadas por usuario: si el binding dice que no, 429 sin tocar FCM; si dice que sí, pasa; sin binding, pasa.
{
  const llamadasAlLimitador = [];
  // Usa su propio estado y deja el de la prueba anterior tal cual lo encontró.
  const guardado = { busquedas, roles, conPermisoVentas, tokensDelTecnico, comportamientoFcm, enviosFcm, commits };
  const pedir = async (limitador) => {
    const req = new Request('https://worker.test/', { method: 'POST', headers: { Authorization: `Bearer ${await idTokenDe('admin-uid')}`, Origin: env.ALLOWED_ORIGINS, 'Content-Type': 'application/json' }, body: JSON.stringify(aviso) });
    return (await worker.fetch(req, { ...env, ...(limitador && { LIMITADOR: limitador }) })).status;
  };
  reiniciar();
  const bloqueado = await pedir({ limit: async ({ key }) => { llamadasAlLimitador.push(key); return { success: false }; } });
  check('con el tope superado responde 429 y no envía nada', [bloqueado, enviosFcm.length, llamadasAlLimitador], [429, 0, ['admin-uid']]);
  check('con cupo disponible el aviso sale', await pedir({ limit: async () => ({ success: true }) }), 200);
  ({ busquedas, roles, conPermisoVentas, tokensDelTecnico, comportamientoFcm, enviosFcm, commits } = guardado);
}
check('el mensaje lleva título, texto, tipo, id de la orden y tag', enviosFcm[0].data,
  { title: 'Nueva asignación', body: 'Te asignaron la orden AS9 - Cliente Nuevo.', tag: 'nuevaAsignacion:abc123', ticketId: 'abc123', tipo: 'nuevaAsignacion' });
check('prioridad alta para web y Android, con TTL corto',
  [enviosFcm[0].webpush, enviosFcm[0].android],
  [{ headers: { Urgency: 'high', TTL: '3600' } }, { priority: 'high', ttl: '3600s' }]);
check('es un mensaje solo de datos (sin "notification")', 'notification' in enviosFcm[0], false);

// 2) Un token muerto no cuenta como enviado y se borra del perfil
reiniciar();
tokensDelTecnico = ['tok-bueno', 'tok-muerto'];
comportamientoFcm = { 'tok-muerto': 'muerto' };
r = await enviar('admin-uid', aviso);
check('cuenta solo el dispositivo que sí recibió', [r.status, r.json], [200, { sent: 1, dispositivos: 2 }]);
check('se limpia el token muerto del perfil del técnico', commits.length, 1);
check('la limpieza quita solo ese token y no recrea un perfil borrado', commits[0]?.writes, [{
  transform: { document: USER_DOC('tecnico-uid'), fieldTransforms: [{ fieldPath: 'fcmTokens', removeAllFromArray: { values: [{ stringValue: 'tok-muerto' }] } }] },
  currentDocument: { exists: true },
}]);

// 3) Si FCM rechaza las opciones de prioridad, el aviso sale igual con el mensaje simple
reiniciar();
tokensDelTecnico = ['tok-raro'];
comportamientoFcm = { 'tok-raro': 'rechaza-opciones' };
r = await enviar('admin-uid', aviso);
check('el aviso sale igual tras el reintento simple', [r.status, r.json], [200, { sent: 1, dispositivos: 1 }]);
check('segundo intento sin opciones de prioridad', enviosFcm.map((m) => Boolean(m.webpush || m.android)), [true, false]);
check('un rechazo por opciones no borra el token', commits.length, 0);

// 4) Técnico sin dispositivos: lo informa (sent 0) para que quien asigna lo sepa
reiniciar();
tokensDelTecnico = [];
r = await enviar('admin-uid', aviso);
check('sin dispositivos responde sent 0', [r.status, r.json], [200, { sent: 0, dispositivos: 0 }]);

// 5) Permisos: un técnico no puede avisar a otro técnico, pero sí a los aprobadores
reiniciar();
r = await enviar('tecnico-uid', aviso);
check('un TECNICO no puede avisar a un técnico', r.status, 403);
check('y no se envió nada', enviosFcm.length, 0);


// 6) Consulta de cobro: el técnico avisa a la oficina (ADMIN y USUARIO), sin duplicar a nadie
reiniciar();
roles['usuario-uid'] = 'USUARIO';
r = await enviar('tecnico-uid', { target: { type: 'oficina' }, title: 'Consulta de cobro', body: 'GERARDO pregunta el cobro del recableado de AS9 (250 m).', tipo: 'consultaCobro', ticketId: 'abc123' });
check('un TECNICO puede avisar a la oficina', [r.status, r.json], [200, { sent: 1, dispositivos: 1 }]);
check('busca a los ADMIN y a los USUARIO', busquedas.map((f) => [f.field.fieldPath, f.value.stringValue]).sort(), [['role', 'ADMIN'], ['role', 'USUARIO']]);
check('un mismo perfil que sale en las dos búsquedas recibe un solo aviso', enviosFcm.length, 1);
check('el aviso lleva el tipo de la consulta', enviosFcm[0]?.data.tipo, 'consultaCobro');
reiniciar();
r = await enviar('tecnico-uid', aviso);
check('pero sigue sin poder avisar a un técnico', r.status, 403);

// 7) Nueva venta: una PROMOTORA con permiso avisa a la oficina, y solo a eso
reiniciar();
roles['usuario-uid'] = 'USUARIO';
roles['promotora-uid'] = 'PROMOTORA';
const avisoVenta = { target: { type: 'oficina' }, title: 'Nueva venta', body: '', tipo: 'nuevaVenta', ticketId: 'v1' };
r = await enviar('promotora-uid', avisoVenta);
check('una PROMOTORA sin permiso de crear ventas no avisa', r.status, 403);
conPermisoVentas.add('promotora-uid');
r = await enviar('promotora-uid', avisoVenta);
check('una PROMOTORA con permiso avisa a la oficina de la venta nueva', [r.status, r.json], [200, { sent: 1, dispositivos: 1 }]);
check('el aviso lleva el tipo y la orden', [enviosFcm[0]?.data.tipo, enviosFcm[0]?.data.ticketId], ['nuevaVenta', 'v1']);
reiniciar();
roles['promotora-uid'] = 'PROMOTORA';
conPermisoVentas.add('promotora-uid');
check('con permiso, no puede avisar a un técnico', (await enviar('promotora-uid', aviso)).status, 403);
check('ni a los aprobadores', (await enviar('promotora-uid', { ...avisoVenta, target: { type: 'aprobadores' } })).status, 403);
check('ni mandar otro tipo de aviso a la oficina', (await enviar('promotora-uid', { ...avisoVenta, tipo: 'consultaCobro' })).status, 403);

// 8) Pago y adelanto: FINANZAS le avisa a un técnico, y solo eso
reiniciar();
roles['finanzas-uid'] = 'FINANZAS';
const avisoPago = { target: { type: 'tecnico', name: 'GERARDO MOLERO' }, title: 'Pago recibido', body: 'Se te registró un pago de 54,00 $ por 3 órdenes.', tipo: 'pagoTecnico' };
r = await enviar('finanzas-uid', avisoPago);
check('FINANZAS avisa a un técnico de su pago', [r.status, r.json], [200, { sent: 1, dispositivos: 1 }]);
check('el aviso lleva el tipo del pago y no abre ninguna orden', [enviosFcm[0]?.data.tipo, enviosFcm[0]?.data.ticketId], ['pagoTecnico', undefined]);
reiniciar();
roles['finanzas-uid'] = 'FINANZAS';
check('FINANZAS avisa también de un adelanto', (await enviar('finanzas-uid', { ...avisoPago, title: 'Adelanto registrado', tipo: 'adelantoTecnico' })).status, 200);
check('FINANZAS avisa también de un descuento', (await enviar('finanzas-uid', { ...avisoPago, title: 'Descuento registrado', tipo: 'descuentoTecnico' })).status, 200);
check('pero no puede mandar el aviso de una asignación a un técnico', (await enviar('finanzas-uid', { ...avisoPago, tipo: 'nuevaAsignacion' })).status, 403);
check('ni avisar a la oficina ni a los aprobadores', [(await enviar('finanzas-uid', { ...avisoPago, target: { type: 'oficina' } })).status, (await enviar('finanzas-uid', { ...avisoPago, target: { type: 'aprobadores' } })).status], [403, 403]);
check('ni sin tipo', (await enviar('finanzas-uid', { ...avisoPago, tipo: undefined })).status, 403);
check('no se envió nada de lo rechazado', enviosFcm.length, 2);

// 9) Cobro de un cliente: quien finaliza la orden (ADMIN, USUARIO o quien cierra) le avisa a ADMINISTRACION (y solo a ADMINISTRACION) que hay un cobro por cargar
reiniciar();
roles['admon-uid'] = 'ADMINISTRACION';
roles['usuario-uid'] = 'USUARIO';
roles['finanzas-uid'] = 'FINANZAS';
const avisoPagoCliente = { target: { type: 'administracion' }, title: 'Cobro por cargar', body: 'AO7 · Ana Pérez · 5.696 Bs', tipo: 'pagoCliente', ticketId: 't-pago' };
r = await enviar('admin-uid', avisoPagoCliente);
check('el ADMIN que finaliza una orden avisa a Administración de su cobro', [r.status, r.json], [200, { sent: 1, dispositivos: 1 }]);
check('también USUARIO y quien cierra (o un técnico de una versión vieja de la app)', [(await enviar('usuario-uid', avisoPagoCliente)).status, (await enviar('tecnico-uid', avisoPagoCliente)).status], [200, 200]);
check('la búsqueda de destinos es por el rol ADMINISTRACION (no por el ADMIN ni la oficina)', busquedas.at(-1), { field: { fieldPath: 'role' }, op: 'EQUAL', value: { stringValue: 'ADMINISTRACION' } });
check('el aviso lleva su tipo y la orden', [enviosFcm[0]?.data.tipo, enviosFcm[0]?.data.ticketId], ['pagoCliente', 't-pago']);
check('nadie manda otro tipo de aviso a Administración', (await enviar('tecnico-uid', { ...avisoPagoCliente, tipo: 'nuevaAsignacion' })).status, 403);
check('ni sin tipo', (await enviar('tecnico-uid', { ...avisoPagoCliente, tipo: undefined })).status, 403);
check('Finanzas y la propia Administración no avisan a Administración', [(await enviar('finanzas-uid', avisoPagoCliente)).status, (await enviar('admon-uid', avisoPagoCliente)).status], [403, 403]);
check('no se envió nada de lo rechazado (solo los tres avisos permitidos)', enviosFcm.length, 3);

// --- Cierre automático: las instalaciones dejan un resumen liviano para la promotora ---
const fetchBase = globalThis.fetch;
const HOY = 'Tue Oct 13 2026';
const AHORA = Date.parse('2026-10-13T22:05:00-04:00'); // martes 10:05 pm en Caracas
const ticketDoc = (id, campos) => ({ name: `${DOCS}/artifacts/${APP}/public/data/tickets/${id}`, fields: Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }])) });
const FINALIZADAS = [
  ticketDoc('t-inst', { codigo: 'IO5', nombre: 'Ana Pérez', cedula: '12.345.678', tipoDocumento: 'V', direccion: 'Calle 1', tecnico: 'GERARDO MOLERO', estado: 'FINALIZADO', tipoTrabajo: 'INSTALACIÓN', createdAt: 1000, finalizadoEn: 2000, serial: 'SECRETO123', cobroBs: '400', plantillaOriginal: '*Nap:*\n*Promotora:* alexis añez \n*Fuente:* x' }),
  ticketDoc('t-averia', { codigo: 'AS7', nombre: 'Luis', estado: 'FINALIZADO', tipoTrabajo: 'AVERÍA', createdAt: 1500 }),
];
const CANCELADAS = [ticketDoc('t-cancel', { codigo: 'IO6', nombre: 'ROSA DE LA CRUZ', direccion: 'CALLE 5 CASA 10b', estado: 'CANCELADO', tipoTrabajo: 'INSTALACIÓN', createdAt: 1200, promotora: 'Sariana', motivoCancelacion: '  El cliente | ya no  quiere el servicio ' })];
const VENCIDA = { name: `${DOCS}/artifacts/${APP}/public/data/historialInstalaciones/vieja`, fields: { archivadoEn: { integerValue: String(AHORA - 40 * 86400000) } } };
const ESTACION_VIEJA = { name: `${DOCS}/artifacts/${APP}/public/data/estaciones/equipoviejo12345`, fields: { ultimaSenal: { integerValue: String(AHORA - 45 * 86400000) } } };
const consultas = [];
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.includes('/config/cierreAutomatico') && (init.method || 'GET') === 'GET') {
    return respuesta({ fields: { activo: { booleanValue: true }, hora: { stringValue: '22:00' }, dias: { arrayValue: { values: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ integerValue: String(d) })) } }, actualizadoEn: { integerValue: '1' } } });
  }
  if (u.includes('/config/cierreAutomatico')) return respuesta({});
  if (u.includes(':runQuery')) {
    const q = JSON.parse(init.body).structuredQuery;
    consultas.push(q);
    const col = q.from[0].collectionId;
    if (col === 'tickets') return respuesta((q.where.fieldFilter.value.stringValue === 'FINALIZADO' ? FINALIZADAS : CANCELADAS).map((document) => ({ document })));
    if (col === 'historialInstalaciones') return respuesta([{ document: VENCIDA }]);
    if (col === 'estaciones') return respuesta([{ document: ESTACION_VIEJA }]);
    return respuesta([{}]); // aprobadores: nadie a quien avisar
  }
  return fetchBase(url, init);
};
reiniciar();
const { cierreAutomatico } = await import('../cf-worker/src/index.js');
const resultado = await cierreAutomatico(env, AHORA);
check('el cierre automático corre', [resultado.ejecutado, resultado.finalizadas, resultado.canceladas], [true, 2, 1]);
const escrituras = commits.flatMap((c) => c.writes || []);
const historial = escrituras.filter((w) => w.update?.name.includes('/historialInstalaciones/'));
check('guarda el historial solo de las instalaciones (finalizada y cancelada), no de las averías',
  historial.map((w) => w.update.name.split('/').pop()).sort(), ['t-cancel', 't-inst']);
const dePrueba = historial.find((w) => w.update.name.endsWith('/t-inst'))?.update.fields;
check('el resumen lleva lo que ve la promotora', [dePrueba?.codigo, dePrueba?.nombre, dePrueba?.cedula, dePrueba?.direccion, dePrueba?.tecnico, dePrueba?.estado],
  [{ stringValue: 'IO5' }, { stringValue: 'Ana Pérez' }, { stringValue: '12.345.678' }, { stringValue: 'Calle 1' }, { stringValue: 'GERARDO MOLERO' }, { stringValue: 'FINALIZADO' }]);
check('y las fechas: creada, finalizada y archivada', [dePrueba?.creadaEn, dePrueba?.finalizadoEn, dePrueba?.archivadoEn],
  [{ integerValue: '1000' }, { integerValue: '2000' }, { integerValue: String(AHORA) }]);
check('el resumen NO lleva datos técnicos ni de cobro', Object.keys(dePrueba || {}).sort(),
  ['archivadoEn', 'canceladaEn', 'cedula', 'codigo', 'creadaEn', 'direccion', 'estado', 'falla', 'finalizadoEn', 'motivoCancelacion', 'nombre', 'planNombre', 'plantillaFinal', 'promotora', 'promotoraClave', 'tecnico', 'tipoDocumento', 'tipoTrabajo']);
check('el motivo de la cancelación pasa limpio al historial de ventas; el de una finalizada va vacío', [historial.find((w) => w.update.name.endsWith('/t-cancel'))?.update.fields.motivoCancelacion, dePrueba?.motivoCancelacion], [{ stringValue: 'El cliente / ya no quiere el servicio' }, { stringValue: '' }]);
check('la promotora sale de la plantilla si la orden no la guardó', [dePrueba?.promotora, dePrueba?.promotoraClave], [{ stringValue: 'Alexis Añez' }, { stringValue: 'alexis anez' }]);
const canceladaDoc = historial.find((w) => w.update.name.endsWith('/t-cancel'))?.update.fields;
check('y se usa la que la orden ya trae', [canceladaDoc?.promotora, canceladaDoc?.promotoraClave], [{ stringValue: 'Sariana' }, { stringValue: 'sariana' }]);
check('el nombre y la dirección entran al historial normalizados (el cierre automático los arregla al archivar)', [canceladaDoc?.nombre, canceladaDoc?.direccion], [{ stringValue: 'Rosa de la Cruz' }, { stringValue: 'Calle 5 Casa 10B' }]);
check('una instalación sin fecha de finalizado guarda null', historial.find((w) => w.update.name.endsWith('/t-cancel'))?.update.fields.finalizadoEn, { nullValue: null });
check('borra del historial lo de más de 30 días', escrituras.filter((w) => w.delete?.includes('/historialInstalaciones/')).map((w) => w.delete.split('/').pop()), ['vieja']);
const corte = consultas.find((q) => q.from[0].collectionId === 'historialInstalaciones')?.where.fieldFilter;
check('la limpieza pide lo anterior a hoy menos 30 días', [corte?.field.fieldPath, corte?.op, corte?.value.integerValue], ['archivadoEn', 'LESS_THAN', String(AHORA - 30 * 86400000)]);
check('borra las estaciones que llevan más de 30 días sin dar señal', escrituras.filter((w) => w.delete?.includes('/estaciones/')).map((w) => w.delete.split('/').pop()), ['equipoviejo12345']);
const corteEstaciones = consultas.find((q) => q.from[0].collectionId === 'estaciones')?.where.fieldFilter;
check('la limpieza de estaciones pide lo anterior a hoy menos 30 días', [corteEstaciones?.field.fieldPath, corteEstaciones?.op, corteEstaciones?.value.integerValue], ['ultimaSenal', 'LESS_THAN', String(AHORA - 30 * 86400000)]);
const reportes = escrituras.filter((w) => w.update?.name.includes('/reports/'));
check('el cierre guarda UN solo reporte con todo (finalizadas, canceladas y también la avería)', [reportes.length, reportes[0]?.update.fields.tipoReporte, reportes[0]?.update.fields.ticketsDetalle.arrayValue.values.length], [1, { stringValue: 'CIERRE' }, 3]);
check('el reporte lleva el total y cuántas finalizadas y canceladas', [reportes[0]?.update.fields.total, reportes[0]?.update.fields.finalizadas, reportes[0]?.update.fields.canceladas], [{ integerValue: '3' }, { integerValue: '2' }, { integerValue: '1' }]);
const totales = escrituras.filter((w) => w.update?.name.includes('/estadisticasMensuales/'));
check('suma los totales del mes: una instalación finalizada y una cancelada, en el mes del cierre (la avería que no es LOS no cuenta)',
  totales.map((w) => [w.update.name.split('/').pop(), w.updateTransforms.map((t) => [t.fieldPath, t.increment.integerValue])]),
  [['2026-10', [['instalacionesFinalizadas', '1'], ['instalacionesCanceladas', '1']]]]);
check('los totales solo suman: máscara vacía (no pisan lo ya contado) y sin campos propios', totales.every((w) => w.updateMask.fieldPaths.length === 0 && Object.keys(w.update.fields).length === 0), true);
const primerCommit = commits.find((c) => c.writes?.some((w) => w.update?.name.includes('/reports/')))?.writes || [];
check('los totales van en el mismo commit que el reporte y los borrados (todo o nada)', [primerCommit.some((w) => w.update?.name.includes('/estadisticasMensuales/')), primerCommit.some((w) => w.delete)], [true, true]);
const campoInt = (n) => ({ integerValue: String(n) });
const OCT_31 = Date.parse('2026-10-31T23:30:00-04:00'); // a las 23:30 en Caracas (ya es 1 de noviembre en UTC)
const CIERRE_1_NOV = Date.parse('2026-11-01T22:00:00-04:00');
const conFin = (finalizadoEn, extra = {}) => ({ fields: { tipoTrabajo: { stringValue: 'INSTALACIÓN' }, ...(finalizadoEn ? { finalizadoEn: campoInt(finalizadoEn) } : {}), ...extra } });
check('cada orden cuenta en el mes en que se finalizó, en hora de Caracas (aunque se archive al mes siguiente)', incrementosMensuales([conFin(OCT_31), conFin(CIERRE_1_NOV - 3600000)], 'FINALIZADO', CIERRE_1_NOV),
  { '2026-10': { instalacionesFinalizadas: 1 }, '2026-11': { instalacionesFinalizadas: 1 } });
check('sin fecha de finalización creíble (ausente, muy vieja o futura) cuenta en el mes del cierre', incrementosMensuales([conFin(0), conFin(2000), conFin(CIERRE_1_NOV + 86400000)], 'FINALIZADO', CIERRE_1_NOV), { '2026-11': { instalacionesFinalizadas: 3 } });
check('las averías LOS y las canceladas tienen su propio contador, y otras averías no cuentan', [
  incrementosMensuales([{ fields: { tipoTrabajo: { stringValue: 'AVERÍA' }, falla: { stringValue: 'LOS' } } }, { fields: { tipoTrabajo: { stringValue: 'AVERÍA' }, falla: { stringValue: 'Sin señal' } } }], 'FINALIZADO', CIERRE_1_NOV),
  incrementosMensuales([{ fields: { tipoTrabajo: { stringValue: 'AVERÍA' }, falla: { stringValue: 'LOS' } }, }, conFin(0)], 'CANCELADO', CIERRE_1_NOV),
], [{ '2026-11': { losResueltas: 1 } }, { '2026-11': { losCanceladas: 1, instalacionesCanceladas: 1 } }]);

// --- Cron: lo que no debe costar nada ---
const peticiones = [];
globalThis.fetch = async (url, init = {}) => { peticiones.push(String(url)); return globalThis.fetchDelCierre(url, init); };
globalThis.fetchDelCierre = async (url, init = {}) => {
  const u = String(url);
  if (u.includes('/config/cierreAutomatico')) return respuesta({ fields: { activo: { booleanValue: true }, hora: { stringValue: '22:00' }, dias: { arrayValue: { values: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ integerValue: String(d) })) } }, actualizadoEn: { integerValue: '1' } } });
  return fetchBase(url, init);
};
const { actualizarTasaBcv: tasaDelDia, cierreAutomatico: cierreFresco } = await import('../cf-worker/src/index.js?fresco');
const MANANA_TEMPRANO = Date.parse('2026-10-14T06:00:00-04:00');
check('antes de la hora de la tasa no hace ninguna petición (ni token ni lectura)', [(await tasaDelDia(env, MANANA_TEMPRANO)).actualizada, peticiones.length], [false, 0]);
const MEDIODIA = Date.parse('2026-10-14T12:00:00-04:00');
await Promise.all([cierreFresco(env, MEDIODIA), cierreFresco(env, MEDIODIA), cierreFresco(env, MEDIODIA)]);
check('tareas que arrancan juntas comparten un solo token de Google', peticiones.filter((u) => u.includes('oauth2.googleapis.com/token')).length, 1);
// Si hoy ya se hizo el cierre manual (cierreManualFecha), el automático de hoy no corre; mañana sí.
{
  const { debeEjecutar } = await import('../cf-worker/src/index.js');
  const config = { activo: true, hora: '22:00', dias: [0, 1, 2, 3, 4, 5, 6], actualizadoEn: 1 };
  check('sin cierre manual hoy, el automático toca a su hora', debeEjecutar(config, AHORA)?.fecha, '2026-10-13');
  check('con el cierre manual de hoy hecho, el automático de hoy no corre', debeEjecutar({ ...config, cierreManualFecha: '2026-10-13' }, AHORA), null);
  check('un cierre manual de otro día no lo frena', debeEjecutar({ ...config, cierreManualFecha: '2026-10-12' }, AHORA)?.fecha, '2026-10-13');
  check('y al día siguiente vuelve a tocar aunque ayer se cerrara a mano', debeEjecutar({ ...config, cierreManualFecha: '2026-10-13' }, AHORA + 86400000)?.fecha, '2026-10-14');
}
// El cierre no archiva las finalizadas a las que les falta el pago del cliente: se quedan vivas para que el técnico las registre.
{
  const { ordenPlana, cierreAutomatico: cierreConPago } = await import('../cf-worker/src/index.js?pago');
  const AHORA_PAGO = Date.parse('2026-11-12T22:05:00-04:00');
  const FIN = Date.parse('2026-11-11T18:00:00-04:00');
  const orden = (id, extra = {}) => ({ name: `${DOCS}/artifacts/${APP}/public/data/tickets/${id}`, fields: { codigo: { stringValue: id }, estado: { stringValue: 'FINALIZADO' }, tipoTrabajo: { stringValue: 'INSTALACIÓN' }, tecnico: { stringValue: 'REINEL' }, createdAt: { integerValue: '1000' }, finalizadoEn: { integerValue: String(FIN) }, ...extra } });
  const conPagoMapa = { pagoCliente: { mapValue: { fields: { tipo: { stringValue: 'DESPUES' }, nota: { stringValue: 'paga después' }, pago: { nullValue: null } } } } };
  const SIN_PAGO = orden('IN55');
  const CON_PAGO = orden('IN60', conPagoMapa);
  const ANTES_DEL_PAGO = orden('IN10', { finalizadoEn: { integerValue: String(Date.parse('2026-11-09T12:00:00-04:00')) } });
  check('ordenPlana entiende mapas y nulos de la orden', [ordenPlana(CON_PAGO).pagoCliente, ordenPlana(CON_PAGO).id], [{ tipo: 'DESPUES', nota: 'paga después', pago: null }, 'IN60']);
  const comprometidas = [];
  globalThis.fetchDelCierre = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('/config/cierreAutomatico') && (init.method || 'GET') === 'GET') return respuesta({ fields: { activo: { booleanValue: true }, hora: { stringValue: '22:00' }, dias: { arrayValue: { values: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ integerValue: String(d) })) } }, actualizadoEn: { integerValue: '1' } } });
    if (u.includes('/config/cierreAutomatico')) return respuesta({});
    if (u.includes(':runQuery')) {
      const q = JSON.parse(init.body).structuredQuery;
      if (q.from[0].collectionId === 'tickets') return respuesta((q.where.fieldFilter.value.stringValue === 'FINALIZADO' ? [SIN_PAGO, CON_PAGO, ANTES_DEL_PAGO] : []).map((document) => ({ document })));
      return respuesta([{}]);
    }
    return fetchBase(url, init);
  };
  reiniciar();
  const cierre = await cierreConPago(env, AHORA_PAGO);
  comprometidas.push(...commits.flatMap((c) => c.writes || []).filter((w) => w.delete?.includes('/tickets/')).map((w) => w.delete.split('/').pop()));
  check('el cierre archiva la que ya tiene pago y la anterior a que se pidiera, y deja viva la que falta', [cierre.finalizadas, comprometidas.sort()], [2, ['IN10', 'IN60']]);

  // Las fotos: una instalación pagada pero sin sus 7 fotos tampoco se archiva (el caso de la IN101, archivada sin ellas por el cierre automático).
  const DESPUES_DE_PEDIRLAS = { integerValue: String(Date.parse('2026-11-26T18:35:00-04:00')) };
  const fotos = (id) => ({ detallesOrden: { mapValue: { fields: { subidoEn: DESPUES_DE_PEDIRLAS, subidoPor: { stringValue: 'reinel' }, fotos: { arrayValue: { values: [1, 2, 3, 4, 5, 6, 7].map((i) => ({ mapValue: { fields: { ruta: { stringValue: `ordenes/${id}/0${i}-a.jpg` }, bytes: { integerValue: '1000' } } } })) } } } } } });
  const SIN_FOTOS = orden('IN101', { ...conPagoMapa, finalizadoEn: DESPUES_DE_PEDIRLAS });
  const CON_FOTOS = orden('IN107', { ...conPagoMapa, finalizadoEn: DESPUES_DE_PEDIRLAS, ...fotos('IN107') });
  const AVERIA = orden('AN1', { tipoTrabajo: { stringValue: 'AVERÍA' }, finalizadoEn: DESPUES_DE_PEDIRLAS });
  const { cierreAutomatico: cierreConFotos } = await import('../cf-worker/src/index.js?fotos');
  globalThis.fetchDelCierre = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('/config/cierreAutomatico') && (init.method || 'GET') === 'GET') return respuesta({ fields: { activo: { booleanValue: true }, hora: { stringValue: '22:00' }, dias: { arrayValue: { values: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ integerValue: String(d) })) } }, actualizadoEn: { integerValue: '1' } } });
    if (u.includes('/config/cierreAutomatico')) return respuesta({});
    if (u.includes(':runQuery')) {
      const q = JSON.parse(init.body).structuredQuery;
      if (q.from[0].collectionId === 'tickets') return respuesta((q.where.fieldFilter.value.stringValue === 'FINALIZADO' ? [SIN_FOTOS, CON_FOTOS, AVERIA] : []).map((document) => ({ document })));
      return respuesta([{}]);
    }
    return fetchBase(url, init);
  };
  reiniciar();
  const conFotos = await cierreConFotos(env, Date.parse('2026-11-27T22:05:00-04:00'));
  const borradas = commits.flatMap((c) => c.writes || []).filter((w) => w.delete?.includes('/tickets/')).map((w) => w.delete.split('/').pop());
  check('el cierre deja viva la instalación pagada sin fotos; archiva la que tiene las 7 y la avería', [conFotos.finalizadas, borradas.sort()], [2, ['AN1', 'IN107']]);
}
// Tasa del euro: si DolarAPI trae un valor imposible (1.006 en vez de 1.006,03) se rechaza, queda la anterior y se avisa una vez por día.
{
  const { tasaEuroPlausible } = await import('../cf-worker/src/index.js');
  check('el euro de 1.006,03 Bs con el dólar a 894,89 es creíble', tasaEuroPlausible(1006.03, 894.8876), true);
  check('el euro en 1.006 (mal leído como 1,006) con el dólar a 894,89 se rechaza', tasaEuroPlausible(1.006, 894.8876), false);
  check('sin tasa del dólar con qué comparar, se rechaza', [tasaEuroPlausible(1006.03, NaN), tasaEuroPlausible(NaN, 894), tasaEuroPlausible(0, 894)], [false, false, false]);

  let configTasa; let cotizaciones; let guardadosTasa; let avisosTasa;
  globalThis.fetchDelCierre = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('/config/tasaBcv')) {
      if (init.method === 'PATCH') { guardadosTasa.push(JSON.parse(init.body).fields); return respuesta({}); }
      return configTasa ? respuesta({ fields: configTasa }) : respuesta('no existe', 404);
    }
    if (u.includes('dolarapi.com')) return respuesta(cotizaciones);
    if (u.includes('fcm.googleapis.com')) { avisosTasa.push(JSON.parse(init.body).message.notification?.title ?? JSON.parse(init.body).message.data?.title); return respuesta({ name: 'ok' }); }
    return fetchBase(url, init);
  };
  const oficial = (moneda, promedio) => ({ moneda, fuente: 'oficial', promedio });
  const HOY_10AM = Date.parse('2026-11-05T10:00:00-04:00');
  const ayer = { tasa: { doubleValue: 1000 }, montoBaseEUR: { integerValue: '1' }, actualizadoEn: { integerValue: String(HOY_10AM - 86400000) } };

  reiniciar(); guardadosTasa = []; avisosTasa = []; configTasa = ayer; cotizaciones = [oficial('USD', 894.8876), oficial('EUR', 1.006)];
  const malaPrimera = await tasaDelDia(env, HOY_10AM);
  check('con el euro mal leído no guarda la tasa (queda la de ayer)', [malaPrimera.actualizada, malaPrimera.rechazada, guardadosTasa.some((f) => 'tasa' in f)], [false, true, false]);
  check('deja marcado que hoy ya se avisó y avisa a los aprobadores', [guardadosTasa[0]?.rechazoAvisado, avisosTasa.length > 0], [{ stringValue: '2026-11-05' }, true]);
  guardadosTasa = []; avisosTasa = []; configTasa = { ...ayer, rechazoAvisado: { stringValue: '2026-11-05' } };
  await tasaDelDia(env, HOY_10AM + 300000);
  check('el reintento del siguiente cron no vuelve a avisar ni a guardar nada', [guardadosTasa.length, avisosTasa.length], [0, 0]);
  guardadosTasa = []; configTasa = ayer; cotizaciones = [oficial('USD', 894.8876), oficial('EUR', 1006.03)];
  const buena = await tasaDelDia(env, HOY_10AM);
  check('con la tasa bien leída sí la guarda, redondeada a 2 decimales', [buena.actualizada, guardadosTasa[0]?.tasa, guardadosTasa[0]?.fuente], [true, { doubleValue: 1006.03 }, { stringValue: 'automatica' }]);
}
delete globalThis.fetchDelCierre;
globalThis.fetch = fetchBase;

console.log(failures ? `\n${failures} prueba(s) fallaron.` : '\nTodas las pruebas pasaron.');
process.exit(failures ? 1 : 0);
