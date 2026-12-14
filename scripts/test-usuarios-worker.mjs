// Prueba los cambios a las cuentas de usuarios por el Worker (/admin/update-user) con Firestore y Auth simulados, y que hacen lo mismo que hacía la app al escribir el perfil directo.
//   1) Equivalencia: para cada rol, técnico, nombres y casilla, los campos que calcula cambiosDeUsuario son exactamente los que escribía la app antes (se copian aquí como referencia).
//   2) El Worker: solo un administrador activo; rechaza lo inválido; escribe solo los campos del cambio con la marca de la versión leída; anota el cambio; no deja al sistema sin administradores.
//   3) Alta y cambio de clave: siguen funcionando aunque el historial falle.
// No necesita emulador ni credenciales. Uso: `npm run test:usuariosworker` (corre con --conditions=workerd para que jose use fetch, como en Cloudflare).
import { readFileSync } from 'node:fs';
import { SignJWT, exportJWK, exportPKCS8, generateKeyPair } from '../cf-worker/node_modules/jose/dist/browser/index.js';
import worker from '../cf-worker/src/index.js';
import { ACCIONES_USUARIO, ROLES_ASIGNABLES, cambiosDeUsuario, conPermisos, quitaUnAdministrador } from '../src/utils/cambiosUsuario.js';
import { cierreForzado } from '../src/utils/sesion.js';
import { PLANTILLAS, permisosDe } from '../src/utils/permisos.js';
import { parseNombresPromotora } from '../src/utils/promotora.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}
const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');

// ---------------------------------------------------------------------------
// 1) Lo que escribía la app antes (useUsers.js en 4637236), copiado tal cual como referencia.
const datosPromotoraAntes = (role, texto) => {
  const { nombres, claves } = role === 'PROMOTORA' ? parseNombresPromotora(texto) : { nombres: [], claves: [] };
  return { promotoraNombres: nombres, promotoraClaves: claves };
};
const rolAntes = (role, tecnicoAsociado, promotoraNombres, verTodas) => ({
  role,
  tecnicoAsociado: role === 'TECNICO' ? (tecnicoAsociado || '').trim() : null,
  ...datosPromotoraAntes(role, promotoraNombres),
  puedeCerrar: false,
  verTodasInstalaciones: role === 'PROMOTORA' && verTodas === true,
  ...(role !== 'PROMOTORA' && { puedeCrearVentas: false }),
  ...(role !== 'INFRAESTRUCTURA' && { puedeVerHistorial: false, puedeAgregarPagos: false }),
});

const roles = ROLES_ASIGNABLES;
const tecnicos = ['', ' Gerardo Molero ', 'ANA', undefined];
const nombresPromotora = ['', 'sariana', 'Sariana, ALEXIS AÑEZ', 'na', 'a; b; c; d; e; f; g'];
let casos = 0;
const diferentes = [];
const rechazados = [];
for (const role of roles) {
  for (const tecnico of tecnicos) {
    for (const nombres of nombresPromotora) {
      for (const verTodas of [true, false, undefined]) {
        casos += 1;
        const nuevo = cambiosDeUsuario('rol', { role, tecnicoAsociado: tecnico, promotoraNombres: nombres, verTodas }, { role: 'USUARIO' });
        if (nuevo.error) { rechazados.push({ role, tecnico, nombres, verTodas, error: nuevo.error }); continue; }
        if (JSON.stringify(nuevo.campos) !== JSON.stringify(rolAntes(role, tecnico, nombres, verTodas))) diferentes.push({ role, tecnico, nombres, verTodas });
      }
    }
  }
}
check(`cambiar de rol escribe lo mismo que antes en ${casos} combinaciones de rol, técnico, nombres y "ver todas"`, diferentes, []);
// Solo se rechaza lo que la pantalla ya no deja enviar: un Técnico sin técnico y una Promotora sin nombre que no ve todas.
check('solo se rechaza lo que la pantalla ya no deja enviar', rechazados.every((c) => (c.role === 'TECNICO' && !(c.tecnico ?? '').trim()) || (c.role === 'PROMOTORA' && c.verTodas !== true && !parseNombresPromotora(c.nombres).claves.length)), true);
check('los demás roles nunca se rechazan', rechazados.filter((c) => c.role !== 'TECNICO' && c.role !== 'PROMOTORA'), []);

