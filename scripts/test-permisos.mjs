// Prueba el catálogo de permisos (src/utils/permisos.js) en lo que no son las reglas de Firestore (eso lo prueba test-permisos-reglas.mjs): que esté bien armado y que coincida con lo que hoy comprueban
// la app, los Workers y las reglas de Storage. Donde la comprobación está escrita dentro de otro archivo, primero se confirma que sigue igual y después se compara con el catálogo para cada perfil:
// si alguien cambia el original, la prueba avisa. No necesita el emulador. Uso: `npm run test:permisos`.
import { readFileSync } from 'node:fs';
import { CASILLAS, PERMISOS, PLANTILLAS, permisosDe, puede } from '../src/utils/permisos.js';
import { ROLES } from '../src/constants.js';
import { veEnviosInventario, vinculaTecnicosInventario } from '../src/utils/accesoInventario.js';
import { veEstaciones } from '../src/utils/estaciones.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}
// Con CRLF o LF da lo mismo.
const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const nombres = Object.keys(CASILLAS);
const perfiles = Object.values(ROLES).flatMap((role) => [...Array(2 ** nombres.length).keys()].flatMap((bits) => ['juan', 'lfernandez'].map((username) => ({
  role, username, ...Object.fromEntries(nombres.map((c, n) => [c, Boolean(bits & (1 << n))])),
}))));
const descripcion = (p) => `${p.role}[${nombres.filter((c) => p[c]).join(',')}] ${p.username}`;
// Los perfiles en los que la comprobación de hoy y el catálogo no dicen lo mismo.
const difieren = (hoy, id) => perfiles.filter((p) => Boolean(hoy(p)) !== puede(p, id)).map(descripcion).slice(0, 5);

// --- El catálogo está bien armado ---
check('hay una plantilla por cada rol de la app y ninguna de más', Object.keys(PLANTILLAS).sort(), Object.values(ROLES).sort());
const usados = [...Object.values(PLANTILLAS).flat(), ...Object.values(CASILLAS).flatMap((c) => c.permisos), ...perfiles.flatMap(permisosDe)];
check('todo permiso que se da existe en el catálogo', [...new Set(usados.filter((p) => !(p in PERMISOS)))], []);
check('ningún permiso del catálogo se queda sin que alguien pueda tenerlo', Object.keys(PERMISOS).filter((p) => !usados.includes(p)), []);
check('cada permiso tiene área y descripción', Object.entries(PERMISOS).filter(([, d]) => !d.area || !d.descripcion).map(([id]) => id), []);
check('ninguna plantilla repite un permiso', Object.entries(PLANTILLAS).filter(([, l]) => new Set(l).size !== l.length).map(([r]) => r), []);
check('un perfil vacío, sin rol o con un rol desconocido no tiene permisos', [permisosDe(null), permisosDe({}), permisosDe({ role: 'OTRO', username: 'x' }), permisosDe({ role: 'toString', username: 'x' })], [[], [], [], []]);
let aviso = '';
try { puede({ role: 'ADMIN' }, 'ordenes.edita'); } catch (e) { aviso = e.message; }
check('preguntar por un permiso mal escrito es un error, no un "no"', aviso, 'Permiso desconocido: ordenes.edita');
check('el Admin solo lectura no recibe permisos de cierre aunque conserve la casilla', permisosDe({ role: 'ADMIN_LECTURA', username: 'x', puedeCerrar: true }), ['comprobantes.ver', 'datos.leerTodo', 'fotos.ver']);
check('el técnico no tiene permisos propios: lo suyo es el alcance de sus órdenes', permisosDe({ role: 'TECNICO', username: 'x' }), []);

// --- La app ---
const auth = leer('../src/hooks/useAuth.js');
check('useAuth sigue calculando "puede cerrar" igual', auth.includes("canCerrar: profile?.role === 'ADMIN' || (profile?.role !== 'ADMIN_LECTURA' && profile?.puedeCerrar === true),"), true);
check('"puede cerrar" de la app = cierres.ejecutar', difieren((p) => p.role === 'ADMIN' || (p.role !== 'ADMIN_LECTURA' && p.puedeCerrar === true), 'cierres.ejecutar'), []);
const app = leer('../src/App.jsx');
check('App sigue decidiendo quién edita órdenes igual', app.includes('const canEditTickets = role === ROLES.ADMIN || role === ROLES.USUARIO;'), true);
check('"edita órdenes" de la app = ordenes.editar y ordenes.crear', [difieren((p) => p.role === 'ADMIN' || p.role === 'USUARIO', 'ordenes.editar'), difieren((p) => p.role === 'ADMIN' || p.role === 'USUARIO', 'ordenes.crear')], [[], []]);
check('envíos al inventario de la app = inventario.gestionar', difieren((p) => veEnviosInventario(p.username, p.role), 'inventario.gestionar'), []);
check('nombre del técnico en el inventario = inventario.vincular', difieren((p) => vinculaTecnicosInventario(p.username), 'inventario.vincular'), []);
check('estaciones de la app = estaciones.ver', difieren((p) => veEstaciones(p.username), 'estaciones.ver'), []);
const promotora = leer('../src/components/PromotoraApp.jsx');
check('Ventas sigue decidiendo quién edita planes igual', promotora.includes('const puedeEditarPlanes = role === ROLES.ADMIN || (role === ROLES.PROMOTORA && verTodasInstalaciones);'), true);
check('"edita planes" de la app = planes.editar', difieren((p) => p.role === 'ADMIN' || (p.role === 'PROMOTORA' && p.verTodasInstalaciones), 'planes.editar'), []);

