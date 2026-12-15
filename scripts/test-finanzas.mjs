// Prueba las cuentas del módulo de Finanzas (src/utils/finanzas.js): qué órdenes se le pagan al técnico, el total
// por técnico con las tarifas, que una orden ya pagada no se cobre dos veces y cómo se arma un pago. No necesita el emulador.
// Uso: `npm run test:finanzas`.
import { faltanCierres, ventanaCubierta } from '../src/hooks/useCargarHastaCubrir.js';
import {
  CONCEPTOS_PAGO, DIAS_POR_PAGAR, rangoPorPagar, rangoPorRevisar, FECHA_CORTE, textoFechaCorte, corteTodaviaNoLlega, rangoPagable, ordenesYaPagadas, mudanzasSinTipo, claveRegistro, registrosPagables, MAX_ESCRITURAS_POR_PAGO, SIN_TECNICO, aBs, armarPago, bolivares, columnasPagosTecnico, columnasResumenPagado, cifrasPagos, cifrasResumenPagado, claveOrden, conceptoDeEscalada, conceptoDePago, escaladasSinConcepto, conceptosSinTarifa, dolares, filaPagoTecnico, filaResumenPagado, frasePagado, grupoDePago, gruposDelReporte, ordenesPagables, parseTarifa, parseTasaDolar, resumenPagado, resumenPagos, sumaPagado, textoGrupos, tarifasCompletas, totalesPagados, totalPendiente,
} from '../src/utils/finanzas.js';
import { ROLES, etiquetaRol } from '../src/constants.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

// 2026-10-14 12:00 en Caracas (UTC-4) = 16:00 UTC.
const DIA = (n) => Date.UTC(2026, 9, n, 16, 0, 0);
const rango = { desde: '2026-10-01', hasta: '2026-10-31' };
let n = 0;
const orden = (extra) => ({ id: `o${++n}`, codigo: `IO${n}`, nombre: `Cliente ${n}`, estado: 'FINALIZADO', tecnico: 'GERARDO', createdAt: DIA(1), finalizadoEn: DIA(14), tipoTrabajo: 'AVERÍA', cobroBs: '5.696', cobroTipo: 'VISITA_TECNICA', ...extra });

const instalacion = orden({ tipoTrabajo: 'INSTALACIÓN', cobroBs: null, cobroTipo: null });
const averiaCobrada = orden({});
const averiaExonerada = orden({ cobroBs: null, cobroTipo: 'EXONERADO' });
const lowSignal = orden({ tipoTrabajo: 'LOW SIGNAL', cobroBs: null, cobroTipo: null });
const averiaSinCobro = orden({ cobroBs: null, cobroTipo: null });
const averiaGarantia = orden({ falla: 'GARANTIA' });
const averiaCancelada = orden({ estado: 'CANCELADO', canceladaEn: DIA(14), finalizadoEn: null });
const mudanza = orden({ tipoTrabajo: 'MUDANZA', falla: 'Interna' });
const garantiaVisita = orden({ tipoTrabajo: 'GARANTIA' });
const validacion = orden({ tipoTrabajo: 'VALIDACION NAP' });
const otroTecnico = orden({ tecnico: 'LUIS', tipoTrabajo: 'INSTALACIÓN', cobroBs: null, cobroTipo: null });
const sinTecnico = orden({ tecnico: '', tipoTrabajo: 'INSTALACIÓN', cobroBs: null, cobroTipo: null });
const fueraDeRango = orden({ finalizadoEn: Date.UTC(2026, 8, 20, 16), tipoTrabajo: 'INSTALACIÓN', cobroBs: null, cobroTipo: null });
const pendiente = orden({ estado: 'PENDIENTE', finalizadoEn: null });
const todas = [instalacion, averiaCobrada, averiaExonerada, lowSignal, averiaSinCobro, averiaGarantia, averiaCancelada, mudanza, garantiaVisita, otroTecnico, sinTecnico, fueraDeRango, pendiente];

// --- El rol ---
check('el rol existe y se muestra tal cual', [ROLES.FINANZAS, etiquetaRol('FINANZAS')], ['FINANZAS', 'Finanzas']);