check('deshabilitar y habilitar escriben solo "disabled"', [cambiosDeUsuario('deshabilitar', { disabled: true }, { role: 'ADMIN' }).campos, cambiosDeUsuario('deshabilitar', { disabled: false }, { role: 'ADMIN' }).campos], [{ disabled: true }, { disabled: false }]);
check('"disabled" tiene que ser un sí o un no', cambiosDeUsuario('deshabilitar', { disabled: 'true' }, { role: 'ADMIN' }).error, 'Falta indicar si se deshabilita o se habilita.');
check('el nombre se recorta y no puede quedar vacío', [cambiosDeUsuario('nombre', { nombre: '  Ana Pérez ' }, { role: 'ADMIN' }).campos, cambiosDeUsuario('nombre', { nombre: '   ' }, { role: 'ADMIN' }).error], [{ nombre: 'Ana Pérez' }, 'El nombre no puede quedar vacío.']);
check('las casillas se dan solo al rol al que pertenecen y se quitan siempre', [
  cambiosDeUsuario('puedeCerrar', { valor: true }, { role: 'USUARIO' }).campos, !!cambiosDeUsuario('puedeCerrar', { valor: true }, { role: 'ADMIN' }).error, cambiosDeUsuario('puedeCerrar', { valor: false }, { role: 'ADMIN' }).campos,
  cambiosDeUsuario('puedeCrearVentas', { valor: true }, { role: 'PROMOTORA' }).campos, !!cambiosDeUsuario('puedeCrearVentas', { valor: true }, { role: 'TECNICO' }).error, cambiosDeUsuario('puedeCrearVentas', { valor: false }, { role: 'TECNICO' }).campos,
  cambiosDeUsuario('puedeVerHistorial', { valor: true }, { role: 'INFRAESTRUCTURA' }).campos, !!cambiosDeUsuario('puedeVerHistorial', { valor: true }, { role: 'ADMIN' }).error, cambiosDeUsuario('puedeVerHistorial', { valor: false }, { role: 'ADMIN' }).campos,
], [{ puedeCerrar: true }, true, { puedeCerrar: false }, { puedeCrearVentas: true }, true, { puedeCrearVentas: false }, { puedeVerHistorial: true }, true, { puedeVerHistorial: false }]);
check('una acción desconocida o una cuenta que no existe se rechazan', [cambiosDeUsuario('borrar', {}, { role: 'ADMIN' }).error, cambiosDeUsuario('nombre', { nombre: 'x' }, null).error], ['Acción desconocida.', 'Usuario no encontrado.']);
check('solo quita un administrador quien es ADMIN activo y deja de serlo o se deshabilita', [
  quitaUnAdministrador({ role: 'ADMIN' }, { role: 'USUARIO' }), quitaUnAdministrador({ role: 'ADMIN' }, { disabled: true }), quitaUnAdministrador({ role: 'ADMIN' }, { role: 'ADMIN', puedeCerrar: false }),
  quitaUnAdministrador({ role: 'ADMIN' }, { disabled: false }), quitaUnAdministrador({ role: 'ADMIN', disabled: true }, { role: 'USUARIO' }), quitaUnAdministrador({ role: 'USUARIO' }, { disabled: true }), quitaUnAdministrador({ role: 'ADMIN_LECTURA' }, { disabled: true }),
], [true, true, false, false, false, false, false]);

