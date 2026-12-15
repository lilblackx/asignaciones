// Prueba qué registra el módulo de Auditoría (functions/src): comparar antes y después, quién fue, la línea que se guarda,
// y qué cambios cuentan en cada colección. Es JavaScript puro: no necesita el emulador ni instalar las funciones.
import { existsSync, readFileSync } from 'node:fs';
import { cambiosDe, resumir } from '../functions/src/campos.js';
import { quienFue, resolverAutor } from '../functions/src/quien.js';
import { armarEntrada, idEntrada } from '../functions/src/entrada.js';
import { COLECCIONES, describir } from '../functions/src/colecciones.js';
import { crearBuscadorDeCierres, describirOrden, describirReporte, esBorradoDeCierre } from '../functions/src/ordenes.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}, llegó ${a}`); }
}

// --- comparar ---
check('solo los campos que cambiaron', cambiosDe({ a: 1, b: 2 }, { a: 1, b: 3 }), [{ campo: 'b', antes: '2', despues: '3' }]);
check('mapa con claves en otro orden: sin cambios', cambiosDe({ m: { x: 1, y: 2 } }, { m: { y: 2, x: 1 } }), []);
check('campos ignorados', cambiosDe({ n: 1 }, { n: 2 }, ['n']), []);
check('un texto largo queda en 300', resumir('x'.repeat(5000)).length, 300);
check('más de 30 campos se cortan', cambiosDe(null, Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`c${i}`, i]))).length, 30);
const marca = (ms) => ({ toMillis: () => ms });
check('la misma fecha de Firestore no cuenta como cambio', cambiosDe({ en: marca(5) }, { en: marca(5) }), []);
check('un campo quitado se ve vacío', cambiosDe({ a: 'x' }, {}), [{ campo: 'a', antes: 'x', despues: '' }]);

// --- quién fue ---
check('con perfil sale la persona', quienFue({ authId: 'u1', perfil: { username: 'ana', nombre: 'Ana', role: 'ADMIN' } }), { uid: 'u1', usuario: 'ana', nombre: 'Ana', rol: 'ADMIN' });
const perfiles = { u1: { username: 'ana', role: 'ADMIN' }, u2: { username: 'luis', role: 'ADMIN' } };
const autor = async (authId, antes, despues) => {
  const r = await resolverAutor({ authId, antes, despues, perfilDe: async (id) => perfiles[id] ?? null });
  return quienFue({ ...r, antes, despues }).usuario;
};
const pide = (uid, en) => ({ autorCambio: { uid, en } });
check('lo que cambia el Worker sale a nombre de quien lo pidió, también la segunda vez seguida', [await autor('sa@x.com', {}, pide('u1', 1)), await autor('sa@x.com', pide('u1', 1), pide('u1', 2))], ['ana', 'ana']);
check('el autor anotado en un cambio anterior no cuenta', await autor('sa@x.com', pide('u1', 1), { ...pide('u1', 1), n: 2 }), 'Sistema');
check('desde la app manda la sesión aunque el documento diga otra cosa', await autor('u2', {}, pide('u1', 1)), 'luis');
check('un autor anotado que no existe sigue siendo Sistema', await autor('sa@x.com', {}, pide('nadie', 1)), 'Sistema');
check('sin perfil sale Sistema', quienFue({ authId: 'sa@x.iam.gserviceaccount.com', perfil: null }).usuario, 'Sistema');
check('Sistema toma el nombre que traiga el documento', quienFue({ perfil: null, despues: { actualizadoPor: 'worker' } }).nombre, 'worker');
check('en un borrado por Sistema no se culpa al creador', quienFue({ perfil: null, antes: { por: 'ana' }, despues: null }).nombre, 'Sistema');

check('si Sistema edita, no se culpa a quien creó el documento', quienFue({ perfil: null, antes: { por: 'ana', n: 1 }, despues: { por: 'ana', n: 2 } }).nombre, 'Sistema');