// --- Qué se le paga al técnico ---
check('instalación finalizada: se paga', conceptoDePago(instalacion, 'INSTALACIONES'), 'INSTALACION');
check('avería cobrada y exonerada: se pagan', [conceptoDePago(averiaCobrada, 'AVERIAS'), conceptoDePago(averiaExonerada, 'AVERIAS')], ['AVERIA', 'AVERIA']);
check('low signal siempre se paga, con su propia tarifa', conceptoDePago(lowSignal, 'AVERIAS'), 'LOW_SIGNAL');
check('avería sin cobro registrado, garantía y cancelada no se pagan', [conceptoDePago(averiaSinCobro, 'AVERIAS'), conceptoDePago(averiaGarantia, 'AVERIAS'), conceptoDePago(averiaCancelada, 'AVERIAS')], [null, null, null]);
check('mudanza interna cobrada se paga con su precio; la garantía no', [conceptoDePago(mudanza, 'VISITAS'), conceptoDePago(garantiaVisita, 'VISITAS')], ['MUDANZA_INTERNA', null]);
const mudanzaSinTipo = orden({ tipoTrabajo: 'MUDANZA', falla: '' });
check('la mudanza externa tiene su propio precio, y una sin tipo no se paga', [conceptoDePago(orden({ tipoTrabajo: 'MUDANZA', falla: 'Externa' }), 'VISITAS'), conceptoDePago(mudanzaSinTipo, 'VISITAS')], ['MUDANZA_EXTERNA', null]);
check('las mudanzas sin tipo se listan aparte (con su código y técnico), no las que ya lo tienen ni las de otro periodo', [mudanzasSinTipo([mudanzaSinTipo, mudanza, orden({ tipoTrabajo: 'MUDANZA', falla: 'Externa' }), orden({ tipoTrabajo: 'MUDANZA', falla: '', finalizadoEn: Date.UTC(2026, 8, 5) })], rango).map((i) => [i.orden.id, i.orden.codigo, i.tecnico])], [[[mudanzaSinTipo.id, mudanzaSinTipo.codigo, 'GERARDO']]]);
check('una mudanza sin tipo no entra a las órdenes pagables', ordenesPagables([mudanzaSinTipo], rango).length, 0);
const elegido = { [claveOrden(mudanzaSinTipo)]: 'EXTERNA' };
check('el tipo que elige Finanzas para una mudanza de un cierre la paga como ese tipo y la saca de la lista', [conceptoDePago(mudanzaSinTipo, 'VISITAS', elegido), ordenesPagables([mudanzaSinTipo], rango, { tiposMudanza: elegido }).map((i) => i.concepto), mudanzasSinTipo([mudanzaSinTipo], rango, { tiposMudanza: elegido }).length], ['MUDANZA_EXTERNA', ['MUDANZA_EXTERNA'], 0]);
check('el tipo de la propia orden gana al que eligió Finanzas', conceptoDePago(mudanza, 'VISITAS', { [claveOrden(mudanza)]: 'EXTERNA' }), 'MUDANZA_INTERNA');
check('un tipo elegido que no es interna ni externa no cuenta', conceptoDePago(mudanzaSinTipo, 'VISITAS', { [claveOrden(mudanzaSinTipo)]: 'OTRA' }), null);
check('un retiro de equipo se paga con el mismo precio de la avería', conceptoDePago(orden({ tipoTrabajo: 'RETIRO EQUIPO' }), 'VISITAS'), 'AVERIA');
check('un pago hecho cuando la visita tenía precio aparte cuenta como avería', resumenPagado([{ tecnico: 'GERARDO', desde: '2026-10-01', hasta: '2026-10-31', creadoEn: DIA(14), total: 8.5, cantidadOrdenes: 2, cantidades: { VISITA: 1, AVERIA: 1 } }], rango).porTecnico[0].cantidades.AVERIA, 2);
check('una validación de NAP finalizada se paga con su propia tarifa, tenga cobro o no', [conceptoDePago(validacion, 'VNTA'), conceptoDePago(orden({ tipoTrabajo: 'VALIDACION NAP', cobroBs: null, cobroTipo: null }), 'VNTA')], ['VALIDACION_NAP', 'VALIDACION_NAP']);

const items = ordenesPagables(todas, rango);
check('las órdenes pagables del periodo', items.map((i) => [i.orden.id, i.concepto, i.tecnico]).sort(), [
  [instalacion.id, 'INSTALACION', 'GERARDO'], [averiaCobrada.id, 'AVERIA', 'GERARDO'], [averiaExonerada.id, 'AVERIA', 'GERARDO'], [lowSignal.id, 'AVERIA', 'GERARDO'],
  [mudanza.id, 'MUDANZA_INTERNA', 'GERARDO'], [otroTecnico.id, 'INSTALACION', 'LUIS'], [sinTecnico.id, 'INSTALACION', SIN_TECNICO],
].map((f) => (f[0] === lowSignal.id ? [f[0], 'LOW_SIGNAL', f[2]] : f)).sort());
check('filtrar por técnico', ordenesPagables(todas, rango, { tecnico: 'luis' }).map((i) => i.orden.id), [otroTecnico.id]);

// --- Recableado: tarifa propia ---
const averiaRecableado = orden({ tipoVisita: 'RECABLEADO' });
const visitaRecableado = orden({ tipoTrabajo: 'MUDANZA', tipoVisita: 'RECABLEADO', cobroBs: null, cobroTipo: 'EXONERADO' });
const recableadoGarantia = orden({ tipoVisita: 'RECABLEADO', falla: 'GARANTIA' });
const recableadoCancelado = orden({ tipoVisita: 'RECABLEADO', estado: 'CANCELADO', canceladaEn: DIA(14), finalizadoEn: null });
const instalacionConRecableado = orden({ tipoTrabajo: 'INSTALACIÓN', tipoVisita: 'RECABLEADO', cobroBs: null, cobroTipo: null });
check('una avería que se paga y fue recableado se paga como recableado', conceptoDePago(averiaRecableado, 'AVERIAS'), 'RECABLEADO');
check('una visita exonerada que fue recableado también', conceptoDePago(visitaRecableado, 'VISITAS'), 'RECABLEADO');
check('un recableado en garantía, cancelado o una instalación no cambian de concepto', [conceptoDePago(recableadoGarantia, 'AVERIAS'), conceptoDePago(recableadoCancelado, 'AVERIAS'), conceptoDePago(instalacionConRecableado, 'INSTALACIONES')], [null, null, 'INSTALACION']);
const filasRec = resumenPagos(ordenesPagables([averiaRecableado, visitaRecableado, averiaCobrada], rango), tarifasCompletas({ INSTALACION: 20, AVERIA: 3.5, MUDANZA_INTERNA: 5, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 0, TRABAJO_ADICIONAL: 0, RECABLEADO: 8 }), new Set());
check('GERARDO: 2 recableados × 8 + 1 avería × 3,50 = 19,50', [filasRec[0].cantidades, filasRec[0].total], [{ INSTALACION: 0, AVERIA: 1, MUDANZA_INTERNA: 0, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 0, TRABAJO_ADICIONAL: 0, RECABLEADO: 2, LOW_SIGNAL: 0, CAMBIO_EQUIPO: 0 }, 19.5]);
check('sin precio de recableado avisa y no suma', conceptosSinTarifa(filasRec[0], tarifasCompletas({ INSTALACION: 20, AVERIA: 3.5, MUDANZA_INTERNA: 5, LOW_SIGNAL: 3.5 })), ['Recableado']);

// --- Lo ya pagado, por técnico ---
const ya = totalesPagados([{ tecnico: 'GERARDO', monto: 3.5 }, { tecnico: 'GERARDO', monto: 20 }, { tecnico: 'LUIS', monto: 5 }]);
check('lo pagado por técnico', ya, { GERARDO: { ordenes: 2, total: 23.5, bs: 0 }, LUIS: { ordenes: 1, total: 5, bs: 0 } });
check('suma de lo pagado', sumaPagado(Object.values(ya)), { ordenes: 3, monto: 28.5, bs: 0 });
check('las cifras: total a pagar, técnicos por pagar y pagado', cifrasPagos(resumenPagos(items, tarifasCompletas({ INSTALACION: 20, AVERIA: 3.5, MUDANZA_INTERNA: 5, LOW_SIGNAL: 3.5 }), new Set()).filter((f) => f.tecnico !== SIN_TECNICO), { ordenes: 3, monto: 28.5 }).map((c) => [c.etiqueta, c.valor]), [['Total a pagar', dolares(55.5)], ['Técnicos por pagar', 2], ['Pagado', dolares(28.5)]]);