// Las listas de roles son la misma en la app, en el Worker y en el módulo compartido.
const constantes = leer('../src/constants.js');
const rolesApp = [...constantes.match(/export const ROLES = \{([^}]*)\}/)[1].matchAll(/(\w+):/g)].map((m) => m[1]);
const rolesWorker = [...leer('../cf-worker/src/index.js').match(/const ROLES_VALIDOS = \[([^\]]*)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
check('la lista de roles es la misma en la app, el Worker y el módulo compartido', [rolesApp, rolesWorker], [roles, roles]);
check('las acciones de la app y del Worker son las mismas', ACCIONES_USUARIO, ['rol', 'deshabilitar', 'nombre', 'puedeCerrar', 'puedeCrearVentas', 'puedeVerHistorial', 'puedeAgregarPagos', 'correo', 'cerrarSesion']);
check('cerrar la sesión guarda la hora de quien escribe, no la que mande quien lo pide', [
  cambiosDeUsuario('cerrarSesion', { sesionCerradaEn: 1, ahora: 2 }, { role: 'TECNICO' }, 5000).campos, cambiosDeUsuario('cerrarSesion', {}, null).error,
], [{ sesionCerradaEn: 5000 }, 'Usuario no encontrado.']);
check('se cierran las sesiones iniciadas antes del cierre y no las posteriores', [
  cierreForzado(10_000, 9_000), cierreForzado(10_500, 10_000), cierreForzado(10_000, 11_000), cierreForzado(10_000, 'Thu, 01 Jan 1970 00:00:09 GMT'), cierreForzado(undefined, 9_000), cierreForzado(10_000, undefined),
], [true, false, false, true, false, false]);
check('pagos adicionales: se dan solo a Infraestructura y quitar siempre se puede', [
  cambiosDeUsuario('puedeAgregarPagos', { valor: true }, { role: 'INFRAESTRUCTURA' }).campos, !!cambiosDeUsuario('puedeAgregarPagos', { valor: true }, { role: 'ADMIN' }).error, cambiosDeUsuario('puedeAgregarPagos', { valor: false }, { role: 'ADMIN' }).campos,
], [{ puedeAgregarPagos: true }, true, { puedeAgregarPagos: false }]);
check('correo: se guarda limpio, vacío lo quita y uno mal escrito no pasa', [
  cambiosDeUsuario('correo', { correo: ' Ana@Gmail.com ' }, { role: 'TECNICO' }).campos, cambiosDeUsuario('correo', { correo: '' }, { role: 'TECNICO' }).campos, !!cambiosDeUsuario('correo', { correo: 'ana@' }, { role: 'TECNICO' }).error,
], [{ correo: 'ana@gmail.com' }, { correo: '' }, true]);

// La app ya no escribe el perfil de otro por su cuenta: todo cambio pasa por aplicarCambio (el Worker en producción) salvo el vínculo de técnico, que ninguna pantalla usa.
const hook = leer('../src/hooks/useUsers.js');
const escrituras = [...hook.matchAll(/(updateDoc|setDoc)\(doc\(db, 'artifacts', appId, 'public', 'data', 'users'/g)].length;
check('la app escribe perfiles directo solo en el emulador (aplicarCambio y alta) y en el vínculo de técnico sin uso', escrituras, 3);
const usoVinculo = [...[leer('../src/App.jsx'), leer('../src/components/modals/UsersModal.jsx')].join('').matchAll(/setUserTecnicoAsociado/g)].length;
check('ninguna pantalla usa setUserTecnicoAsociado', usoVinculo, 0);
check('la llamada al Worker es solo fuera del emulador', /if \(!USA_EMULADORES\) \{\s*try \{\s*const idToken = await firebaseUser\.getIdToken\(\);\s*const res = await fetch\(`\$\{NOTIFY_WORKER_URL\}\/admin\/update-user`/.test(hook), true);

// ---------------------------------------------------------------------------
// 2) El Worker, con Firestore y Auth simulados.
const PROJECT = 'proyecto-prueba';
const APP = 'app-prueba';
const DOCS = `projects/${PROJECT}/databases/(default)/documents`;
const USER_DOC = (uid) => `${DOCS}/artifacts/${APP}/public/data/users/${uid}`;

const firebaseKeys = await generateKeyPair('RS256', { extractable: true });
const jwk = { ...(await exportJWK(firebaseKeys.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
const serviceKeys = await generateKeyPair('RS256', { extractable: true });
const serviceAccount = { client_email: 'worker@proyecto-prueba.iam.gserviceaccount.com', private_key: await exportPKCS8(serviceKeys.privateKey) };
const idTokenDe = (uid) => new SignJWT({ auth_time: Math.floor(Date.now() / 1000) })
  .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
  .setIssuer(`https://securetoken.google.com/${PROJECT}`)
  .setAudience(PROJECT)
  .setSubject(uid)
  .setIssuedAt()
  .setExpirationTime('1h')
  .sign(firebaseKeys.privateKey);
const env = { FIREBASE_PROJECT_ID: PROJECT, APP_ID: APP, ALLOWED_ORIGINS: 'https://seguimientons-f2026.web.app', FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(serviceAccount) };

let perfiles; // uid -> campos planos del perfil
let commits;
let fallaCommit; // (escrituras) => texto de error, o null
let cuentasCreadas;
let fallaLectura; // Firestore no responde al leer un perfil
let actualizaciones; // lo que se le pide a Auth (cambiar la clave, revocar sesiones)
const respuesta = (cuerpo, status = 200) => new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });
const aFirestore = (v) => (typeof v === 'boolean' ? { booleanValue: v } : v === null ? { nullValue: null } : typeof v === 'number' ? { integerValue: String(v) } : Array.isArray(v) ? { arrayValue: { values: v.map(aFirestore) } } : { stringValue: String(v) });
const documento = (uid) => ({ name: USER_DOC(uid), updateTime: `T-${uid}`, fields: Object.fromEntries(Object.entries(perfiles[uid]).map(([k, v]) => [k, aFirestore(v)])) });

globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.includes('oauth2.googleapis.com/token')) return respuesta({ access_token: 'AT', expires_in: 3600 });
  if (u.includes('securetoken@system.gserviceaccount.com')) return respuesta({ keys: [jwk] });
  if (u.includes('identitytoolkit.googleapis.com') && u.endsWith('/accounts')) { cuentasCreadas += 1; return respuesta({ localId: 'uid-nuevo' }); }
  if (u.includes('identitytoolkit.googleapis.com') && u.endsWith('/accounts:update')) { actualizaciones.push(JSON.parse(init.body)); return respuesta({}); }
  if (u.includes('/users/')) {
    const uid = decodeURIComponent(u.split('/users/')[1]);
    if (fallaLectura) return respuesta('caído', 500);
    return perfiles[uid] ? respuesta(documento(uid)) : respuesta('no existe', 404);
  }
  if (u.includes(':runQuery')) {
    const filtro = JSON.parse(init.body).structuredQuery.where.fieldFilter;
    const valor = filtro.value.stringValue;
    return respuesta(Object.keys(perfiles).filter((uid) => perfiles[uid][filtro.field.fieldPath] === valor).map((uid) => ({ document: documento(uid) })));
  }
  if (u.includes(':commit')) {
    const cuerpo = JSON.parse(init.body);
    const motivo = fallaCommit?.(cuerpo.writes);
    if (motivo) return respuesta({ error: { status: motivo } }, motivo === 'FAILED_PRECONDITION' ? 400 : 500);
    commits.push(cuerpo.writes);
    return respuesta({});
  }
  throw new Error(`Llamada inesperada: ${u}`);
};

async function llamar(ruta, uid, cuerpo) {
  const req = new Request(`https://worker.test${ruta}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await idTokenDe(uid)}`, Origin: env.ALLOWED_ORIGINS, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const res = await worker.fetch(req, env);
  return { status: res.status, texto: await res.text() };
}
const cambiar = (uid, cuerpo) => llamar('/admin/update-user', uid, cuerpo);

function reiniciar() {
  perfiles = {
    'admin-1': { username: 'ana', role: 'ADMIN', disabled: false, puedeCerrar: true },
    'admin-2': { username: 'beto', role: 'ADMIN', disabled: false },
    'usuario-1': { username: 'carla', role: 'USUARIO', disabled: false, puedeCerrar: true },
    'tecnico-1': { username: 'dani', role: 'TECNICO', disabled: false, tecnicoAsociado: 'GERARDO MOLERO' },
    'lectura-1': { username: 'eva', role: 'ADMIN_LECTURA', disabled: false },
  };
  commits = [];
  fallaCommit = null;
  cuentasCreadas = 0;
  actualizaciones = [];
  fallaLectura = false;
}
const campo = (escritura, nombre) => escritura.update.fields[nombre];
const auditoria = (escritura) => Object.fromEntries(Object.entries(escritura.update.fields).map(([k, v]) => [k, v.stringValue ?? v.integerValue ?? v.mapValue ?? v.booleanValue]));

// Quién puede llamar
reiniciar();
let r = await cambiar('usuario-1', { targetUserId: 'tecnico-1', accion: 'nombre', nombre: 'X' });
check('un Usuario no puede cambiar cuentas', [r.status, commits.length], [403, 0]);
r = await cambiar('lectura-1', { targetUserId: 'tecnico-1', accion: 'nombre', nombre: 'X' });
check('un administrador de solo lectura tampoco', [r.status, commits.length], [403, 0]);
r = await cambiar('tecnico-1', { targetUserId: 'tecnico-1', accion: 'puedeCerrar', valor: true });
check('ni una cuenta sobre sí misma', [r.status, commits.length], [403, 0]);
reiniciar(); perfiles['admin-2'].disabled = true;
r = await cambiar('admin-2', { targetUserId: 'tecnico-1', accion: 'nombre', nombre: 'X' });
check('un administrador deshabilitado no puede', [r.status, commits.length], [403, 0]);

// Datos inválidos
reiniciar();
const malos = [
  [{ targetUserId: 'tecnico-1', accion: 'borrar' }, 400], [{ targetUserId: '', accion: 'nombre', nombre: 'X' }, 400], [{ targetUserId: 'a/b', accion: 'nombre', nombre: 'X' }, 400], [{ accion: 'nombre', nombre: 'X' }, 400],
  [{ targetUserId: 'no-existe', accion: 'nombre', nombre: 'X' }, 404], [{ targetUserId: 'tecnico-1', accion: 'rol', role: 'SUPER' }, 400], [{ targetUserId: 'usuario-1', accion: 'rol', role: 'TECNICO', tecnicoAsociado: ' ' }, 400],
  [{ targetUserId: 'usuario-1', accion: 'rol', role: 'PROMOTORA', promotoraNombres: 'na' }, 400], [{ targetUserId: 'tecnico-1', accion: 'puedeCerrar', valor: true }, 400], [{ targetUserId: 'tecnico-1', accion: 'puedeCrearVentas', valor: 'si' }, 400],
];
const estados = [];
for (const [cuerpo] of malos) estados.push((await cambiar('admin-1', cuerpo)).status);
check('lo inválido se rechaza sin escribir nada', [estados, commits.length], [malos.map((m) => m[1]), 0]);

// Un cambio normal: cambia de rol a un Usuario con cierres
reiniciar();
r = await cambiar('admin-1', { targetUserId: 'usuario-1', accion: 'rol', role: 'ALMACEN' });
check('cambiar el rol responde 200 y hace un solo commit con el perfil y su anotación', [r.status, commits.length, commits[0]?.length], [200, 1, 2]);
const [perfilEsc, notaEsc] = commits[0] || [];
check('solo se escriben los campos del cambio, con la versión leída como condición', [perfilEsc?.updateMask.fieldPaths, perfilEsc?.currentDocument, perfilEsc?.update.name], [
  ['role', 'tecnicoAsociado', 'promotoraNombres', 'promotoraClaves', 'puedeCerrar', 'verTodasInstalaciones', 'puedeCrearVentas', 'puedeVerHistorial', 'puedeAgregarPagos', 'permisos', 'autorCambio'], { updateTime: 'T-usuario-1' }, USER_DOC('usuario-1'),
]);
check('cada cambio anota en la cuenta quién lo pidió, para la Auditoría', [typeof perfilEsc?.update.fields.autorCambio.mapValue.fields.uid.stringValue, perfilEsc?.update.fields.autorCambio.mapValue.fields.uid.stringValue === notaEsc?.update.fields.por.stringValue], ['string', true]);
check('los valores escritos son los del cambio', [campo(perfilEsc, 'role'), campo(perfilEsc, 'puedeCerrar'), campo(perfilEsc, 'tecnicoAsociado')], [{ stringValue: 'ALMACEN' }, { booleanValue: false }, { nullValue: null }]);
const nota = notaEsc ? auditoria(notaEsc) : {};
check('queda anotado quién, a quién, qué y cómo estaba', [nota.porUsuario, nota.usuario, nota.usuarioId, nota.accion, nota.por, notaEsc?.currentDocument, notaEsc?.update.name.includes('/auditoriaUsuarios/')], ['ana', 'carla', 'usuario-1', 'rol', 'admin-1', { exists: false }, true]);
check('la anotación guarda lo de antes y lo de después', [notaEsc?.update.fields.antes.mapValue.fields.role, notaEsc?.update.fields.antes.mapValue.fields.puedeCerrar, notaEsc?.update.fields.despues.mapValue.fields.role], [{ stringValue: 'USUARIO' }, { booleanValue: true }, { stringValue: 'ALMACEN' }]);
check('la anotación lleva la hora', typeof Number(notaEsc?.update.fields.en.integerValue) === 'number' && Number(notaEsc?.update.fields.en.integerValue) > 1e12, true);

// Técnico y ventas
reiniciar();
r = await cambiar('admin-1', { targetUserId: 'usuario-1', accion: 'rol', role: 'TECNICO', tecnicoAsociado: ' Gerardo Molero ' });
check('pasar a Técnico guarda el técnico sin espacios', [r.status, campo(commits[0][0], 'tecnicoAsociado')], [200, { stringValue: 'Gerardo Molero' }]);
reiniciar();
r = await cambiar('admin-1', { targetUserId: 'usuario-1', accion: 'rol', role: 'PROMOTORA', promotoraNombres: 'sariana, ALEXIS AÑEZ', verTodas: true });
check('pasar a Ventas guarda nombres, claves y "ver todas"', [r.status, campo(commits[0][0], 'promotoraNombres').arrayValue.values.map((v) => v.stringValue), campo(commits[0][0], 'promotoraClaves').arrayValue.values.map((v) => v.stringValue), campo(commits[0][0], 'verTodasInstalaciones')], [200, ['Sariana', 'Alexis Añez'], ['sariana', 'alexis anez'], { booleanValue: true }]);
reiniciar();
r = await cambiar('admin-1', { targetUserId: 'usuario-1', accion: 'puedeCerrar', valor: false });
check('quitar «Realizar cierres» escribe esa casilla y actualiza los permisos', [r.status, commits[0]?.[0].updateMask.fieldPaths], [200, ['puedeCerrar', 'permisos', 'autorCambio']]);
reiniciar();
r = await cambiar('admin-1', { targetUserId: 'tecnico-1', accion: 'deshabilitar', disabled: true });
check('deshabilitar a un técnico escribe "disabled" (y sus permisos, que aún no tenía guardados)', [r.status, commits[0]?.[0].updateMask.fieldPaths, campo(commits[0][0], 'disabled')], [200, ['disabled', 'permisos', 'autorCambio'], { booleanValue: true }]);

// Los permisos del perfil se actualizan con cada cambio (campo `permisos`, calculado con el catálogo), sin tocar la anotación del cambio.
const listaGuardada = (escritura) => escritura.update.fields.permisos?.arrayValue.values?.map((v) => v.stringValue) ?? [];
reiniciar();
r = await cambiar('admin-1', { targetUserId: 'usuario-1', accion: 'rol', role: 'ALMACEN' });
check('al cambiar de rol se guardan los permisos del rol nuevo', [r.status, listaGuardada(commits[0][0])], [200, [...PLANTILLAS.ALMACEN].sort()]);
check('la anotación del cambio no lleva los permisos', Object.keys(commits[0][1].update.fields.despues.mapValue.fields).includes('permisos'), false);
reiniciar(); perfiles['usuario-1'].puedeCerrar = false;
r = await cambiar('admin-1', { targetUserId: 'usuario-1', accion: 'puedeCerrar', valor: true });
check('dar «Realizar cierres» a un Usuario agrega los permisos de cierre', [r.status, ['cierres.ejecutar', 'cierres.ver'].every((p) => listaGuardada(commits[0][0]).includes(p))], [200, true]);
reiniciar(); perfiles['tecnico-1'].permisos = [];
r = await cambiar('admin-1', { targetUserId: 'tecnico-1', accion: 'deshabilitar', disabled: true });
check('si los permisos guardados ya son los correctos, no se vuelven a escribir', [r.status, commits[0]?.[0].updateMask.fieldPaths], [200, ['disabled', 'autorCambio']]);
reiniciar(); perfiles['tecnico-1'].permisos = ['cierres.ver'];
r = await cambiar('admin-1', { targetUserId: 'tecnico-1', accion: 'nombre', nombre: 'Daniel' });
check('si los guardados están atrasados, se corrigen con cualquier cambio', [r.status, commits[0]?.[0].updateMask.fieldPaths], [200, ['nombre', 'permisos', 'autorCambio']]);
check('conPermisos devuelve los mismos campos si nada cambia y agrega la lista si falta o está atrasada', [
  conPermisos({ role: 'ALMACEN', permisos: [...PLANTILLAS.ALMACEN].sort() }, { nombre: 'x' }),
  Object.keys(conPermisos({ role: 'ALMACEN' }, { nombre: 'x' })), Object.keys(conPermisos({ role: 'ALMACEN', permisos: ['otro'] }, { nombre: 'x' })),
], [{ nombre: 'x' }, ['nombre', 'permisos'], ['nombre', 'permisos']]);
check('los permisos del alta y del cambio salen del mismo catálogo', [
  permisosDe({ username: 'a', role: 'USUARIO', puedeCerrar: true }).includes('cierres.ejecutar'), permisosDe({ username: 'a', role: 'USUARIO' }).includes('cierres.ejecutar'),
], [true, false]);

// El último administrador
reiniciar(); delete perfiles['admin-2'];
r = await cambiar('admin-1', { targetUserId: 'admin-1', accion: 'rol', role: 'USUARIO' });
check('el único administrador no puede pasar a otro rol', [r.status, r.texto, commits.length], [409, 'No se puede: es el último administrador activo.', 0]);
r = await cambiar('admin-1', { targetUserId: 'admin-1', accion: 'deshabilitar', disabled: true });
check('ni deshabilitarse', [r.status, commits.length], [409, 0]);
reiniciar(); perfiles['admin-2'].disabled = true;
r = await cambiar('admin-1', { targetUserId: 'admin-1', accion: 'deshabilitar', disabled: true });
check('otro administrador deshabilitado no cuenta', [r.status, commits.length], [409, 0]);
reiniciar(); perfiles['lectura-1'].role = 'ADMIN_LECTURA';
r = await cambiar('admin-1', { targetUserId: 'admin-2', accion: 'deshabilitar', disabled: true });
check('con otro administrador activo, se puede deshabilitar a uno', [r.status, commits.length], [200, 1]);
perfiles['admin-2'].disabled = true; // el simulador no aplica las escrituras
r = await cambiar('admin-1', { targetUserId: 'admin-1', accion: 'rol', role: 'FINANZAS' });
check('y ahora el que queda ya no puede dejar de serlo', [r.status, commits.length], [409, 1]);
reiniciar();
r = await cambiar('admin-1', { targetUserId: 'admin-2', accion: 'puedeCerrar', valor: false });
check('tocar otra casilla de un administrador no está limitado', [r.status, commits.length], [200, 1]);
reiniciar(); delete perfiles['admin-2'];
r = await cambiar('admin-1', { targetUserId: 'tecnico-1', accion: 'deshabilitar', disabled: true });
check('deshabilitar a quien no es administrador no mira a los administradores', [r.status, commits.length], [200, 1]);

// Si otro administrador cambió la cuenta mientras tanto
reiniciar(); fallaCommit = () => 'FAILED_PRECONDITION';
r = await cambiar('admin-1', { targetUserId: 'tecnico-1', accion: 'nombre', nombre: 'Daniel' });
check('si la cuenta cambió mientras tanto, no se pisa y se avisa', [r.status, r.texto], [409, 'Esa cuenta cambió mientras tanto. Revisa y vuelve a intentar.']);
reiniciar(); fallaCommit = () => 'INTERNAL';
r = await cambiar('admin-1', { targetUserId: 'tecnico-1', accion: 'nombre', nombre: 'Daniel' });
check('un fallo de Firestore responde 500 sin detalles', [r.status, r.texto], [500, 'No se pudo guardar el cambio.']);

// 3) Alta y cambio de clave siguen funcionando, y dejan su anotación (si el historial falla, no los estropea)
reiniciar();
r = await llamar('/admin/reset-password', 'admin-1', { targetUserId: 'tecnico-1', newPassword: 'Clave1234' });
check('cambiar la clave responde 200 y anota el cambio', [r.status, commits.length, commits[0] && auditoria(commits[0][0]).accion, commits[0] && auditoria(commits[0][0]).usuario], [200, 1, 'clave', 'dani']);
reiniciar(); fallaCommit = () => 'INTERNAL';
r = await llamar('/admin/reset-password', 'admin-1', { targetUserId: 'tecnico-1', newPassword: 'Clave1234' });
check('si el historial falla, la clave se cambia igual', r.status, 200);
reiniciar();
r = await llamar('/admin/create-user', 'admin-1', { email: 'nuevo@ns.test', password: 'Clave1234', username: 'nuevo', nombre: 'Nuevo Usuario', role: 'ALMACEN' });
check('el alta responde 200, crea la cuenta y anota el alta', [r.status, cuentasCreadas, commits.length, commits[1] && auditoria(commits[1][0]).accion], [200, 1, 2, 'alta']);
check('el alta guarda los permisos del rol', listaGuardada(commits[0][0]), [...PLANTILLAS.ALMACEN].sort());
reiniciar(); let falla = 0; fallaCommit = (escrituras) => (escrituras[0].update.name.includes('/auditoriaUsuarios/') && ++falla ? 'INTERNAL' : null);
r = await llamar('/admin/create-user', 'admin-1', { email: 'nuevo@ns.test', password: 'Clave1234', username: 'nuevo', nombre: 'Nuevo Usuario', role: 'ALMACEN' });
check('si el historial falla, el alta se hace igual', [r.status, commits.length], [200, 1]);

// 4) Cerrar la sesión de una cuenta: guarda la marca, revoca los tokens de refresco y el token ya emitido deja de valer en el Worker.
reiniciar();
r = await cambiar('admin-1', { targetUserId: 'tecnico-1', accion: 'cerrarSesion' });
const marca = Number(commits[0]?.[0].update.fields.sesionCerradaEn?.integerValue);
check('cerrar la sesión guarda la hora y revoca los tokens de refresco desde esa hora', [r.status, marca > 0, actualizaciones], [200, true, [{ localId: 'tecnico-1', validSince: String(Math.floor(marca / 1000)) }]]);
reiniciar(); perfiles['admin-1'].sesionCerradaEn = Date.now() + 60_000;
r = await cambiar('admin-1', { targetUserId: 'tecnico-1', accion: 'nombre', nombre: 'X' });
check('con la sesión cerrada, el token que ya tenía no sirve en el Worker', [r.status, commits.length], [401, 0]);
reiniciar(); perfiles['admin-1'].sesionCerradaEn = Date.now() - 60_000;
r = await cambiar('admin-1', { targetUserId: 'tecnico-1', accion: 'nombre', nombre: 'X' });
check('quien volvió a entrar después del cierre puede seguir', r.status, 200);
reiniciar(); fallaLectura = true;
r = await cambiar('admin-1', { targetUserId: 'tecnico-1', accion: 'nombre', nombre: 'X' });
check('si no se puede leer el perfil, el Worker rechaza con 503 y no escribe', [r.status, commits.length], [503, 0]);

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
process.exit(0);
