// Prueba el catálogo de permisos (src/utils/permisos.js) en lo que no son las reglas de Firestore (eso lo prueba test-permisos-reglas.mjs): que esté bien armado y que coincida con lo que hoy comprueban
// la app, los Workers y las reglas de Storage. Donde la comprobación está escrita dentro de otro archivo, primero se confirma que sigue igual y después se compara con el catálogo para cada perfil:
// si alguien cambia el original, la prueba avisa. No necesita el emulador. Uso: `npm run test:permisos`.
import { readFileSync, readdirSync } from 'node:fs';
import { CASILLAS, PERMISOS, PLANTILLAS, permisosDe, puede, puedeActivo, quienesTienen } from '../src/utils/permisos.js';
import { ROLES } from '../src/constants.js';
import { veEnviosInventario, vinculaTecnicosInventario } from '../src/utils/accesoInventario.js';
import { veEstaciones } from '../src/utils/estaciones.js';
import { diferenciasDeSombra } from '../src/utils/sombraPermisos.js';
import { perfilDeRest } from '../src/utils/perfilRest.js';
import { puedeNotificar } from '../cf-worker/src/permisoAvisos.js';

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
check('estaciones de la app = estaciones.ver', difieren((p) => veEstaciones(p.username, p.role), 'estaciones.ver'), []);
const promotora = leer('../src/components/PromotoraApp.jsx');
check('Ventas sigue decidiendo quién edita planes igual', promotora.includes('const puedeEditarPlanes = role === ROLES.ADMIN || (role === ROLES.PROMOTORA && verTodasInstalaciones);'), true);
check('"edita planes" de la app = planes.editar', difieren((p) => p.role === 'ADMIN' || (p.role === 'PROMOTORA' && p.verTodasInstalaciones), 'planes.editar'), []);

// --- Todas las comprobaciones de rol de la app: cada una tiene su equivalente en el catálogo ---
// Primero un inventario: cuántas líneas de cada archivo de src/ comparan un rol. Si alguien agrega, quita o mueve una comprobación, esta prueba falla hasta que se revise contra el catálogo y se
// actualice la tabla (así no queda ninguna decisión de la app sin su permiso al migrar). Después, cada decisión de quien usa la app se compara con el catálogo para todos los perfiles.
const PATRON_ROL = /ROLES\.[A-Z_]+|role (===|!==|==|!=) '|rol (===|!==) '|\.role\b|\brole\b *(===|!==)|\['ADMIN/;
const SIN_INVENTARIO = ['utils/permisos.js', 'utils/sombraPermisos.js', 'hooks/useSombraPermisos.js', 'constants.js'];
const EN_LA_APP = {
  'components/modals/UsersModal.jsx': 50, // el rol de la cuenta que se edita o se crea (qué casillas y datos pide), no una decisión de quien la usa
  'hooks/useTickets.js': 33, // ADMIN/USUARIO (oficina) frente a TECNICO (tipo de cuenta): avisos, qué campos se validan y de dónde viene la orden
  'utils/cambiosUsuario.js': 12, // el rol nuevo de la cuenta que se cambia
  'hooks/useUsers.js': 9,
  'hooks/useAuth.js': 8,
  'Root.jsx': 6,
  'App.jsx': 10, // incluye novedades y asignación automática (solo ADMIN)
  'utils/accesoInventario.js': 2,
  'hooks/useTechnicians.js': 2,
  'components/HeaderMovil.jsx': 2,
  'components/AdministracionApp.jsx': 2,
  'utils/logTecnico.js': 1,
  'hooks/useOperadorEnOrdenes.js': 1,
  'hooks/useCompletarPromotoras.js': 1,
  'hooks/useBloqueosOrden.js': 1,
  'components/PromotoraApp.jsx': 1,
  'components/CajaApp.jsx': 1, 'components/EstacionesView.jsx': 1,
  'utils/estaciones.js': 2,
  'utils/auditoria.js': 1,
  'utils/avisoEnRevision.js': 1,
};
const archivosDeLaApp = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => /\.(js|jsx)$/.test(f) && !SIN_INVENTARIO.includes(f));
const encontradas = {};
for (const f of archivosDeLaApp) {
  const n = leer(`../src/${f}`).split('\n').filter((linea) => PATRON_ROL.test(linea)).length;
  if (n > 0) encontradas[f] = n;
}
check('las líneas que comparan un rol en cada archivo de src/ son las revisadas (si cambia alguna, revisarla contra el catálogo)', Object.fromEntries(Object.entries(encontradas).sort()), Object.fromEntries(Object.entries(EN_LA_APP).sort()));