// --- Totales con tarifas ---
const tarifas = tarifasCompletas({ INSTALACION: 20, AVERIA: 3.5, MUDANZA_INTERNA: 5, LOW_SIGNAL: 3.5 });
check('las tarifas faltantes valen 0', tarifasCompletas({ INSTALACION: 20 }), { INSTALACION: 20, AVERIA: 0, MUDANZA_INTERNA: 0, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 0, TRABAJO_ADICIONAL: 0, RECABLEADO: 0, LOW_SIGNAL: 0, CAMBIO_EQUIPO: 0 });
const filas = resumenPagos(items, tarifas, new Set());
const gerardo = filas.find((f) => f.tecnico === 'GERARDO');
check('GERARDO: 1 instalación, 1 visita, 2 averías y 1 low signal', gerardo.cantidades, { INSTALACION: 1, AVERIA: 2, MUDANZA_INTERNA: 1, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 0, TRABAJO_ADICIONAL: 0, RECABLEADO: 0, LOW_SIGNAL: 1, CAMBIO_EQUIPO: 0 });
check('GERARDO: 20 + 5 + 3 × 3,50 = 35,50', gerardo.total, 35.5);
check('de más a menos por pagar', filas.map((f) => f.tecnico), ['GERARDO', 'LUIS', SIN_TECNICO]);
check('total por pagar de todos', totalPendiente(filas), 75.5);

// --- Una orden ya pagada no se paga dos veces ---
const yaPagadas = new Set([claveOrden(averiaCobrada), claveOrden(lowSignal)]);
const despues = resumenPagos(items, tarifas, yaPagadas).find((f) => f.tecnico === 'GERARDO');
check('las ya pagadas salen de lo pendiente', [despues.cantidades.AVERIA, despues.total, despues.pagadas], [1, 28.5, 2]);
check('si todo está pagado no queda nada por pagar', resumenPagos(items, tarifas, new Set(items.map((i) => i.clave))).every((f) => f.pendientes.length === 0 && f.total === 0), true);
check('avisa de los conceptos sin tarifa', conceptosSinTarifa(gerardo, tarifasCompletas({ INSTALACION: 20 })), ['Avería o visita técnica', 'Mudanza interna', 'Low signal']);
check('con todas las tarifas no avisa', conceptosSinTarifa(gerardo, tarifas), []);

// --- Armar un pago ---
const ahora = DIA(20);
const pago = armarPago(gerardo, rango, tarifas, { por: 'fina', ahora, nota: '  Quincena  1 ' });
check('el pago lleva técnico, periodo, total y quién lo hizo', [pago.pago.tecnico, pago.pago.desde, pago.pago.hasta, pago.pago.total, pago.pago.cantidadOrdenes, pago.pago.por, pago.pago.anulado], ['GERARDO', '2026-10-01', '2026-10-31', 35.5, 5, 'fina', false]);
check('la nota se limpia', pago.pago.nota, 'Quincena 1');
check('guarda las tarifas de ese momento', pago.pago.tarifas, { INSTALACION: 20, AVERIA: 3.5, MUDANZA_INTERNA: 5, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 0, TRABAJO_ADICIONAL: 0, RECABLEADO: 0, LOW_SIGNAL: 3.5, CAMBIO_EQUIPO: 0 });
check('una fila por orden, con el monto de su concepto', pago.ordenes.map((o) => [o.datos.concepto, o.datos.monto]).sort(), [['AVERIA', 3.5], ['AVERIA', 3.5], ['INSTALACION', 20], ['LOW_SIGNAL', 3.5], ['MUDANZA_INTERNA', 5]]);
check('cada fila apunta al pago', pago.ordenes.every((o) => o.datos.pagoId === pago.pagoId), true);
check('los montos de las filas suman el total', Math.round(pago.ordenes.reduce((s, o) => s + o.datos.monto, 0) * 100) / 100, pago.pago.total);
check('sin técnico no se paga', armarPago(filas.find((f) => f.tecnico === SIN_TECNICO), rango, tarifas, { por: 'fina', ahora }).error !== undefined, true);
check('sin tarifas el total es 0 y no se paga', armarPago(resumenPagos(items, tarifasCompletas({}), new Set())[0], rango, tarifasCompletas({}), { por: 'fina', ahora }).error !== undefined, true);
check('sin órdenes pendientes no se paga', armarPago({ ...gerardo, pendientes: [] }, rango, tarifas, { por: 'fina', ahora }).error !== undefined, true);
check('demasiadas órdenes para un lote se rechazan', armarPago({ ...gerardo, pendientes: Array.from({ length: 451 }, () => gerardo.pendientes[0]) }, rango, tarifas, { por: 'fina', ahora }).error !== undefined, true);
check('cada orden pagada marca su revisión: ya no está pendiente de pago y guarda el pago', [pago.revisiones.length === pago.ordenes.length, pago.revisiones.every((r, i) => r.id === pago.ordenes[i].id && r.datos.pendientePago === false && r.datos.pagoId === pago.pagoId), pago.revisiones[0].datos], [true, true, { pendientePago: false, pagoId: pago.pagoId }]);
const unaOrden = gerardo.pendientes[0];
const conN = (n) => armarPago({ ...gerardo, pendientes: Array.from({ length: n }, () => unaOrden) }, rango, tarifas, { por: 'fina', ahora });
check('el pago, sus órdenes y la marca de cada revisión caben en un lote de 500: 249 órdenes sí (499 escrituras), 250 no (501)', [conN(249).error, conN(250).error !== undefined], [undefined, true]);
check('el id del pago no repite entre técnicos ni instantes', new Set([pago.pagoId, armarPago(filas.find((f) => f.tecnico === 'LUIS'), rango, tarifas, { por: 'fina', ahora }).pagoId, armarPago(gerardo, rango, tarifas, { por: 'fina', ahora: ahora + 1 }).pagoId]).size, 3);

