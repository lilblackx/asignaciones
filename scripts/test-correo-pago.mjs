// Prueba el correo del pago al técnico (cf-worker/src/correoPago.js) con Firestore y Resend simulados: quién puede enviarlo, a dónde sale (el correo del perfil del técnico,
// nunca uno que mande la app), el PDF adjunto, el tope de envíos por pago y el registro en correosPagos. También el aviso de Finanzas y la validación del correo en Usuarios.
// No necesita emulador ni credenciales. Uso: `npm run test:correopago`
import { enviarCorreoDePago, correosDelTecnico, correoOculto, nombrePdf, bytesDeBase64, textoCorreo } from '../cf-worker/src/correoPago.js';
import { errorCorreo, avisoCorreoDePago, limpiarCorreo } from '../src/utils/correoTecnico.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}, llegó ${a}`); }
}

const BASE = 'https://firestore.test/documents';
const PDF = Buffer.from('%PDF-1.7 contenido de prueba').toString('base64');
const s = (v) => ({ stringValue: v });

let perfiles; // uid -> campos del perfil
let pagos; // id -> campos del pago
let registros; // id de pago -> campos de correosPagos
let correosResend;
let commits;
let resendFalla;

const respuesta = (cuerpo, status = 200) => new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u === 'https://api.resend.com/emails') {
    correosResend.push({ headers: init.headers, cuerpo: JSON.parse(init.body) });
    return resendFalla ? respuesta({ message: 'dominio no verificado' }, 403) : respuesta({ id: 'correo-1' });
  }
  const [, coleccion, id] = u.match(/\/data\/([^/]+)\/([^/?]+)$/) || [];
  const fuente = coleccion === 'pagosTecnicos' ? pagos : coleccion === 'correosPagos' ? registros : null;
  if (fuente) return fuente[id] ? respuesta({ fields: fuente[id] }) : respuesta('no existe', 404);
  throw new Error(`Llamada inesperada: ${u}`);
};

const deps = {
  getGoogleAccessToken: async () => 'AT',
  docsBase: () => BASE,
  rutaDatos: () => 'artifacts/app/public/data',
  getUserDoc: async (env, at, uid) => (perfiles[uid] ? { fields: perfiles[uid] } : null),
  runQuery: async (env, at, campo, op, valor) => Object.values(perfiles).filter((p) => p[campo]?.stringValue === valor.stringValue).map((fields) => ({ fields })),
  commitFirestore: async (env, at, writes) => { commits.push(writes); },
};
const env = { FIREBASE_PROJECT_ID: 'p', RESEND_API_KEY: 're_x', CORREO_REMITENTE: 'Pagos <pagos@empresa.test>' };

function reiniciar() {
  perfiles = {
    'fin-uid': { role: s('FINANZAS'), username: s('finanzas1'), disabled: { booleanValue: false } },
    'fin2-uid': { role: s('FINANZAS'), username: s('finanzas2'), disabled: { booleanValue: false } },
    'admin-uid': { role: s('ADMIN'), username: s('admin') },
    'tec-uid': { role: s('TECNICO'), tecnicoAsociado: s('JOSE PEREZ'), nombre: s('José Pérez'), correo: s('jose@gmail.com') },
    'tec-viejo': { role: s('TECNICO'), tecnicoAsociado: s('JOSE PEREZ'), disabled: { booleanValue: true }, correo: s('viejo@gmail.com') },
  };
  pagos = { 'pago-1': { tecnico: s('JOSE PEREZ'), por: s('finanzas1'), total: { doubleValue: 50 }, neto: { doubleValue: 45.5 }, creadoEn: { integerValue: String(Date.UTC(2026, 11, 8, 16)) }, anulado: { booleanValue: false } } };
  registros = {};
  correosResend = [];
  commits = [];
  resendFalla = false;
}

async function enviar(uid, cuerpo, entorno = env) {
  const req = new Request('https://worker.test/finanzas/correo-pago', { method: 'POST', body: JSON.stringify(cuerpo) });
  const res = await enviarCorreoDePago(req, entorno, {}, uid, deps, 1000);
  const texto = await res.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* texto de error */ }
  return { status: res.status, json };
}

const cuerpo = { pagoId: 'pago-1', pdf: PDF, nombreArchivo: 'pagos-detallados-jose-perez_2026-12-01_2026-12-08.pdf' };