// Lo que decide la sesión (useAuth): las tres casillas de Ventas e Infraestructura y "puede cerrar".
check('useAuth sigue dando las casillas de Ventas e Infraestructura igual', [
  auth.includes("verTodasInstalaciones: profile?.role === 'PROMOTORA' && profile?.verTodasInstalaciones === true,"),
  auth.includes("puedeCrearVentas: profile?.role === 'PROMOTORA' && profile?.puedeCrearVentas === true,"),
  auth.includes("puedeVerHistorial: profile?.role === 'INFRAESTRUCTURA' && profile?.puedeVerHistorial === true,"),
], [true, true, true]);
check('"ve todas las instalaciones", "crea ventas" y "ve el historial" de la app = ventas.verTodas, ventas.crear e infra.historial', [
  difieren((p) => p.role === 'PROMOTORA' && p.verTodasInstalaciones === true, 'ventas.verTodas'),
  difieren((p) => p.role === 'PROMOTORA' && p.puedeCrearVentas === true, 'ventas.crear'),
  difieren((p) => p.role === 'INFRAESTRUCTURA' && p.puedeVerHistorial === true, 'infra.historial'),
], [[], [], []]);

check('useAuth sigue dando los pagos adicionales de Infraestructura igual', auth.includes("puedeAgregarPagos: profile?.role === 'INFRAESTRUCTURA' && profile?.puedeAgregarPagos === true,"), true);
check('"agrega pagos adicionales" de la app = infra.agregarPagos', difieren((p) => p.role === 'INFRAESTRUCTURA' && p.puedeAgregarPagos === true, 'infra.agregarPagos'), []);
check('auditoría, novedades y asignación automática siguen siendo solo del ADMIN', [
  leer('../src/utils/auditoria.js').includes("export const veAuditoria = (rol) => rol === 'ADMIN';"),
  app.includes('useNovedades({ uid, activo: role === ROLES.ADMIN })'),
  app.includes('habilitada: role === ROLES.ADMIN, activa: asignacionAutomatica.activa'),
], [true, true, true]);
check('solo ADMIN = auditoria.ver, novedades.ver y ordenes.asignarAutomatico', ['auditoria.ver', 'novedades.ver', 'ordenes.asignarAutomatico'].map((id) => difieren((p) => p.role === 'ADMIN', id)), [[], [], []]);