// --- Tarifas escritas a mano ---
check('tarifas válidas', ['5', '5,50', '5.5', '0', ' 12 '].map((t) => parseTarifa(t).valor), [5, 5.5, 5.5, 0, 12]);
check('tarifas inválidas', ['', 'abc', '-3', '5,555', '1000000', '1,2,3'].map((t) => parseTarifa(t).error !== undefined), [true, true, true, true, true, true]);

check('los conceptos con precio son nueve', CONCEPTOS_PAGO.map((c) => c.id), ['INSTALACION', 'AVERIA', 'MUDANZA_INTERNA', 'MUDANZA_EXTERNA', 'VALIDACION_NAP', 'TRABAJO_ADICIONAL', 'RECABLEADO', 'LOW_SIGNAL', 'CAMBIO_EQUIPO']);

// --- Resumen de lo pagado ---
const dia = (n) => Date.UTC(2026, 9, n, 16, 0, 0);
const pagosPrueba = [
  { id: 'p1', tecnico: 'REINEL BRAVO', total: 245, cantidadOrdenes: 15, cantidades: { INSTALACION: 5, AVERIA: 10, MUDANZA_INTERNA: 0, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 0, TRABAJO_ADICIONAL: 0, RECABLEADO: 0 }, creadoEn: dia(15), anulado: false },
  { id: 'p2', tecnico: 'REINEL BRAVO', total: 40, cantidadOrdenes: 4, cantidades: { INSTALACION: 0, AVERIA: 2, MUDANZA_INTERNA: 1, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 0, TRABAJO_ADICIONAL: 0, RECABLEADO: 1 }, creadoEn: dia(18), anulado: false },
  { id: 'p3', tecnico: 'GERARDO MOLERO', total: 100, cantidadOrdenes: 10, cantidades: { AVERIA: 10 }, creadoEn: dia(16), anulado: false },
  { id: 'p4', tecnico: 'GERARDO MOLERO', total: 999, cantidadOrdenes: 99, cantidades: { AVERIA: 99 }, creadoEn: dia(16), anulado: true },
  { id: 'p5', tecnico: 'LUIS', total: 50, cantidadOrdenes: 5, cantidades: { AVERIA: 5 }, creadoEn: Date.UTC(2026, 8, 1, 16) },
];
const pagado = resumenPagado(pagosPrueba, rango);
check('el resumen suma lo pagado: no cuenta lo anulado ni lo de otro periodo', [pagado.total, pagado.ordenes, pagado.pagos, pagado.porTecnico.length], [385, 29, 3, 2]);
check('REINEL: 245 + 40 por 19 órdenes en 2 pagos, con el detalle por concepto', pagado.porTecnico[0], { tecnico: 'REINEL BRAVO', pagos: 2, ordenes: 19, total: 285, bonos: 0, descuento: 0, neto: 285, cantidades: { INSTALACION: 5, AVERIA: 12, MUDANZA_INTERNA: 1, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 0, TRABAJO_ADICIONAL: 0, RECABLEADO: 1, LOW_SIGNAL: 0, CAMBIO_EQUIPO: 0 }, ultimo: dia(18), bs: 0 });
check('GERARDO: un pago de 100 por 10 órdenes (un cantidades incompleto no rompe)', [pagado.porTecnico[1].total, pagado.porTecnico[1].ordenes, pagado.porTecnico[1].cantidades.INSTALACION], [100, 10, 0]);
check('la frase del reporte', frasePagado({ tecnico: 'REINEL BRAVO', ordenes: 15, total: 245 }), `Se pagó ${dolares(245)} por 15 órdenes a Reinel Bravo`);
check('filtrar por técnico', resumenPagado(pagosPrueba, rango, { tecnico: 'gerardo molero' }).total, 100);
check('las cifras del reporte', cifrasResumenPagado(pagado).map((c) => [c.etiqueta, c.valor]), [['Total pagado', dolares(385)], ['Órdenes pagadas', 29], ['Técnicos pagados', 2]]);
check('sin pagos el resumen está vacío', resumenPagado([], rango), { total: 0, neto: 0, bs: 0, ordenes: 0, pagos: 0, porTecnico: [] });

const conExtras = resumenPagado([{ tecnico: 'ABRAHAM', total: 296.3, bonos: 100, neto: 396.3, cantidadOrdenes: 26, creadoEn: dia(15), tasa: 500 }, { tecnico: 'EDGAR', total: 228.64, bonos: 120, descuento: 25, neto: 323.64, cantidadOrdenes: 18, creadoEn: dia(15), tasa: 500 }], rango);
check('lo pagado es lo entregado: suma adicionales y garantías y resta descuentos, en dólares y en bolívares', [cifrasResumenPagado(conExtras)[0].valor, conExtras.porTecnico.map((f) => f.bs).sort((a, b) => a - b), frasePagado(conExtras.porTecnico.find((f) => f.tecnico === 'ABRAHAM'))], [dolares(719.94), [161820, 198150], `Se pagó ${dolares(396.3)} por 26 órdenes a Abraham`]);

