// Prueba la recepción de equipos en Almacén (utils/almacen): qué órdenes pasan por él, lo que se anota al recibir y cómo frena la aprobación en Revisión. No necesita el emulador.
// Uso: `npm run test:almacen`.
import { clienteNoDevolvio, esDeReconexion, razonNoDevolvio, datosTipoRetirado, errorTipoRetirado, pideTipoRetirado, armarReciboEquipo, estadoDeAlmacen, filasDeAlmacen, historialDeAlmacen, llevaEquipoPorEntregar, motivoSinAlmacen, pasaPorAlmacen, queSeEntrega, seccionesDeAlmacen, ventanaDeAlmacen, MENSAJE_PENDIENTE_ALMACEN } from '../src/utils/almacen.js';
import { aprobarPendientes, armarRevision, motivoSinAlmacen as barrera } from '../src/utils/revisionPagos.js';
import { ALMACEN_RECIBE_EQUIPOS } from '../src/constants.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

const ms = (iso) => Date.parse(`${iso}-04:00`);
const desde = { desde: '2026-11-20', activa: true };
const orden = (id, extra = {}) => ({ id, codigo: id.toUpperCase(), nombre: 'Cliente', tecnico: 'ANA', tipoTrabajo: 'AVERÍA', tipoVisita: 'CAMBIO_EQUIPO', estado: 'FINALIZADO', finalizadoEn: ms('2026-11-25T10:00:00'), ...extra });

check('entran los cambios de equipo, solos o combinados, y los retiros de equipo; lo demás no', [
  ['CAMBIO_EQUIPO', 'RECABLEADO_CAMBIO_EQUIPO', 'RECONEXION_CAMBIO_EQUIPO', 'CONECTOR_INTERNO_CAMBIO_EQUIPO', 'RETIRO_EQUIPOS', 'RECABLEADO', 'RECONEXION', 'CONECTOR_EXTERNO'].map((tipoVisita) => llevaEquipoPorEntregar({ tipoTrabajo: 'AVERÍA', tipoVisita })),
  ['CAMBIO DE EQUIPO', 'RETIRO EQUIPO', 'INSTALACIÓN', 'AVERÍA'].map((tipoTrabajo) => llevaEquipoPorEntregar({ tipoTrabajo })),
], [[true, true, true, true, true, false, false, false], [true, true, false, false]]);
check('qué se entrega, con palabras', [queSeEntrega({ tipoVisita: 'RETIRO_EQUIPOS' }), queSeEntrega({ tipoVisita: 'RECABLEADO_CAMBIO_EQUIPO' }), queSeEntrega({ tipoTrabajo: 'RETIRO EQUIPO' })], ['Retiro de equipos', 'Recableado + cambio de equipo', 'Retiro de equipos']);
check('pasan las finalizadas desde que existe; sin finalizar, anteriores o con la función apagada, no', [pasaPorAlmacen(orden('a'), desde), pasaPorAlmacen(orden('a', { estado: 'PRE-FINALIZADO' }), desde), pasaPorAlmacen(orden('a', { finalizadoEn: ms('2026-11-19T23:00:00') }), desde), pasaPorAlmacen(orden('a'), { ...desde, activa: false })], [true, false, false, false]);