// --- Modo sombra: lo que la app anota si su decisión y el catálogo no coinciden ---
const sesionDe = (p) => ({
  verTodasInstalaciones: p.role === 'PROMOTORA' && p.verTodasInstalaciones === true,
  puedeCrearVentas: p.role === 'PROMOTORA' && p.puedeCrearVentas === true,
  puedeVerHistorial: p.role === 'INFRAESTRUCTURA' && p.puedeVerHistorial === true,
  puedeAgregarPagos: p.role === 'INFRAESTRUCTURA' && p.puedeAgregarPagos === true,
  canCerrar: p.role === 'ADMIN' || (p.role !== 'ADMIN_LECTURA' && p.puedeCerrar === true),
});
const conNombres = [...perfiles, ...perfiles.map((p) => ({ ...p, username: 'eurdaneta' }))];
check('sombra: ningún perfil da diferencias', conNombres.filter((p) => diferenciasDeSombra(p, sesionDe(p)).length).map((p) => `${descripcion(p)}: ${diferenciasDeSombra(p, sesionDe(p)).join()}`).slice(0, 5), []);
check('sombra: nota una decisión distinta, una lista guardada atrasada y no dice nada sin perfil', [
  diferenciasDeSombra({ role: 'USUARIO', username: 'juan' }, { ...sesionDe({ role: 'USUARIO' }), canCerrar: true }),
  diferenciasDeSombra({ role: 'USUARIO', username: 'juan', permisos: [] }, sesionDe({ role: 'USUARIO' })),
  diferenciasDeSombra({ role: 'USUARIO', username: 'juan', permisos: permisosDe({ role: 'USUARIO', username: 'juan' }) }, sesionDe({ role: 'USUARIO' })),
  diferenciasDeSombra(null, {}),
], [['cierres.ejecutar'], ['permisos guardados atrasados'], [], []]);
check('sombra: las comprobaciones que copia siguen escritas así en la app', [
  app.includes('const canEditTickets = role === ROLES.ADMIN || role === ROLES.USUARIO;'),
  leer('../src/components/CajaApp.jsx').includes('const esAdmin = role === ROLES.ADMIN;'),
  leer('../src/components/AdministracionApp.jsx').includes('const puedeCorregirPago = role === ROLES.ADMIN || role === ROLES.ADMINISTRACION;'),
  promotora.includes('const puedeEditarPlanes = role === ROLES.ADMIN || (role === ROLES.PROMOTORA && verTodasInstalaciones);'),
  leer('../src/Root.jsx').includes('const ROLES_QUE_VEN_COMPROBANTES = [ROLES.ADMIN, ROLES.ADMIN_LECTURA, ROLES.ADMINISTRACION, ROLES.FINANZAS, ROLES.TECNICO];'),
], [true, true, true, true, true]);

// El administrador y el Admin solo lectura (App, HeaderMovil y Root): "ve la oficina como administrador" y "solo lectura".
check('App, HeaderMovil y Root siguen decidiendo igual quién es administrador y quién solo lee', [
  app.includes('const soloLectura = role === ROLES.ADMIN_LECTURA;') && app.includes('const isAdmin = role === ROLES.ADMIN || soloLectura;'),
  leer('../src/components/HeaderMovil.jsx').includes('const isAdmin = role === ROLES.ADMIN || role === ROLES.ADMIN_LECTURA;'),
  leer('../src/Root.jsx').includes('const soloLectura = auth.role === ROLES.ADMIN_LECTURA;') && leer('../src/Root.jsx').includes('const esAdmin = auth.role === ROLES.ADMIN || soloLectura;'),
], [true, true, true]);
check('"solo lectura" de la app = datos.leerTodo', difieren((p) => p.role === 'ADMIN_LECTURA', 'datos.leerTodo'), []);
check('"es administrador" de la app (ADMIN o solo lectura) = usuarios.gestionar o datos.leerTodo', perfiles.filter((p) => (p.role === 'ADMIN' || p.role === 'ADMIN_LECTURA') !== (puede(p, 'usuarios.gestionar') || puede(p, 'datos.leerTodo'))).map(descripcion).slice(0, 5), []);
const useUsers = leer('../src/hooks/useUsers.js');
check('la lista de usuarios sigue leyéndola solo ADMIN y Admin solo lectura', useUsers.includes("(role !== 'ADMIN' && role !== 'ADMIN_LECTURA')"), true);
check('leer la lista de usuarios = usuarios.gestionar o datos.leerTodo', perfiles.filter((p) => (p.role === 'ADMIN' || p.role === 'ADMIN_LECTURA') !== (puede(p, 'usuarios.gestionar') || puede(p, 'datos.leerTodo'))).map(descripcion).slice(0, 5), []);