// --- Bolívares con la tasa BCV del dólar ---
check('la API trae el promedio y la fecha', parseTasaDolar({ moneda: 'USD', promedio: 569.604, fechaActualizacion: '2026-10-20T11:00:00.000Z' }), { tasa: 569.6, fecha: Date.parse('2026-10-20T11:00:00.000Z') });
check('sin promedio usa la venta; sin tasa usable no hay tasa', [parseTasaDolar({ venta: 570 })?.tasa, parseTasaDolar({ promedio: 0 }), parseTasaDolar({ promedio: 'x' }), parseTasaDolar(null)], [570, null, null, null]);
check('dólares a bolívares', [aBs(245, 569.6), aBs(0.5, 569.6), aBs(10, null), aBs(10, 0)], [139552, 284.8, null, null]);
check('el texto en bolívares lleva espacio fijo y dos decimales', [bolivares(139552), bolivares(null)], [`139.552,00${String.fromCharCode(160)}Bs`, '-']);
const conTasa = armarPago({ ...gerardo }, rango, tarifasCompletas({ INSTALACION: 20, AVERIA: 3.5, MUDANZA_INTERNA: 5, LOW_SIGNAL: 3.5 }), { por: 'fina', ahora: dia(20), tasa: 569.604 });
check('el pago guarda la tasa de su momento', [conTasa.pago.tasa, armarPago({ ...gerardo }, rango, tarifasCompletas({ INSTALACION: 20, AVERIA: 3.5, MUDANZA_INTERNA: 5, LOW_SIGNAL: 3.5 }), { por: 'fina', ahora: dia(20) }).pago.tasa], [569.6, undefined]);
const pagosBs = [
  { tecnico: 'REINEL BRAVO', total: 245, cantidadOrdenes: 15, cantidades: { AVERIA: 15 }, creadoEn: dia(15), tasa: 500 },
  { tecnico: 'REINEL BRAVO', total: 40, cantidadOrdenes: 4, cantidades: { AVERIA: 4 }, creadoEn: dia(18) },
];
const rBs = resumenPagado(pagosBs, rango, { tasa: 600 });
check('cada pago convierte con la tasa de su momento; el que no la guardó, con la de hoy', [rBs.porTecnico[0].bs, rBs.bs], [146500, 146500]);
check('lo pagado en bolívares por técnico con la tasa de cada pago', (({ REINEL }) => REINEL.bs)(totalesPagados([{ tecnico: 'REINEL', monto: 10, pagoId: 'a' }, { tecnico: 'REINEL', monto: 10, pagoId: 'b' }], (id) => ({ a: 500, b: 600 })[id])), 11000);
check('las cifras muestran los bolívares', [cifrasPagos(resumenPagos(items, tarifasCompletas({ INSTALACION: 20, AVERIA: 3.5, MUDANZA_INTERNA: 5, LOW_SIGNAL: 3.5 }), new Set()).filter((f) => f.tecnico !== SIN_TECNICO), { ordenes: 3, monto: 28.5, bs: 14250 }, 500).map((c) => c.detalle)[0], cifrasResumenPagado(rBs)[0].detalle], [bolivares(27750), bolivares(146500)]);

// --- El reporte agrupa en instalaciones y averías (todo lo que no es instalación es avería) ---
check('visitas, averías y recableados cuentan como averías', gruposDelReporte({ INSTALACION: 5, AVERIA: 12, MUDANZA_INTERNA: 1, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 0, TRABAJO_ADICIONAL: 0, RECABLEADO: 1 }), { instalaciones: 5, averias: 14, validacionesNap: 0, adicionales: 0 });
check('un cantidades incompleto o vacío no rompe', [gruposDelReporte({ AVERIA: 3 }), gruposDelReporte(undefined)], [{ instalaciones: 0, averias: 3, validacionesNap: 0, adicionales: 0 }, { instalaciones: 0, averias: 0, validacionesNap: 0, adicionales: 0 }]);
check('el texto del reporte nombra los grupos que tienen órdenes', [textoGrupos({ INSTALACION: 6, AVERIA: 13, MUDANZA_INTERNA: 4, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 0, TRABAJO_ADICIONAL: 0, RECABLEADO: 1 }), textoGrupos({ INSTALACION: 1 }), textoGrupos({ MUDANZA_EXTERNA: 1 }), textoGrupos({})], ['6 instalaciones · 18 averías', '1 instalación', '1 avería', '']);
check('las columnas y la fila del reporte traen instalaciones, averías, validaciones de NAP y trabajos adicionales', [columnasResumenPagado().map((c) => c.titulo), filaResumenPagado({ tecnico: 'REINEL', ordenes: 24, total: 230, bs: 202832.4, cantidades: { INSTALACION: 6, AVERIA: 13, MUDANZA_INTERNA: 4, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 0, TRABAJO_ADICIONAL: 0, RECABLEADO: 1 } })], [['Técnico', 'Órdenes pagadas', 'Instalaciones', 'Averías', 'Val. NAP', 'Trab. adicional', 'Total órdenes', 'Bonos y adicionales', 'Descuentos', 'Neto pagado', 'Total en Bs'], ['REINEL', '24', '6', '18', '0', '0', dolares(230), dolares(0), dolares(0), dolares(230), bolivares(202832.4)]]);

check('cada orden pagada se nombra instalación o avería', [grupoDePago('INSTALACION'), grupoDePago('AVERIA'), grupoDePago('MUDANZA_EXTERNA'), grupoDePago('RECABLEADO')], ['Instalación', 'Avería', 'Avería', 'Avería']);
check('la tabla por pagar del documento trae los mismos cuatro grupos', [columnasPagosTecnico().map((c) => c.titulo), filaPagoTecnico({ tecnico: 'REINEL', pendientes: new Array(24), total: 230, cantidades: { INSTALACION: 6, AVERIA: 13, MUDANZA_INTERNA: 4, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 0, TRABAJO_ADICIONAL: 0, RECABLEADO: 1 } }, 500)], [['Técnico', 'Órdenes', 'Instalaciones', 'Averías', 'Val. NAP', 'Trab. adicional', 'Total órdenes', 'Bonos y adicionales', 'Descuentos', 'Total por pagar', 'En Bs'], ['REINEL', '24', '6', '18', '0', '0', dolares(230), dolares(0), dolares(0), dolares(230), bolivares(115000)]]);