// --- la línea ---
check('el mismo evento da el mismo id', idEntrada('ab/cd'), idEntrada('ab/cd'));
check('el id no lleva barras', idEntrada('ab/cd').includes('/'), false);
check('dos eventos distintos no chocan', idEntrada('ab/cd') === idEntrada('ab/ce'), false);
check('la línea junta todo', armarEntrada({
  descripcion: { grupo: 'pagos', accion: 'anular', titulo: 'Anuló pago a técnico', objeto: 'Ger', cambios: [] },
  quien: { uid: 'u1', usuario: 'ana', nombre: 'Ana', rol: 'ADMIN' }, coleccion: 'pagosTecnicos', docId: 'p1', enMs: 1000,
}), { en: 1000, uid: 'u1', usuario: 'ana', nombre: 'Ana', rol: 'ADMIN', grupo: 'pagos', accion: 'anular', titulo: 'Anuló pago a técnico', objeto: 'Ger', coleccion: 'pagosTecnicos', docId: 'p1', cambios: [] });

// --- qué se registra por colección ---
const d = (coleccion, antes, despues) => describir({ coleccion, docId: 'x', antes, despues });
check('anular un pago', d('pagosTecnicos', { tecnico: 'Ger' }, { tecnico: 'Ger', anulado: true }).titulo, 'Anuló pago a técnico');
check('anular se marca como tal', d('pagosTecnicos', { tecnico: 'Ger' }, { tecnico: 'Ger', anulado: true }).accion, 'anular');
check('borrar un recibo de Caja', d('cajaRecibos', { codigo: 'IN1' }, null).accion, 'borrar');
check('solo cambió el token de avisos', d('users', { username: 'a', fcmTokens: [] }, { username: 'a', fcmTokens: ['t'] }), null);
check('solo cambiaron quién lo pidió y la lista de permisos: no es un cambio', d('users', { username: 'a' }, { username: 'a', autorCambio: { uid: 'u1', en: 1 }, permisos: ['x'] }), null);
check('permiso nuevo a un usuario', d('users', { username: 'a' }, { username: 'a', puedeCerrar: true }).objeto, 'a');
check('el pago no repite cada revisión', d('revisionPagos', { pendientePago: true, pagoId: '' }, { pendientePago: false, pagoId: 'p' }), null);
check('crear una VN no se registra', d('registroVnTa', null, { codigo: 'VN1' }), null);
check('tasa automática sin cambio de valor', d('config', { tasa: 5, actualizadoEn: 1 }, { tasa: 5, actualizadoEn: 2 }), null);
check('colección no vigilada', d('estaciones', null, { a: 1 }), null);
check('auditoria nunca', 'auditoria' in COLECCIONES, false);
check('sin nombre conocido, el objeto es el id', d('config', { tasa: 5 }, { tasa: 6 }).objeto, 'x');