// La oficina (ADMIN y USUARIO): avisos, bloqueos de orden y técnicos activos; TECNICO se queda como tipo de cuenta.
const tickets = leer('../src/hooks/useTickets.js');
const cuantas = (texto, parte) => texto.split(parte).length - 1;
check('useTickets sigue repartiendo igual lo de la oficina y lo del técnico', [
  cuantas(tickets, "role === 'ADMIN' || role === 'USUARIO' || role === 'TECNICO'"), cuantas(tickets, "if (role === 'ADMIN' || role === 'USUARIO') {"), cuantas(tickets, "(role !== 'ADMIN' && role !== 'USUARIO')"),
], [2, 2, 1]);
check('lo que hace la oficina en useTickets (avisos, numerar y avisar cambios) = avisos.oficina y ordenes.editar', [
  difieren((p) => p.role === 'ADMIN' || p.role === 'USUARIO', 'avisos.oficina'), difieren((p) => p.role === 'ADMIN' || p.role === 'USUARIO', 'ordenes.editar'),
], [[], []]);
check('el aviso de orden abierta (useBloqueosOrden) sigue siendo de ADMIN y USUARIO', leer('../src/hooks/useBloqueosOrden.js').includes("(rol === 'ADMIN' || rol === 'USUARIO')"), true);
check('el aviso de técnico activo o inactivo (useTechnicians) sigue siendo de ADMIN y USUARIO', leer('../src/hooks/useTechnicians.js').includes("(role === 'ADMIN' || role === 'USUARIO')"), true);
check('ver los avisos de técnicos y de órdenes abiertas = tecnicos.activar y ordenes.editar', [
  difieren((p) => p.role === 'ADMIN' || p.role === 'USUARIO', 'tecnicos.activar'), difieren((p) => p.role === 'ADMIN' || p.role === 'USUARIO', 'ordenes.editar'),
], [[], []]);

// Tareas que solo corre el ADMIN al abrir la app (para no repetirlas entre varios): completar la promotora y anotar el operador de las órdenes. Lo segundo necesita la lista de usuarios, que solo lee el ADMIN.
check('las dos tareas automáticas del ADMIN siguen siendo solo del ADMIN', [
  leer('../src/hooks/useCompletarPromotoras.js').includes("role !== 'ADMIN'"), leer('../src/hooks/useOperadorEnOrdenes.js').includes("role !== 'ADMIN'"),
], [true, true]);
check('las tareas automáticas del ADMIN = usuarios.gestionar (solo el ADMIN lo tiene)', difieren((p) => p.role === 'ADMIN', 'usuarios.gestionar'), []);

// Las pantallas de cada rol (Root): cada rol con pantalla propia tiene en su plantilla lo que esa pantalla hace.
const root = leer('../src/Root.jsx');
const pantallas = [...root.match(/const PANTALLAS = \{[^}]*\}/)[0].matchAll(/\[ROLES\.([A-Z_]+)\]:/g)].map((m) => m[1]).sort();
const DE_LA_PANTALLA = { ALMACEN: 'almacen.recibir', PROMOTORA: 'ventas.ver', FINANZAS: 'finanzas.gestionar', INFRAESTRUCTURA: 'infra.operar', ADMINISTRACION: 'cobros.completarPago', CAJA: 'caja.recibir' };
check('los roles con pantalla propia siguen siendo los mismos', pantallas, Object.keys(DE_LA_PANTALLA).sort());
check('la plantilla de cada rol con pantalla propia tiene el permiso de esa pantalla', Object.entries(DE_LA_PANTALLA).filter(([rol, id]) => !PLANTILLAS[rol].includes(id)).map(([rol]) => rol), []);
check('Root sigue dejando ver los comprobantes a los mismos roles', root.includes('const ROLES_QUE_VEN_COMPROBANTES = [ROLES.ADMIN, ROLES.ADMIN_LECTURA, ROLES.ADMINISTRACION, ROLES.FINANZAS, ROLES.TECNICO];'), true);
check('ver los comprobantes en la app = comprobantes.ver (el técnico, por ser el de la orden)', difieren((p) => ['ADMIN', 'ADMIN_LECTURA', 'ADMINISTRACION', 'FINANZAS'].includes(p.role), 'comprobantes.ver'), []);