// --- Low signal y cambio de equipo: precio propio, pero en el reporte siguen siendo averías ---
const cambioEquipo = orden({ tipoTrabajo: 'CAMBIO DE EQUIPO', falla: 'SM', cobroBs: '30', cobroTipo: 'OTRO_MONTO', cobroMoneda: 'USD' });
const visitaCambio = orden({ tipoTrabajo: 'AVERÍA', tipoVisita: 'CAMBIO_EQUIPO' });
check('el cambio de equipo (el trabajo o la visita) se paga con su tarifa', [conceptoDePago(cambioEquipo, 'AVERIAS'), conceptoDePago(visitaCambio, 'AVERIAS')], ['CAMBIO_EQUIPO', 'CAMBIO_EQUIPO']);
check('el recableado gana al cambio de equipo, y una avería común sigue siendo avería', [conceptoDePago(orden({ tipoVisita: 'RECABLEADO', tipoTrabajo: 'CAMBIO DE EQUIPO' }), 'AVERIAS'), conceptoDePago(averiaCobrada, 'AVERIAS')], ['RECABLEADO', 'AVERIA']);
const filasNuevos = resumenPagos(ordenesPagables([cambioEquipo, lowSignal, averiaCobrada], rango), tarifasCompletas({ AVERIA: 4, LOW_SIGNAL: 3, CAMBIO_EQUIPO: 10 }), new Set());
check('cada uno con su precio: 10 + 3 + 4 = 17', [filasNuevos[0].total, filasNuevos[0].cantidades.CAMBIO_EQUIPO, filasNuevos[0].cantidades.LOW_SIGNAL], [17, 1, 1]);
check('en el reporte todo lo que no es instalación cuenta como avería', gruposDelReporte({ INSTALACION: 2, AVERIA: 3, MUDANZA_INTERNA: 1, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 0, TRABAJO_ADICIONAL: 0, RECABLEADO: 1, LOW_SIGNAL: 2, CAMBIO_EQUIPO: 4 }), { instalaciones: 2, averias: 11, validacionesNap: 0, adicionales: 0 });

// --- Validaciones de NAP y trabajos adicionales: salen del registro de VN y TA, con el técnico que apoyó ---
const fila = (extra) => ({ id: `r${++n}`, codigo: `VAN${n}`, trabajo: 'VN', tecnico: 'GERARDO', fecha: '2026-10-14', observacion: 'Puertos liberados', operador: 'Renny Cova', ...extra });
const vnConTecnico = fila();
const taConTecnico = fila({ trabajo: 'TA', codigo: 'TA01', tecnico: 'GERARDO' });
const vnSinTecnico = fila({ tecnico: '' });
const taOtroTecnico = fila({ trabajo: 'TA', codigo: 'TA02', tecnico: 'LUIS' });
const vnOtroMes = fila({ fecha: '2026-09-30' });
const registros = [vnConTecnico, taConTecnico, vnSinTecnico, taOtroTecnico, vnOtroMes];
check('solo se pagan las filas con técnico y dentro del periodo', registrosPagables(registros, rango).map((i) => [i.registro.id, i.concepto, i.tecnico, i.dia]), [[vnConTecnico.id, 'VALIDACION_NAP', 'GERARDO', '2026-10-14'], [taConTecnico.id, 'TRABAJO_ADICIONAL', 'GERARDO', '2026-10-14'], [taOtroTecnico.id, 'TRABAJO_ADICIONAL', 'LUIS', '2026-10-14']]);
check('filtrar por técnico', registrosPagables(registros, rango, { tecnico: 'luis' }).map((i) => i.registro.id), [taOtroTecnico.id]);
check('la clave de una fila no choca con la de una orden', [claveRegistro({ id: 'abc' }), claveRegistro({ id: 'abc' }) === claveOrden({ id: 'abc' })], ['vnta_abc', false]);
const conRegistros = ordenesPagables([], rango, { registros });
const tarifasVnTa = tarifasCompletas({ VALIDACION_NAP: 2, TRABAJO_ADICIONAL: 6 });
const filasVnTa = resumenPagos(conRegistros, tarifasVnTa, new Set());
const filaGerardo = filasVnTa.find((f) => f.tecnico === 'GERARDO');
check('GERARDO: 1 validación de NAP × 2 + 1 trabajo adicional × 6 = 8', [filaGerardo.total, filaGerardo.cantidades.VALIDACION_NAP, filaGerardo.cantidades.TRABAJO_ADICIONAL], [8, 1, 1]);
check('una fila sin técnico no genera pago a nadie', filasVnTa.some((f) => f.tecnico === SIN_TECNICO), false);
check('una fila ya pagada no se paga otra vez', resumenPagos(conRegistros, tarifasVnTa, new Set([claveRegistro(vnConTecnico)])).find((f) => f.tecnico === 'GERARDO').total, 6);
check('sin precio de validación de NAP avisa', conceptosSinTarifa(filaGerardo, tarifasCompletas({ TRABAJO_ADICIONAL: 6 })), ['Validación de NAP']);
const pagoVnTa = armarPago(filaGerardo, rango, tarifasVnTa, { por: 'fina', ahora: DIA(20) });
check('el pago guarda cada fila con su concepto y monto, y la marca con el pago', [pagoVnTa.ordenes.map((o) => [o.id, o.datos.concepto, o.datos.monto, o.datos.codigo]), pagoVnTa.registros.map((r) => [r.id, r.datos.pagoId === pagoVnTa.pagoId, r.datos.pagadoEn])], [[[claveRegistro(taConTecnico), 'TRABAJO_ADICIONAL', 6, 'TA01'], [claveRegistro(vnConTecnico), 'VALIDACION_NAP', 2, vnConTecnico.codigo]], [[taConTecnico.id, true, DIA(20)], [vnConTecnico.id, true, DIA(20)]]]);
check('un pago de solo órdenes no marca ninguna fila', armarPago(filasNuevos[0], rango, tarifasCompletas({ AVERIA: 4, LOW_SIGNAL: 3, CAMBIO_EQUIPO: 10 }), { por: 'fina', ahora: DIA(20) }).registros, []);
check('el pago, las órdenes y las filas marcadas caben en un lote de 500', armarPago({ ...filaGerardo, pendientes: Array.from({ length: 250 }, () => conRegistros[0]) }, rango, tarifasVnTa, { por: 'fina', ahora: DIA(20) }).error !== undefined, true);
check('el límite de escrituras es 499', MAX_ESCRITURAS_POR_PAGO, 499);
check('el grupo, el detalle y las cantidades de VN y TA', [grupoDePago('VALIDACION_NAP'), grupoDePago('TRABAJO_ADICIONAL'), gruposDelReporte({ INSTALACION: 1, AVERIA: 2, VALIDACION_NAP: 3, TRABAJO_ADICIONAL: 4 }), textoGrupos({ AVERIA: 1, VALIDACION_NAP: 2, TRABAJO_ADICIONAL: 1 })], ['Validación de NAP', 'Trabajo adicional', { instalaciones: 1, averias: 2, validacionesNap: 3, adicionales: 4 }, '1 avería · 2 validaciones de NAP · 1 trabajo adicional']);
check('un pago registrado con las filas de VN y TA suma sus cantidades', resumenPagado([{ tecnico: 'GERARDO', desde: '2026-10-01', hasta: '2026-10-31', creadoEn: DIA(20), total: 8, cantidadOrdenes: 2, cantidades: { VALIDACION_NAP: 1, TRABAJO_ADICIONAL: 1 } }], rango).porTecnico[0].cantidades, { INSTALACION: 0, AVERIA: 0, MUDANZA_INTERNA: 0, MUDANZA_EXTERNA: 0, VALIDACION_NAP: 1, TRABAJO_ADICIONAL: 1, RECABLEADO: 0, LOW_SIGNAL: 0, CAMBIO_EQUIPO: 0 });