// 1) Envío normal
reiniciar();
let r = await enviar('fin-uid', cuerpo);
check('envío: responde ENVIADO con el correo oculto', [r.status, r.json], [200, { estado: 'ENVIADO', a: ['j***@gmail.com'] }]);
check('envío: un correo a Resend, solo al perfil activo del técnico', correosResend.map((c) => c.cuerpo.to), [['jose@gmail.com']]);
const c = correosResend[0].cuerpo;
check('envío: remitente, asunto y saludo', [c.from, c.subject, c.text.startsWith('Hola, José Pérez.')], ['Pagos <pagos@empresa.test>', 'Pago del 08/12/2026 45,50$', true]);
check('envío: adjunta el PDF con su nombre', c.attachments[0], { filename: 'pagos-detallados-jose-perez_2026-12-01_2026-12-08.pdf', content: PDF });
check('envío: el logo va en línea y el HTML lo llama por cid, sin imágenes externas', [c.attachments.length, c.attachments[1].content_id, c.attachments[1].content_type, c.html.includes(`src="cid:${c.attachments[1].content_id}"`), /<img[^>]+src="https?:/.test(c.html)], [2, 'logo-network-speed', 'image/png', true, false]);
check('envío: llave de idempotencia por pago y vez', correosResend[0].headers['Idempotency-Key'], 'pago-pago-1-1');
const campos = commits[0][0].update.fields;
check('envío: queda el registro en correosPagos', [commits[0][0].update.name.endsWith('/correosPagos/pago-1'), campos.veces.integerValue, campos.por.stringValue, campos.a.arrayValue.values[0].stringValue], [true, '1', 'finanzas1', 'jose@gmail.com']);

// 2) Permisos
reiniciar();
check('permiso: el ADMIN reenvía un pago que registró otra persona', (await enviar('admin-uid', cuerpo)).json?.estado, 'ENVIADO');
reiniciar();
perfiles['usu-uid'] = { role: s('USUARIO'), username: s('finanzas1') };
check('permiso: otro rol no puede, ni con el mismo usuario del pago', (await enviar('usu-uid', cuerpo)).status, 403);
check('permiso: otro usuario de Finanzas que no registró el pago no puede', (await enviar('fin2-uid', cuerpo)).status, 403);
check('permiso: un usuario sin perfil no puede', (await enviar('nadie', cuerpo)).status, 403);
perfiles['fin-uid'].disabled = { booleanValue: true };
check('permiso: Finanzas deshabilitado no puede', (await enviar('fin-uid', cuerpo)).status, 403);
check('permiso: nada sale a Resend', correosResend.length, 0);

// 3) El destino no sale de la app
reiniciar();
await enviar('fin-uid', { ...cuerpo, to: 'otro@malo.com', correo: 'otro@malo.com' });
check('destino: se ignora un correo mandado por la app', correosResend[0].cuerpo.to, ['jose@gmail.com']);

// 4) Casos que no envían
reiniciar();
delete perfiles['tec-uid'].correo;
check('sin correo: responde SIN_CORREO y no envía', [(await enviar('fin-uid', cuerpo)).json, correosResend.length], [{ estado: 'SIN_CORREO' }, 0]);
reiniciar();
check('apagado: sin RESEND_API_KEY responde DESHABILITADO', (await enviar('fin-uid', cuerpo, { ...env, RESEND_API_KEY: '' })).json, { estado: 'DESHABILITADO' });
check('apagado: sin remitente responde DESHABILITADO', (await enviar('fin-uid', cuerpo, { ...env, CORREO_REMITENTE: '' })).json, { estado: 'DESHABILITADO' });
pagos['pago-1'].anulado = { booleanValue: true };
check('pago anulado: 409', (await enviar('fin-uid', cuerpo)).status, 409);
reiniciar();
check('pago inexistente: 404', (await enviar('fin-uid', { ...cuerpo, pagoId: 'otro' })).status, 404);
check('pagoId inválido: 400', (await enviar('fin-uid', { ...cuerpo, pagoId: '../x' })).status, 400);
check('no es PDF: 400', (await enviar('fin-uid', { ...cuerpo, pdf: Buffer.from('<html>').toString('base64') })).status, 400);
check('PDF de más de 3 MB: 400', (await enviar('fin-uid', { ...cuerpo, pdf: Buffer.alloc(3 * 1024 * 1024 + 10, 37).toString('base64') })).status, 400);
registros['pago-1'] = { veces: { integerValue: '3' } };
check('tope: con 3 envíos responde LIMITE', [(await enviar('fin-uid', cuerpo)).json, correosResend.length], [{ estado: 'LIMITE' }, 0]);
reiniciar();
registros['pago-1'] = { veces: { integerValue: '1' } };
await enviar('fin-uid', cuerpo);
check('reenvío: la segunda vez cuenta 2', [commits[0][0].update.fields.veces.integerValue, correosResend[0].headers['Idempotency-Key']], ['2', 'pago-pago-1-2']);
reiniciar();
resendFalla = true;
r = await enviar('fin-uid', cuerpo);
check('Resend rechaza: NO_ENVIADO y sin registro', [r.json.estado, commits.length], ['NO_ENVIADO', 0]);

// 5) Funciones sueltas
check('correosDelTecnico: sin repetir, sin deshabilitados ni otros roles, en minúscula', correosDelTecnico([
  { fields: { role: s('TECNICO'), correo: s(' Ana@Gmail.com ') } },
  { fields: { role: s('TECNICO'), correo: s('ana@gmail.com') } },
  { fields: { role: s('TECNICO'), correo: s('no-es-correo') } },
  { fields: { role: s('ADMIN'), correo: s('admin@x.com') } },
  { fields: { role: s('TECNICO'), correo: s('b@x.com'), disabled: { booleanValue: true } } },
]), ['ana@gmail.com']);
check('correoOculto', correoOculto('maria@hotmail.com'), 'm***@hotmail.com');
check('nombrePdf: limpia y termina en .pdf', [nombrePdf('../../x y.exe'), nombrePdf(''), nombrePdf('a.pdf')], ['x-y.exe.pdf', 'pago.pdf', 'a.pdf']);
check('bytesDeBase64: rechaza lo que no es base64', [bytesDeBase64('***'), bytesDeBase64(''), bytesDeBase64(123)], [null, null, null]);
check('textoCorreo: escapa el nombre en el HTML', textoCorreo({ neto: 10, creadoEn: Date.UTC(2026, 0, 2, 16) }, '<b>Ana</b>').html.includes('&lt;b&gt;Ana&lt;/b&gt;'), true);
check('textoCorreo: el asunto lleva el monto corto (16$ entero, 16,50$ con centavos) y el cuerpo ya no trae la frase de Finanzas', [textoCorreo({ neto: 16, creadoEn: Date.UTC(2026, 11, 9, 16) }, 'Ana').asunto, textoCorreo({ neto: 16.5, creadoEn: Date.UTC(2026, 11, 9, 16) }, 'Ana').asunto, textoCorreo({ neto: 16, creadoEn: Date.UTC(2026, 11, 9, 16) }, 'Ana').texto.includes('Finanzas')], ['Pago del 09/12/2026 16$', 'Pago del 09/12/2026 16,50$', false]);

check('errorCorreo: vacío vale (quita el correo)', errorCorreo('  '), '');
check('errorCorreo: válido', errorCorreo('Jose.Perez@Gmail.com'), '');
check('errorCorreo: inválidos', [errorCorreo('jose'), errorCorreo('jose@gmail'), errorCorreo('a b@c.com'), errorCorreo(`${'a'.repeat(120)}@x.com`)].map(Boolean), [true, true, true, true]);
check('limpiarCorreo', limpiarCorreo(' Jose@Gmail.COM '), 'jose@gmail.com');
check('avisoCorreoDePago: enviado', avisoCorreoDePago({ estado: 'ENVIADO', a: ['j***@gmail.com'] }, 'Jose Perez'), { type: 'success', text: 'PDF del pago enviado por correo a Jose Perez (j***@gmail.com).' });
check('avisoCorreoDePago: sin correo o envío apagado es un aviso discreto (ámbar, 6 s) que manda a WhatsApp', [avisoCorreoDePago({ estado: 'SIN_CORREO' }, 'Jose Perez'), avisoCorreoDePago({ estado: 'DESHABILITADO' }, 'Jose Perez').type], [{ type: 'aviso', duration: 6000, text: 'Pago registrado. Jose Perez no tiene correo cargado: compártele el PDF por WhatsApp.' }, 'aviso']);
check('avisoCorreoDePago: el límite de envíos sigue en rojo', avisoCorreoDePago({ estado: 'LIMITE' }, 'Jose Perez').type, 'error');
check('avisoCorreoDePago: error deja claro que el pago quedó', [avisoCorreoDePago({ estado: 'ERROR' }, 'Jose Perez').type, avisoCorreoDePago({ estado: 'ERROR' }, 'Jose Perez').text.includes('El pago quedó registrado')], ['error', true]);

if (failures > 0) { console.log(`\n${failures} prueba(s) fallaron.`); process.exit(1); }
check('avisoCorreoDePago: el motivo de Resend sale en el aviso', avisoCorreoDePago({ estado: 'NO_ENVIADO', mensaje: '{"statusCode":403,"message":"The domain is not verified."}' }, 'Jose Perez').text, 'No se pudo enviar el PDF del pago por correo a Jose Perez. Motivo: The domain is not verified. El pago quedó registrado; compártele el PDF por WhatsApp.');
check('avisoCorreoDePago: un motivo que no es JSON sale tal cual', avisoCorreoDePago({ estado: 'ERROR', mensaje: '403 Sin permiso.' }, 'Jose Perez').text.includes('Motivo: 403 Sin permiso. El pago'), true);

console.log('\nTodas las pruebas del correo del pago pasaron.');