// Administración y Caja.
const adm = leer('../src/components/AdministracionApp.jsx');
// Quién corrige el pago de un cliente: hoy la pantalla lo muestra solo al ADMIN (`esAdmin = role === ROLES.ADMIN`); DECIDIDO el 2026-12-02: también ADMINISTRACION (si lo necesita). Ese cambio se hace en main
// (la app y la regla de tickets: la corrección también escribe la copia del pago en la orden). Mientras esta rama no lo tenga, se acepta cualquiera de las dos formas.
const correccionSoloAdmin = adm.includes('const esAdmin = role === ROLES.ADMIN;');
const correccionAdminYAdministracion = adm.includes('const puedeCorregirPago = role === ROLES.ADMIN || role === ROLES.ADMINISTRACION;');
check('Administración sigue dando sus avisos solo a ADMINISTRACION', adm.includes('const esAdministracion = role === ROLES.ADMINISTRACION;'), true);
check('la corrección de pagos es del ADMIN (hoy) o del ADMIN y ADMINISTRACION (decidido, ya hecho en main)', correccionSoloAdmin || correccionAdminYAdministracion, true);
check('los avisos de Administración = avisos.administracion', difieren((p) => p.role === 'ADMINISTRACION', 'avisos.administracion'), []);
check('quien corrige el pago de un cliente (ADMIN y ADMINISTRACION) = cobros.administrar', difieren((p) => p.role === 'ADMIN' || p.role === 'ADMINISTRACION', 'cobros.administrar'), []);
const caja = leer('../src/components/CajaApp.jsx');
check('Caja sigue dejando corregir o anular una recepción solo al ADMIN', caja.includes('const esAdmin = role === ROLES.ADMIN;'), true);
check('corregir o anular una recepción = caja.anular', difieren((p) => p.role === 'ADMIN', 'caja.anular'), []);

// --- Los Workers: preguntan al catálogo. Aquí, cada decisión frente a la comprobación de rol que tenían antes ---
const inventario = leer('../cf-worker/src/inventario.js');
const tomodat = leer('../cf-worker-tomodat/src/index.js');
const avisos = leer('../cf-worker/src/index.js');
const correo = leer('../cf-worker/src/correoPago.js');
check('ningún Worker vuelve a decidir un permiso comparando el rol del que llama', [
  /llamador\.fields\?\.role|await rolActivo|rol !== 'ADMIN'|quien\.role !==/.test(avisos + inventario + correo + tomodat),
  (avisos.match(/puedeActivo\(await perfilActivo\(env, accessToken, callerUid\), 'usuarios\.gestionar'\)/g) || []).length,
  avisos.includes("puedeActivo(perfilDeRest(llamador), 'usuarios.gestionar')"),
  inventario.includes("puedeActivo(perfil, 'inventario.enviar')"), tomodat.includes("puedeActivo(perfil, 'clientes.consultar')"), correo.includes("puedeActivo(perfilDeRest(perfil), 'finanzas.correoPago')"),
], [false, 2, true, true, true, true]);
// Cuentas activas y deshabilitadas: el Worker no tiene reglas delante, así que mira las dos cosas.
const cuentas = [null, ...perfiles, ...perfiles.map((p) => ({ ...p, disabled: true })), { username: 'sinrol' }, { role: 'INVENTADO', username: 'x' }];
const distintos = (antes, ahora) => cuentas.filter((p) => Boolean(antes(p)) !== Boolean(ahora(p))).map((p) => (p ? `${descripcion(p)}${p.disabled ? ' deshabilitada' : ''}` : 'sin perfil')).slice(0, 5);
const activa = (p) => !!p && p.disabled !== true;
check('gestionar cuentas, enviar al inventario, consultar clientes y enviar el correo de un pago deciden igual que antes', [
  distintos((p) => activa(p) && p.role === 'ADMIN', (p) => puedeActivo(p, 'usuarios.gestionar')),
  distintos((p) => activa(p) && (p.role === 'ADMIN' || p.role === 'USUARIO' || (p.role !== 'ADMIN_LECTURA' && p.puedeCerrar === true)), (p) => puedeActivo(p, 'inventario.enviar')),
  distintos((p) => activa(p) && veEnviosInventario(p.username, p.role), (p) => puedeActivo(p, 'inventario.gestionar')),
  distintos((p) => activa(p) && vinculaTecnicosInventario(p.username), (p) => puedeActivo(p, 'inventario.vincular')),
  distintos((p) => activa(p) && (p.role === 'ADMIN' || p.role === 'USUARIO'), (p) => puedeActivo(p, 'clientes.consultar')),
  distintos((p) => activa(p) && (p.role === 'FINANZAS' || p.role === 'ADMIN'), (p) => puedeActivo(p, 'finanzas.correoPago')),
  distintos((p) => activa(p) && p.role === 'ADMIN', (p) => puedeActivo(p, 'finanzas.correoCualquierPago')),
], [[], [], [], [], [], [], []]);