// --- El reporte de pagos muestra las órdenes ya pagadas, como se veían antes de pagar ---
const itemsPagados = ordenesPagables([averiaCobrada, lowSignal], rango);
const docsPagados = [
  { id: claveOrden(averiaCobrada), pagoId: 'p1', tecnico: 'GERARDO', concepto: 'AVERIA', monto: 3.5, dia: '2026-10-14', codigo: averiaCobrada.codigo },
  { id: 'orden-de-otro-dia', pagoId: 'p1', tecnico: 'GERARDO', concepto: 'INSTALACION', monto: 20, dia: '2026-10-02', codigo: 'IO77' },
];
const yaPagadasDelReporte = ordenesYaPagadas(docsPagados, itemsPagados);
check('las ya pagadas salen ordenadas por día, con la marca de pagada y el monto que se pagó', yaPagadasDelReporte.map((i) => [i.orden.codigo, i.concepto, i.monto, i.pagada, i.dia]), [['IO77', 'INSTALACION', 20, true, '2026-10-02'], [averiaCobrada.codigo, 'AVERIA', 3.5, true, '2026-10-14']]);
check('con la orden cargada trae el cliente y el detalle; sin ella solo lo que guardó el pago', yaPagadasDelReporte.map((i) => [i.conDetalle, i.orden.nombre]), [[false, ''], [true, averiaCobrada.nombre]]);
check('una orden pagada con un precio que ya cambió conserva lo que se pagó', ordenesYaPagadas([{ ...docsPagados[0], monto: 9 }], itemsPagados)[0].monto, 9);
check('sin pagos no hay órdenes', ordenesYaPagadas([], itemsPagados), []);

// --- Fecha de corte: Finanzas cuenta desde el lunes 26/10/2026 ---
check('la fecha de corte es el lunes 26/10/2026', [FECHA_CORTE, textoFechaCorte()], ['2026-10-26', 'lunes 26/10/2026']);
check('el aviso del corte se muestra hasta el domingo 25 y se quita solo desde el lunes 26 (día de Caracas)', [corteTodaviaNoLlega(Date.parse('2026-10-22T12:00:00-04:00')), corteTodaviaNoLlega(Date.parse('2026-10-25T23:59:00-04:00')), corteTodaviaNoLlega(Date.parse('2026-10-26T00:01:00-04:00')), corteTodaviaNoLlega(Date.parse('2026-11-15T12:00:00-04:00')), corteTodaviaNoLlega(Date.parse('2026-10-22T12:00:00-04:00'), '')], [true, true, false, false, false]);
check('sin corte no hay texto ni recorte', [textoFechaCorte(''), rangoPagable({ desde: '2026-10-15', hasta: '2026-10-21' }, '')], ['', { desde: '2026-10-15', hasta: '2026-10-21' }]);
check('con el corte de verdad, un periodo anterior queda vacío y uno que lo cruza empieza el lunes 26', [rangoPagable({ desde: '2026-10-15', hasta: '2026-10-21' }), rangoPagable({ desde: '2026-10-20', hasta: '2026-10-30' })], [{ desde: '2026-10-26', hasta: '2026-10-21' }, { desde: '2026-10-26', hasta: '2026-10-30' }]);
const ahoraPP = Date.parse('2026-11-02T15:00:00-04:00');
check('Por pagar: los últimos 35 días con hoy incluido', [DIAS_POR_PAGAR, rangoPorPagar(ahoraPP)], [35, { desde: '2026-09-29', hasta: '2026-11-02' }]);
check('Por pagar: la orden del 26/10 queda dentro (los 7 días de antes la dejaban fuera) y el corte sigue recortando lo anterior al 26/10',
  [rangoPorPagar(ahoraPP).desde <= '2026-10-26', rangoPagable(rangoPorPagar(ahoraPP))], [true, { desde: '2026-10-26', hasta: '2026-11-02' }]);
check('Por revisar usa la misma ventana de 35 días que Por pagar', rangoPorRevisar(ahoraPP), rangoPorPagar(ahoraPP));
check('Por pagar: a las 23:30 de Caracas sigue siendo el mismo día', rangoPorPagar(Date.parse('2026-11-02T23:30:00-04:00')).hasta, '2026-11-02');
const diaMs = (d, h = 12) => Date.parse(`${d}T${String(h).padStart(2, '0')}:00:00-04:00`);
check('ventana cubierta: el reporte cargado más antiguo es de ese día o anterior', [ventanaCubierta([{ createdAt: diaMs('2026-10-27') }, { createdAt: diaMs('2026-10-25') }], '2026-10-26'), ventanaCubierta([{ createdAt: diaMs('2026-10-26', 0) }], '2026-10-26')], [true, true]);
check('ventana sin cubrir: el reporte cargado más antiguo es posterior al primer día', ventanaCubierta([{ createdAt: diaMs('2026-10-30') }, { createdAt: diaMs('2026-11-01') }], '2026-10-26'), false);
check('ventana sin reportes cargados no está cubierta, y sin día no hay nada que cubrir', [ventanaCubierta([], '2026-10-26'), ventanaCubierta([{ createdAt: diaMs('2026-11-01') }], '')], [false, true]);
check('faltan cierres: solo si quedan en el servidor y los cargados no llegan al primer día', [faltanCierres([{ createdAt: diaMs('2026-10-30') }], true, '2026-10-26'), faltanCierres([{ createdAt: diaMs('2026-10-25') }], true, '2026-10-26'), faltanCierres([{ createdAt: diaMs('2026-10-30') }], false, '2026-10-26')], [true, false, false]);
check('un periodo que cruza el corte empieza en el corte', rangoPagable({ desde: '2026-10-15', hasta: '2026-10-28' }, '2026-10-26'), { desde: '2026-10-26', hasta: '2026-10-28' });
check('un periodo posterior al corte no cambia', rangoPagable({ desde: '2026-10-27', hasta: '2026-10-28' }, '2026-10-26'), { desde: '2026-10-27', hasta: '2026-10-28' });
const antesDelCorte = rangoPagable({ desde: '2026-10-15', hasta: '2026-10-21' }, '2026-10-26');
check('un periodo anterior al corte queda vacío: ninguna orden ni fila se cuenta', [antesDelCorte.desde > antesDelCorte.hasta, ordenesPagables([averiaCobrada], antesDelCorte, { registros: [vnConTecnico] }).length], [true, 0]);
check('con el corte puesto en el rango, las órdenes de antes no cuentan y las de después sí', [ordenesPagables([averiaCobrada], rangoPagable(rango, '2026-10-14')).length, ordenesPagables([averiaCobrada], rangoPagable(rango, '2026-10-15')).length], [1, 0]);