// --- órdenes y cierres ---
const o = (antes, despues) => describirOrden({ docId: '7', antes, despues });
const base = { codigo: 'IN1', estado: 'PENDIENTE', cobroBs: '10' };
check('cancelar', o(base, { ...base, estado: 'CANCELADO' }).accion, 'cancelar');
check('reabrir', o({ ...base, estado: 'FINALIZADO' }, base).accion, 'reabrir');
check('cambiar el cobro', o(base, { ...base, cobroBs: '5' }).cambios[0].campo, 'cobroBs');
check('asignar técnico en una abierta no se registra', o(base, { ...base, tecnico: 'Ger' }), null);
check('cambiar técnico en una cerrada sí', o({ ...base, estado: 'FINALIZADO' }, { ...base, estado: 'FINALIZADO', tecnico: 'Ger' }).accion, 'editar');
check('crear no se registra', o(null, base), null);
check('terminar una orden no se registra', o(base, { ...base, estado: 'FINALIZADO' }), null);
check('borrar dice cuál era', [o(base, null).accion, o(base, null).objeto], ['borrar', 'IN1']);
const detalle = Array.from({ length: 400 }, (_, i) => ({ id: String(i), codigo: `IN${i}`, cobroBs: '1' }));
const r = (antes, despues) => describirReporte({ docId: 'r', antes, despues });
const cierre = r(null, { total: 400, ticketsDetalle: detalle });
check('un cierre es una sola línea', [cierre.accion, cierre.objeto, cierre.cambios.length], ['cierre', '400 órdenes', 1]);
check('y dice qué órdenes entraron, recortado', [cierre.cambios[0].despues.startsWith('IN0, IN1, IN2'), cierre.cambios[0].despues.length], [true, 300]);
// Un borrado se calla si la orden está en un reporte reciente: meterla en uno (o rejuvenecerlo) tiene que verse.
check('añadir una orden a un reporte se registra', r({ ticketsDetalle: detalle }, { ticketsDetalle: [...detalle, { id: 'z', codigo: 'IN999' }] }).cambios, [{ campo: 'IN999', antes: '', despues: 'añadida al reporte' }]);
check('cambiar la fecha o el total de un reporte se registra', r({ createdAt: 1, total: 400, ticketsDetalle: detalle }, { createdAt: 2, total: 401, ticketsDetalle: detalle }).cambios.map((c) => c.campo), ['createdAt', 'total']);
check('editar una orden archivada', r({ ticketsDetalle: detalle }, { ticketsDetalle: detalle.map((t, i) => (i ? t : { ...t, cobroBs: '0' })) }).cambios, [{ campo: 'IN0 cobroBs', antes: '1', despues: '0' }]);
check('quitar una orden archivada', r({ ticketsDetalle: detalle }, { ticketsDetalle: detalle.slice(1) }).cambios[0].despues, 'quitada del reporte');
check('muchas órdenes cambiadas caben en 30 líneas', r({ ticketsDetalle: detalle }, { ticketsDetalle: [] }).cambios.length, 30);
check('un reporte sin cambios sensibles no se registra', r({ ticketsDetalle: detalle }, { ticketsDetalle: detalle, nota: 'x' }), null);
check('borrar un reporte', r({ total: 2, ticketsDetalle: [] }, null).accion, 'borrar');
check('borrado que viene de un cierre', esBorradoDeCierre('7', [{ ticketsDetalle: detalle }]), true);
check('borrado suelto', esBorradoDeCierre('999', [{ ticketsDetalle: detalle }]), false);
check('el id numérico también cuenta', esBorradoDeCierre('7', [{ ticketsDetalle: [{ id: 7 }] }]), true);