// --- Los Workers ---
const inventario = leer('../cf-worker/src/inventario.js');
check('el Worker del inventario sigue decidiendo quién envía igual', inventario.includes("const aprueba = rol === 'ADMIN' || rol === 'USUARIO' || (rol !== 'ADMIN_LECTURA' && perfil.fields?.puedeCerrar?.booleanValue === true);"), true);
check('enviar al inventario = inventario.enviar', difieren((p) => p.role === 'ADMIN' || p.role === 'USUARIO' || (p.role !== 'ADMIN_LECTURA' && p.puedeCerrar), 'inventario.enviar'), []);
const tomodat = leer('../cf-worker-tomodat/src/index.js');
check('la consulta de clientes sigue siendo de ADMIN y USUARIO', tomodat.includes("if (rol !== 'ADMIN' && rol !== 'USUARIO') return new Response('Sin permiso para consultar clientes.'"), true);
check('consultar clientes = clientes.consultar', difieren((p) => p.role === 'ADMIN' || p.role === 'USUARIO', 'clientes.consultar'), []);
const avisos = leer('../cf-worker/src/index.js');
check('crear cuentas y cambiar claves sigue siendo solo del ADMIN', (avisos.match(/await rolActivo\(env, accessToken, callerUid\) !== 'ADMIN'/g) || []).length, 2);
check('crear cuentas = usuarios.gestionar', difieren((p) => p.role === 'ADMIN', 'usuarios.gestionar'), []);
check('los avisos de la oficina siguen yendo a ADMIN y USUARIO', avisos.includes("const oficina = await Promise.all(['ADMIN', 'USUARIO'].map("), true);
check('destinatarios de la oficina = avisos.oficina', difieren((p) => p.role === 'ADMIN' || p.role === 'USUARIO', 'avisos.oficina'), []);
check('destinatarios de cobros nuevos = avisos.administracion', difieren((p) => p.role === 'ADMINISTRACION', 'avisos.administracion'), []);

// --- Las reglas de Storage (no se prueban en el emulador desde aquí: se leen sus listas de roles) ---
const storage = leer('../storage.rules');
const rolesDe = (bloque) => {
  const texto = storage.slice(storage.indexOf(`match /${bloque}/`));
  return JSON.parse(texto.match(/role in (\[[^\]]*\])/)[1].replace(/'/g, '"'));
};
const comprobantes = rolesDe('comprobantes');
const fotos = rolesDe('ordenes');
check('ver comprobantes en Storage = comprobantes.ver (el técnico entra por ser el de la orden)', difieren((p) => comprobantes.includes(p.role), 'comprobantes.ver'), []);
check('ver fotos en Storage = fotos.ver', difieren((p) => fotos.includes(p.role), 'fotos.ver'), []);
check('Storage sigue dando las fotos a Infraestructura con historial', /perfilDe\(request\.auth\.uid\)\.role == 'INFRAESTRUCTURA'\n\s*&& perfilDe\(request\.auth\.uid\)\.get\('puedeVerHistorial', false\) == true;/.test(storage), true);
check('Infraestructura con historial = infra.historial', difieren((p) => p.role === 'INFRAESTRUCTURA' && p.puedeVerHistorial, 'infra.historial'), []);
check('subir un comprobante desde la oficina sigue siendo de ADMIN y ADMINISTRACION', storage.includes("&& (perfilDe(request.auth.uid).role in ['ADMIN', 'ADMINISTRACION']"), true);
check('subir comprobantes desde la oficina = cobros.administrar', difieren((p) => p.role === 'ADMIN' || p.role === 'ADMINISTRACION', 'cobros.administrar'), []);

// --- Todavía ninguna decisión de acceso usa el catálogo: solo se calculan y guardan los permisos al crear o cambiar una cuenta (cambiosUsuario.js, el Worker y la app en el emulador). Este paso no cambia lo que nadie puede hacer ---
check('las pantallas, el inicio de sesión y los demás Workers no importan el catálogo', [app, auth, inventario, tomodat, promotora].some((t) => /utils\/permisos(\.js)?'/.test(t)), false);
check('el Worker de avisos solo usa permisosDe (guardar la lista), nunca puede() para decidir', [/import \{ permisosDe \} from '\.\.\/\.\.\/src\/utils\/permisos\.js'/.test(avisos), /\bpuede\(/.test(avisos)], [true, false]);

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
process.exit(0);