// --- Validaciones de NAP y lo escalado a infraestructura (cuentan en Revisión, lo escalado con una alerta) ---
const infra = (extra) => ({ activa: false, motivo: 'Falta un splitter en el poste.', por: 'rcova', origen: 'OFICINA', en: DIA(10), tecnico: 'GERARDO', ...extra });
const vnFinalizada = orden({ tipoTrabajo: 'VALIDACION NAP', cobroBs: null, cobroTipo: 'EXONERADO', finalizadoEn: DIA(14) });
const vnPendiente = orden({ tipoTrabajo: 'VALIDACION NAP', estado: 'PENDIENTE', finalizadoEn: null });
const vnCancelada = orden({ tipoTrabajo: 'VALIDACION NAP', estado: 'CANCELADO', canceladaEn: DIA(14), finalizadoEn: null });
const escCerrada = orden({ cobroBs: null, cobroTipo: null, finalizadoEn: DIA(12), infraestructura: infra({ resultado: 'CERRADA', resueltaPor: 'rcova', resueltaEn: DIA(12) }) });
const escDevuelta = orden({ finalizadoEn: DIA(13), infraestructura: infra({ resultado: 'DEVUELTA', resueltaPor: 'rcova', resueltaEn: DIA(11) }) });
const escEsperando = orden({ estado: 'PENDIENTE', finalizadoEn: null, cobroBs: null, cobroTipo: null, infraestructura: infra({ activa: true }) });
const escCancelada = orden({ estado: 'CANCELADO', canceladaEn: DIA(14), finalizadoEn: null, infraestructura: infra({ resultado: 'DEVUELTA' }) });
const escSinTecnico = orden({ tecnico: '', cobroBs: null, cobroTipo: null, finalizadoEn: DIA(12), infraestructura: infra({ resultado: 'CERRADA', tecnico: '' }) });
const vnYEsc = [vnFinalizada, vnPendiente, vnCancelada, escCerrada, escDevuelta, escEsperando, escCancelada, escSinTecnico];

check('una validación pendiente o cancelada no se paga', [conceptoDePago(vnPendiente, 'VNTA'), conceptoDePago(vnCancelada, 'VNTA'), conceptoDePago(averiaCobrada, 'VNTA')], [null, null, null]);
check('escalada y cerrada como trabajo adicional: se revisa como TRABAJO_ADICIONAL', conceptoDeEscalada(escCerrada), 'TRABAJO_ADICIONAL');
check('escalada que volvió al técnico y la terminó: el concepto que le tocaría por su tipo', conceptoDeEscalada(escDevuelta), 'AVERIA');
check('escalada sin terminar o cancelada: todavía sin concepto', [conceptoDeEscalada(escEsperando), conceptoDeEscalada(escCancelada)], [null, null]);

const paga = ordenesPagables(vnYEsc, rango);
check('en las pagables entran la validación finalizada y las escaladas ya terminadas (no las pendientes ni las canceladas)', paga.map((i) => [i.orden.id, i.concepto, i.tecnico]).sort(), [
  [vnFinalizada.id, 'VALIDACION_NAP', 'GERARDO'], [escCerrada.id, 'TRABAJO_ADICIONAL', 'GERARDO'], [escDevuelta.id, 'AVERIA', 'GERARDO'], [escSinTecnico.id, 'TRABAJO_ADICIONAL', SIN_TECNICO],
].sort());
check('lo escalado cuenta el día en que se escaló y lleva su alerta; la validación, el día en que se terminó y sin alerta', [paga.find((i) => i.orden.id === escDevuelta.id).dia, Boolean(paga.find((i) => i.orden.id === escDevuelta.id).escalada), paga.find((i) => i.orden.id === vnFinalizada.id).dia, 'escalada' in paga.find((i) => i.orden.id === vnFinalizada.id)], ['2026-10-10', true, '2026-10-14', false]);
const aparte = escaladasSinConcepto(vnYEsc, rango);
check('la escalada sin terminar se lista aparte, sin concepto y con su alerta', aparte.map((i) => [i.orden.id, i.concepto, i.escalada.activa]), [[escEsperando.id, null, true]]);
check('filtrar por técnico también aplica a la validación y a lo escalado', [ordenesPagables(vnYEsc, rango, { tecnico: 'gerardo' }).length, ordenesPagables(vnYEsc, rango, { tecnico: 'luis' }).length], [3, 0]);
check('lo escalado ya no se cuela dos veces en las otras hojas (averías)', ordenesPagables([escDevuelta], rango).filter((i) => i.orden.id === escDevuelta.id).length, 1);
check('una orden que ya no es de esta ventana no entra', ordenesPagables(vnYEsc, { desde: '2026-10-20', hasta: '2026-10-31' }).length, 0);

if (failures) { console.log(`\n${failures} prueba(s) fallaron.`); process.exit(1); }
console.log('\nTodas las pruebas pasaron.');