// --- disparadores (se revisa el código: cargarlo pide las dependencias de las funciones) ---
const ruta = new URL('../functions/index.js', import.meta.url);
const indice = existsSync(ruta) ? readFileSync(ruta, 'utf8') : '';
check('un disparador por colección vigilada, más órdenes y reportes', ['Object.keys(COLECCIONES)', "'tickets'", "'reports'"].filter((x) => !indice.includes(x)), []);
check('región, tope de instancias y reintentos', ["'us-central1'", 'maxInstances: 3', 'retry: true', "memory: '256MiB'"].filter((x) => !indice.includes(x)), []);
check('ningún disparador con comodín de colección (escucharía su propio registro)', [indice.includes('onDocumentWrittenWithAuthContext'), /(public\/data|\$\{BASE\})\/\{/.test(indice)], [true, false]);
check('un evento de hace más de una hora se descarta', indice.includes('MAX_EDAD_MS = 60 * 60 * 1000'), true);

// --- correcciones de la revisión: con los documentos que escribe de verdad la app ---
check('el saldo que mueve un pago se dice como saldo, no como edición', d('adelantosTecnicos', { aplicado: 0 }, { aplicado: 20, pagoId: 'p1' }).titulo, 'Cambió el saldo de adelanto');
check('editar el monto de un adelanto sigue siendo editar', d('adelantosTecnicos', { monto: 5, aplicado: 0 }, { monto: 9, aplicado: 0 }).titulo, 'Editó adelanto');
check('al crear un usuario el Worker deja createdBy', quienFue({ perfil: null, despues: { createdBy: 'ana' } }).nombre, 'ana');
check('las tasas de 7 días y la marca de Caja las guarda la app sola', [describir({ coleccion: 'config', docId: 'tasasDolar', antes: { dias: {} }, despues: { dias: { a: 1 } } }), describir({ coleccion: 'config', docId: 'caja', antes: { desde: 1 }, despues: { desde: 2, por: 'ana' } })], [null, null]);
const tasas = (antes, despues) => describir({ coleccion: 'config', docId: 'tasasDolar', antes, despues, enMs: EN });
const EN = Date.parse('2026-12-14T17:00:00-04:00');
const auto = { dias: { '2026-12-11': 939.32 }, actualizadoEn: EN };
const mano = { dias: { '2026-12-11': 939.32, '2026-12-14': 945.1 }, manuales: { '2026-12-14': true }, actualizadoEn: EN };
check('cargar la tasa a mano se registra', tasas(auto, mano), { grupo: 'configuracion', accion: 'editar', titulo: 'Cargó la tasa BCV a mano', objeto: 'tasa BCV', cambios: [{ campo: 'tasa del 14/12', antes: '', despues: '945.1' }] });
check('cambiarla y quitarla también', [tasas(mano, { ...mano, dias: { ...mano.dias, '2026-12-14': 950 } }).cambios[0], tasas(mano, auto).titulo, tasas(mano, auto).cambios[0].despues], [{ campo: 'tasa del 14/12', antes: '945.1', despues: '950' }, 'Quitó la tasa BCV a mano', 'volvió a la automática']);
check('un guardado automático con una tasa a mano dentro, o el día que sale de los 7, no se registra', [tasas(mano, { ...mano, dias: { ...mano.dias, '2026-12-10': 930 } }), describir({ coleccion: 'config', docId: 'tasasDolar', antes: mano, despues: { dias: { '2026-12-21': 960 } }, enMs: Date.parse('2026-12-21T10:00:00-04:00') })], [null, null]);
check('cambiar o borrar una tasa anterior sin marcarla se registra', [tasas(auto, { ...auto, dias: { '2026-12-11': 500 } }), tasas(auto, { dias: {}, actualizadoEn: EN })].map((e) => [e.titulo, e.cambios[0].despues]), [['Cambió una tasa BCV ya guardada', '500'], ['Cambió una tasa BCV ya guardada', 'borrada']]);
check('una hora falsa en el documento no esconde que se quitó la tasa a mano', tasas(mano, { ...auto, actualizadoEn: Date.parse('2030-01-01T00:00:00Z') }).titulo, 'Quitó la tasa BCV a mano');
check('las marcas del cierre y de la tasa rechazada no son cambios', describir({ coleccion: 'config', docId: 'cierreAutomatico', antes: { activo: true }, despues: { activo: true, cierreManualFecha: 'x', ultimaEjecucion: 'x', ultimaEjecucionEn: 1, ultimoResultado: 'ok', errorNotificado: 'x', rechazoAvisado: 'x' } }), null);
check('apagar el cierre automático sí', describir({ coleccion: 'config', docId: 'cierreAutomatico', antes: { activo: true }, despues: { activo: false } }).accion, 'editar');
const sinCobro = { codigo: 'IN1', estado: 'PRE-FINALIZADO' };
const terminada = (extra) => ({ ...sinCobro, estado: 'FINALIZADO', ...extra });
check('terminar poniendo el cobro por primera vez es lo normal', o(sinCobro, terminada({ cobroTipo: 'VISITA_TECNICA', cobroBs: '5' })), null);
check('terminar exonerando se registra', o(sinCobro, terminada({ cobroTipo: 'EXONERADO' })).cambios[0].despues, 'EXONERADO');
check('terminar cambiando un cobro que ya estaba se registra', o({ ...sinCobro, cobroBs: '10' }, terminada({ cobroBs: '2' })).cambios.map((c) => c.campo), ['cobroBs']);
check('el tipo de visita de una cerrada cambia el pago del técnico', o(terminada({ tipoVisita: 'REVISION' }), terminada({ tipoVisita: 'CAMBIO_EQUIPO' })).cambios[0].campo, 'tipoVisita');
let lecturas = 0;
let reloj = 0;
const buscar = crearBuscadorDeCierres(async () => { lecturas += 1; return [{ ticketsDetalle: [{ id: '1' }, { id: '2' }, { id: '3' }] }]; }, () => reloj);
check('un cierre de varias órdenes lee los reportes una sola vez', [await Promise.all(['1', '2', '3'].map((id) => buscar(id, 0))), lecturas], [[true, true, true], 1]);
check('una que no está vuelve a mirar', [await buscar('9', 0), lecturas], [false, 2]);
reloj = 61000;
check('lo leído hace más de un minuto no se reutiliza', [await buscar('1', 0), lecturas], [true, 3]);
check('cada instancia atiende pocos eventos a la vez', indice.includes('concurrency: 10'), true);

console.log(failures ? `\n${failures} FALLARON` : '\nTodo bien');
process.exit(failures ? 1 : 0);