// Los avisos push: la expresión que tenía el Worker, copiada tal cual, frente a puedeNotificar.
const notificabaAntes = (p, destino, tipo) => {
  const rol = activa(p) ? p.role || null : null;
  return rol === 'ADMIN_LECTURA' ? false : destino === 'administracion'
    ? ['ADMIN', 'USUARIO', 'TECNICO'].includes(rol) && tipo === 'pagoCliente'
    : rol === 'PROMOTORA'
      ? destino === 'oficina' && tipo === 'nuevaVenta' && p.puedeCrearVentas === true
      : rol === 'FINANZAS'
        ? destino === 'tecnico' && ['pagoTecnico', 'adelantoTecnico', 'descuentoTecnico'].includes(tipo)
        : destino === 'tecnico' ? ['ADMIN', 'USUARIO'].includes(rol) : Boolean(rol);
};
const DESTINOS = ['tecnico', 'usuarios', 'oficina', 'administracion', 'aprobadores', 'otro', undefined];
const TIPOS = ['pagoCliente', 'nuevaVenta', 'pagoTecnico', 'adelantoTecnico', 'descuentoTecnico', 'consultaCobro', undefined];
const avisosDistintos = DESTINOS.flatMap((d) => TIPOS.flatMap((tipo) => distintos((p) => notificabaAntes(p, d, tipo), (p) => puedeNotificar(p, d, tipo)).map((x) => `${d}/${tipo} ${x}`)));
check(`quién puede mandar cada aviso decide igual que antes (${cuentas.length} cuentas x ${DESTINOS.length} destinos x ${TIPOS.length} tipos)`, avisosDistintos.slice(0, 5), []);
check('los destinatarios se buscan con los mismos roles y casillas que antes', [quienesTienen('avisos.oficina'), quienesTienen('avisos.administracion'), quienesTienen('cierres.ejecutar')], [
  { roles: ['ADMIN', 'USUARIO'], casillas: [] }, { roles: ['ADMINISTRACION'], casillas: [] }, { roles: ['ADMIN'], casillas: ['puedeCerrar'] },
]);
check('el perfil que llega por la API se lee completo, y sin documento no hay perfil', [
  perfilDeRest({ fields: { role: { stringValue: 'USUARIO' }, username: { stringValue: 'ana' }, puedeCerrar: { booleanValue: true }, permisos: { arrayValue: { values: [{ stringValue: 'usuarios.gestionar' }] } } } }),
  perfilDeRest(null),
], [{ role: 'USUARIO', username: 'ana', disabled: false, puedeCerrar: true, verTodasInstalaciones: false, puedeCrearVentas: false, puedeVerHistorial: false, puedeAgregarPagos: false }, null]);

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

// --- Quién decide ya con el catálogo: los Workers. Las pantallas y el inicio de sesión todavía no (solo el modo sombra lo consulta, sin cambiar nada) ---
check('las pantallas y el inicio de sesión todavía no deciden con el catálogo', [app, auth, promotora, leer('../src/Root.jsx')].some((t) => /utils\/permisos(\.js)?'/.test(t)), false);

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
process.exit(0);