check('el tipo del equipo retirado se pide en cambios y retiros (por la visita o por el trabajo), con la función encendida', [pideTipoRetirado('AVERÍA', 'CAMBIO_EQUIPO', true), pideTipoRetirado('RETIRO EQUIPO', 'RETIRO_EQUIPOS', true), pideTipoRetirado('CAMBIO DE EQUIPO', 'CONFIG_VLAN', true), pideTipoRetirado('AVERÍA', 'RECABLEADO', true), pideTipoRetirado('RETIRO EQUIPO', '', true), pideTipoRetirado('AVERÍA', 'CAMBIO_EQUIPO', false)], [true, true, true, false, false, false]);
check('es obligatorio y solo vale MRTV, MTV, MR o SM; al editar una orden vieja no se exige', [Boolean(errorTipoRetirado('AVERÍA', 'CAMBIO_EQUIPO', '', { activa: true })), Boolean(errorTipoRetirado('AVERÍA', 'CAMBIO_EQUIPO', 'ONU', { activa: true })), errorTipoRetirado('AVERÍA', 'CAMBIO_EQUIPO', 'MR', { activa: true }), errorTipoRetirado('AVERÍA', 'CAMBIO_EQUIPO', '', { activa: true, exigir: false })], [true, true, '', '']);
check('se guarda solo donde se pide; en otra visita queda vacío (así borra uno anterior)', [datosTipoRetirado('AVERÍA', 'CAMBIO_EQUIPO', 'SM', true), datosTipoRetirado('AVERÍA', 'RECABLEADO', 'SM', true)], [{ tipoEquipoRetirado: 'SM' }, { tipoEquipoRetirado: '' }]);
check('la recepción y el historial dicen el tipo, aunque la orden ya no esté leída', [armarReciboEquipo(orden('t1', { tipoEquipoRetirado: 'MTV' }), {}, { por: 'almacen', ahora: 1 }).datos.tipoEquipo, historialDeAlmacen({ t1: { codigo: 'T1', tecnico: 'ANA', tipoEquipo: 'MTV', diferencia: false, motivo: '', por: 'almacen', en: ms('2026-11-25T09:00:00') } }, [], { desde: '2026-11-21', hasta: '2026-11-27', busqueda: 'mtv' }).filas.map((f) => f.tipoEquipo)], ['MTV', ['MTV']]);

const quien = { por: 'almacen', ahora: ms('2026-11-25T12:00:00') };
const bien = armarReciboEquipo(orden('a'), {}, quien).datos;
check('recibido: sin diferencia, sin motivo y sin pedir ningún serial', [Object.keys(bien).sort(), bien.diferencia, bien.motivo, bien.por, bien.historial.length], [['codigo', 'diferencia', 'en', 'historial', 'motivo', 'por', 'tecnico', 'ticketId', 'tipoEquipo'], false, '', 'almacen', 1]);
check('si algo no cuadra, el motivo es obligatorio', armarReciboEquipo(orden('a'), { diferencia: true, motivo: '  ' }, quien).campo, 'motivo');
const conDiferencia = armarReciboEquipo(orden('a'), { diferencia: true, motivo: 'No entregó el equipo' }, quien).datos;
check('con motivo queda marcada con la diferencia', [conDiferencia.diferencia, conDiferencia.motivo], [true, 'No entregó el equipo']);
const noDevolvio = armarReciboEquipo(orden('a'), { resultado: 'NO_DEVOLVIO', razon: 'Se niega a devolverlo', motivo: ' dice que  lo pagó ' }, quien).datos;
check('el cliente no lo devolvió: queda la razón con la nota, sin diferencia y con la marca', [noDevolvio.diferencia, noDevolvio.motivo, noDevolvio.clienteNoDevolvio, clienteNoDevolvio(noDevolvio), clienteNoDevolvio(bien), 'clienteNoDevolvio' in bien, noDevolvio.historial[0].detalle], [false, 'Se niega a devolverlo: dice que lo pagó', true, true, false, false, 'El cliente no devolvió el equipo: Se niega a devolverlo: dice que lo pagó']);
check('sin la razón no se registra; con "Otro" la nota es obligatoria y es el motivo; sin nota vale la razón sola', [
  armarReciboEquipo(orden('a'), { resultado: 'NO_DEVOLVIO' }, quien).campo,
  armarReciboEquipo(orden('a'), { resultado: 'NO_DEVOLVIO', razon: 'Inventada' }, quien).campo,
  armarReciboEquipo(orden('a'), { resultado: 'NO_DEVOLVIO', razon: 'Otro', motivo: ' ' }, quien).campo,
  armarReciboEquipo(orden('a'), { resultado: 'NO_DEVOLVIO', razon: 'Otro', motivo: 'Se mudó' }, quien).datos.motivo,
  armarReciboEquipo(orden('a'), { resultado: 'NO_DEVOLVIO', razon: 'Perdió o dañó el equipo' }, quien).datos.motivo,
], ['razon', 'razon', 'motivo', 'Se mudó', 'Perdió o dañó el equipo']);
check('para Revisión, solo la razón; con "Otro", la nota completa', [razonNoDevolvio(noDevolvio), razonNoDevolvio({ motivo: 'Se niega a devolverlo' }), razonNoDevolvio({ motivo: 'Se mudó: sin dirección' })], ['Se niega a devolverlo', 'Se niega a devolverlo', 'Se mudó: sin dirección']);
check('con resultado explícito vale igual que antes', [armarReciboEquipo(orden('a'), { resultado: 'RECIBIDO', motivo: 'x' }, quien).datos.motivo, armarReciboEquipo(orden('a'), { resultado: 'DIFERENCIA' }, quien).campo, Boolean(armarReciboEquipo(orden('a'), { resultado: 'OTRA' }, quien).error)], ['', 'motivo', true]);
check('una orden sin equipo por entregar no se puede recibir', Boolean(armarReciboEquipo(orden('a', { tipoVisita: 'RECABLEADO' }), {}, quien).error), true);

check('sin recepción está pendiente; con ella (también con diferencia), recibida', [estadoDeAlmacen(orden('a'), null, desde), estadoDeAlmacen(orden('a'), bien, desde), estadoDeAlmacen(orden('a'), conDiferencia, desde)], ['PENDIENTE', 'RECIBIDO', 'RECIBIDO']);
check('el motivo que frena Revisión, solo mientras falta (si el cliente no lo devolvió, tampoco frena)', [motivoSinAlmacen(orden('a'), null, desde).startsWith(MENSAJE_PENDIENTE_ALMACEN), motivoSinAlmacen(orden('a'), conDiferencia, desde), motivoSinAlmacen(orden('a'), noDevolvio, desde)], [true, '', '']);

const varias = [orden('b1', { tecnico: 'BETO', finalizadoEn: ms('2026-11-21T08:00:00') }), orden('a1'), orden('a2', { finalizadoEn: ms('2026-11-26T08:00:00') }), orden('x', { tipoVisita: 'RECABLEADO' })];
const filas = filasDeAlmacen(varias, {}, desde);
check('la lista: de la que más lleva esperando a la más nueva; y por técnico, primero el más atrasado', [filas.map((f) => f.id), seccionesDeAlmacen(filas, { porAtraso: true }).map(([n]) => n), seccionesDeAlmacen(filas).map(([n]) => n)], [['b1', 'a1', 'a2'], ['BETO', 'ANA'], ['ANA', 'BETO']]);
check('se leen los últimos 60 días, sin ir antes de que existiera', [ventanaDeAlmacen('2026-12-05', '2026-12-01'), ventanaDeAlmacen('2027-03-01', '2026-12-01')], ['2026-12-01', '2027-01-01']);

const recibos = { a1: { ...bien, ticketId: 'a1', codigo: 'A1', en: ms('2026-11-27T09:00:00') }, b1: { ...conDiferencia, ticketId: 'b1', codigo: 'B1', tecnico: 'BETO', en: ms('2026-11-26T09:00:00') } };
const conNoDevuelto = { ...recibos, a2: { ...noDevolvio, ticketId: 'a2', codigo: 'A2', en: ms('2026-11-26T10:00:00') } };
const h2 = (op) => historialDeAlmacen(conNoDevuelto, varias, { desde: '2026-11-21', hasta: '2026-11-27', ...op });
check('historial: cuenta y filtra los que el cliente no devolvió, aparte de las diferencias', [h2().noDevueltos, h2().diferencias, h2({ marca: 'NO_DEVOLVIO' }).filas.map((f) => f.id), h2({ marca: 'DIFERENCIA' }).filas.map((f) => f.id)], [1, 1, ['a2'], ['b1']]);
const historial = (op) => historialDeAlmacen(recibos, varias, { desde: '2026-11-21', hasta: '2026-11-27', ...op });
check('historial: por día, del más nuevo al más viejo; filtra por técnico, diferencia y búsqueda', [historial().dias.map((d) => [d.dia, d.filas.map((f) => f.id)]), historial().diferencias, historial({ tecnico: 'BETO' }).filas.map((f) => f.id), historial({ soloDiferencia: true }).filas.map((f) => f.id), historial({ busqueda: 'a1' }).filas.map((f) => f.id)], [[['2026-11-27', ['a1']], ['2026-11-26', ['b1']]], 1, ['b1'], ['b1'], ['a1']]);

// Revisión usa la fecha real del módulo: una orden finalizada después de que empiece (se prueba según esté encendido). Sin pago que registrar (exonerada), para que solo cuente Almacén.
const futura = Date.now() + 2 * 24 * 3600 * 1000;
const item = { clave: 'o1', estadoRevision: 'PENDIENTE', concepto: 'AVERIA', conceptoOriginal: 'AVERIA', tecnico: 'ANA', tecnicoOriginal: 'ANA', firma: 'f', dia: '2026-12-02', revision: null, orden: orden('o1', { finalizadoEn: futura, cobroTipo: 'EXONERADO' }) };
const sin = armarRevision(item, 'APROBAR', { por: 'admin', ahora: futura });
check(`Revisión no aprueba mientras Almacén no reciba (${ALMACEN_RECIBE_EQUIPOS ? 'encendido' : 'apagado'}), y tampoco sin detalles`, [Boolean(sin.error?.startsWith(MENSAJE_PENDIENTE_ALMACEN)), Boolean(barrera(item)), Boolean(armarRevision(item, 'APROBAR', { por: 'admin', ahora: futura, sinDetalles: 'motivo' }).error?.startsWith(MENSAJE_PENDIENTE_ALMACEN))], [ALMACEN_RECIBE_EQUIPOS, ALMACEN_RECIBE_EQUIPOS, ALMACEN_RECIBE_EQUIPOS]);
const recibidoItem = { ...item, almacen: conDiferencia };
check('con el equipo recibido, aunque sea con diferencia, ya no la frena Almacén', [barrera(recibidoItem), Boolean(armarRevision(recibidoItem, 'APROBAR', { por: 'admin', ahora: futura }).error)], ['', false]);
const bloque = aprobarPendientes([item, { ...recibidoItem, clave: 'o2' }], { por: 'admin', ahora: futura });
check('aprobar en bloque deja fuera la que espera a Almacén y dice por qué', [bloque.documentos.map((d) => d.id), bloque.omitidas.map((o) => o.sinAlmacen)], ALMACEN_RECIBE_EQUIPOS ? [['o2'], [true]] : [['o1', 'o2'], []]);

check('Almacén marca el equipo de una reconexión (visita o tipo de trabajo) y no el de un cambio normal',
  [esDeReconexion({ tipoTrabajo: 'AVERÍA', tipoVisita: 'RECONEXION_CAMBIO_EQUIPO' }), esDeReconexion({ tipoTrabajo: 'RECONEXIÓN', tipoVisita: 'CAMBIO_EQUIPO' }), esDeReconexion({ tipoTrabajo: 'AVERÍA', tipoVisita: 'CAMBIO_EQUIPO' }), esDeReconexion({ tipoTrabajo: 'RETIRO EQUIPO', tipoVisita: 'RETIRO_EQUIPOS' }), esDeReconexion(null)],
  [true, true, false, false, false]);

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
