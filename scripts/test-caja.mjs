// Prueba Caja (utils/caja): qué pagos pasan por ella, lo que se anota al recibir, cuándo deja de valer y cómo frena la aprobación en Revisión. No necesita el emulador.
// Uso: `node scripts/test-caja.mjs`.
import { armarRecibo, debeGuardarMarca, efectivoDe, estadoDeCaja, antiguedadDeCaja, desdeDelHistorial, historialDeCaja, tituloDelDia, seccionesDeCaja, filasDeCaja, marcaQueCorresponde, motivoSinCaja, pasaPorCaja, recepcionVigente, sinCanceladas, sumaEfectivo, textoEfectivo, ventanaDeCaja, MENSAJE_PENDIENTE_CAJA } from '../src/utils/caja.js';
import { aprobarPendientes, armarRevision, motivoSinCaja as barrera } from '../src/utils/revisionPagos.js';
import { CAJA_ACTIVA } from '../src/constants.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

// Las reglas del módulo se prueban encendido (`activa`); lo que hace Revisión, según esté el interruptor CAJA_ACTIVA.
const desde = { desde: '2026-11-20', activa: true };
const EN = Date.parse('2026-11-25T10:00:00-04:00');
const parte = (forma, moneda, monto) => ({ forma, moneda, monto, banco: '', referencia: '', cuentaEmpresa: '', pagadoEn: EN });
const pagoDe = (partes, extra = {}) => ({ tipo: 'PAGO', pago: partes[0], ...(partes.length > 1 ? { pagos: partes } : {}), registradoEn: EN, ...extra });
const efectivo = pagoDe([parte('Efectivo', 'USD', 10)]);
const mixto = pagoDe([parte('Pago móvil', 'BS', 3000), parte('Efectivo', 'USD', 5), parte('Efectivo', 'BS', 1500.5)]);
const movil = pagoDe([parte('Pago móvil', 'BS', 5696)]);

check('el efectivo se suma por moneda, también el de un pago mixto', [efectivoDe(efectivo), efectivoDe(mixto), efectivoDe(movil)], [{ USD: 10, BS: 0 }, { USD: 5, BS: 1500.5 }, null]);
check('pasan por Caja los pagos con efectivo desde que existe el módulo', [pasaPorCaja(efectivo, desde), pasaPorCaja(mixto, desde), pasaPorCaja(movil, desde), pasaPorCaja({ ...efectivo, registradoEn: Date.parse('2026-11-19T23:00:00-04:00') }, desde)], [true, true, false, false]);
const antiguedad = (ms) => antiguedadDeCaja(ms, '2026-11-27');
check('cuándo se registró: hoy, ayer o la fecha, con los días que lleva', [antiguedad(Date.parse('2026-11-27T05:00:00-04:00')), antiguedad(Date.parse('2026-11-26T23:50:00-04:00')), antiguedad(EN), antiguedad(0)].map((a) => [a.cuando.split(',')[0], a.dias]), [['hoy', 0], ['ayer', 1], ['25/11', 2], ['sin fecha', 0]]);
const filaDe = (tecnico, registradoEn, id) => ({ id, pago: { tecnico, registradoEn } });
const atrasadas = [filaDe('ANA', 300, 'a1'), filaDe('BETO', 100, 'b1'), filaDe('ANA', 400, 'a2'), filaDe('BETO', 500, 'b2'), filaDe('CARLA', 300, 'c1')];
const porTecnicoDe = (opciones) => seccionesDeCaja(atrasadas, opciones).map(([nombre, lista]) => `${nombre}:${lista.map((f) => f.id).join('+')}`);
check('por recibir va primero el técnico con el efectivo más atrasado (a igual atraso, por nombre); en lo demás, por nombre', [porTecnicoDe({ porAtraso: true }), porTecnicoDe()], [['BETO:b1+b2', 'ANA:a1+a2', 'CARLA:c1'], ['ANA:a1+a2', 'BETO:b1+b2', 'CARLA:c1']]);
const alas = (iso) => Date.parse(`${iso}-04:00`);
const reciboDe = (en, usd, extra = {}) => ({ codigo: 'X', tecnico: 'ANA', esperadoUsd: usd, esperadoBs: 0, recibidoUsd: usd, recibidoBs: 0, diferencia: false, motivo: '', por: 'caja', en, ...extra });
const recepciones = { h1: reciboDe(alas('2026-11-27T09:00:00'), 10), h2: reciboDe(alas('2026-11-27T11:00:00'), 5, { tecnico: 'BETO', diferencia: true, esperadoUsd: 8, motivo: 'Faltó' }), h3: reciboDe(alas('2026-11-26T23:50:00'), 20), h4: reciboDe(alas('2026-11-10T10:00:00'), 40, { codigo: 'VIEJA' }) };
const pagosLeidos = [{ ticketId: 'h1', nombre: 'María Pérez', cedula: '123', pago: { forma: 'Efectivo', moneda: 'USD', monto: 10 }, registradoEn: alas('2026-11-27T08:00:00') }];
const historial = (opciones) => historialDeCaja(recepciones, pagosLeidos, { desde: '2026-11-21', hasta: '2026-11-27', ...opciones });
check('historial: lo recibido por día, del más nuevo al más viejo, con el total de cada día y del periodo; lo de antes del periodo no sale', [historial().dias.map((d) => [d.dia, d.filas.map((f) => f.id), d.total.USD]), historial().total.USD, historial().diferencias], [[['2026-11-27', ['h2', 'h1'], 15], ['2026-11-26', ['h3'], 20]], 35, 1]);
check('historial: filtra por técnico, por diferencia y por cliente; sin el pago leído la recepción sale igual, sin el nombre', [historial({ tecnico: 'BETO' }).filas.map((f) => f.id), historial({ soloDiferencia: true }).filas.map((f) => f.id), historial({ busqueda: 'maria' }).filas.map((f) => f.id), historial({ desde: '2026-11-01', busqueda: 'vieja' }).filas.map((f) => [f.id, f.nombre])], [['h2'], ['h2'], ['h1'], [['h4', '']]]);
check('historial: dónde empieza cada periodo', ['HOY', '7_DIAS', 'MES', 'TODO'].map((periodo) => desdeDelHistorial(periodo, '2026-11-27')), ['2026-11-27', '2026-11-21', '2026-11-01', '2026-09-29']);
check('historial: el nombre de cada día', ['2026-11-27', '2026-11-26', '2026-11-20'].map((dia) => tituloDelDia(dia, '2026-11-27')), ['Hoy', 'Ayer', 'Viernes 20/11']);
check('el texto del efectivo', [textoEfectivo(efectivoDe(mixto)), textoEfectivo({ USD: 0, BS: 0 })], ['5 $ + 1.500,5 Bs', '0']);

const documento = { ...efectivo, ticketId: 'o1', codigo: 'A1', tecnico: 'GERARDO MOLERO' };
const opciones = { por: 'caja', ahora: EN + 1000 };
const completo = armarRecibo(documento, { usd: '10,00' }, opciones).datos;
check('recibido completo: sin diferencia ni motivo', [completo.esperadoUsd, completo.recibidoUsd, completo.diferencia, completo.motivo, completo.historial.length], [10, 10, false, '', 1]);
check('un monto distinto exige motivo', armarRecibo(documento, { usd: '8,00' }, opciones).campo, 'motivo');
const menos = armarRecibo(documento, { usd: '8,00', motivo: 'Entregó 8 $' }, opciones).datos;
check('con motivo queda marcado con la diferencia', [menos.recibidoUsd, menos.diferencia, menos.motivo], [8, true, 'Entregó 8 $']);
check('no entregó nada también se puede anotar, con motivo', armarRecibo(documento, { usd: '0,00', motivo: 'No lo entregó' }, opciones).datos.recibidoUsd, 0);
check('un monto mal escrito no se guarda', armarRecibo(documento, { usd: 'abc', motivo: 'x' }, opciones).campo, 'usd');

check('sin recepción está pendiente; con ella, recibido', [estadoDeCaja(efectivo, null, desde), estadoDeCaja(efectivo, completo, desde), estadoDeCaja(movil, null, desde)], ['PENDIENTE', 'RECIBIDO', '']);
check('con diferencia también cuenta como recibido y la orden sigue', estadoDeCaja(efectivo, menos, desde), 'RECIBIDO');
const corregido = pagoDe([parte('Efectivo', 'USD', 15)], { corregidoEn: EN + 5000 });
check('si el pago se corrige después y cambia el efectivo, hay que recibirlo otra vez', [recepcionVigente(completo, corregido), estadoDeCaja(corregido, completo, desde)], [false, 'PENDIENTE']);
check('una copia más vieja del pago (orden archivada) no invalida la recepción posterior', recepcionVigente({ ...completo, esperadoUsd: 12, en: EN + 9000 }, efectivo), true);

const orden = { id: 'o1', codigo: 'A1', estado: 'FINALIZADO', tecnico: 'GERARDO MOLERO', pagoCliente: efectivo };
check('el motivo que se ve', motivoSinCaja(orden, null, desde).startsWith(`${MENSAJE_PENDIENTE_CAJA}: falta que Caja reciba 10 $`), true);
check('recibida, o pagada de otra forma, no la frena', [motivoSinCaja(orden, completo, desde), motivoSinCaja({ ...orden, pagoCliente: movil }, null, desde), motivoSinCaja({ ...orden, pagoCliente: { tipo: 'DESPUES', pago: null, registradoEn: EN } }, null, desde)], ['', '', '']);

check('con el módulo apagado nada pasa por Caja', [pasaPorCaja(efectivo, { ...desde, activa: false }), estadoDeCaja(efectivo, null, { ...desde, activa: false })], [false, '']);

// Revisión usa la fecha real del módulo: un pago registrado hoy mismo.
const HOY = Date.now();
const ordenHoy = { ...orden, pagoCliente: { ...efectivo, registradoEn: HOY } };
const item = { clave: 'o1', orden: ordenHoy, tecnico: 'GERARDO MOLERO', tecnicoOriginal: 'GERARDO MOLERO', concepto: 'AVERIA', conceptoOriginal: 'AVERIA', estadoRevision: 'PENDIENTE', dia: '2026-11-25', firma: 'f' };
const recibida = { ...item, caja: { ...completo, en: HOY + 1 } };
check('con Caja encendida Revisión no la aprueba mientras no reciba; apagada no la frena', [Boolean(armarRevision(item, 'APROBAR', { por: 'admin', ahora: HOY }).error?.startsWith(MENSAJE_PENDIENTE_CAJA)), Boolean(barrera(item))], [CAJA_ACTIVA, CAJA_ACTIVA]);
check('lo mismo si se pide aprobar sin detalles', Boolean(armarRevision(item, 'APROBAR', { por: 'admin', ahora: HOY, sinDetalles: 'motivo' }).error?.startsWith(MENSAJE_PENDIENTE_CAJA)), CAJA_ACTIVA);
check('con la recepción sigue el flujo normal', armarRevision(recibida, 'APROBAR', { por: 'admin', ahora: HOY }).datos?.estado, 'APROBADA');
check('se puede retener o excluir aunque falte Caja', [armarRevision(item, 'RETENER', { por: 'admin', ahora: HOY, motivo: 'revisar' }).datos?.estado, armarRevision(item, 'EXCLUIR', { por: 'admin', ahora: HOY, motivo: 'no va' }).datos?.estado], ['RETENIDA', 'EXCLUIDA']);
const bloque = aprobarPendientes([item, { ...recibida, clave: 'o2' }], { por: 'admin', ahora: HOY });
check('aprobar en bloque deja fuera la que espera a Caja (si está encendida) y dice por qué', [bloque.documentos.map((d) => d.id), bloque.omitidas.map((o) => o.sinCaja)], CAJA_ACTIVA ? [['o2'], [true]] : [['o1', 'o2'], []]);

const filas = filasDeCaja([{ ...documento, ticketId: 'o2', registradoEn: EN + 10 }, documento, { ...movil, ticketId: 'o3' }], { o1: completo }, desde);
check('la lista de Caja: solo lo que lleva efectivo, lo más viejo primero y con su estado', filas.map((f) => [f.id, f.estado]), [['o1', 'RECIBIDO'], ['o2', 'PENDIENTE']]);
check('la suma por recibir', sumaEfectivo(filas.filter((f) => f.estado === 'PENDIENTE')), { USD: 10, BS: 0 });

// --- Lo pendiente sale siempre, tenga la antigüedad que tenga ---
const dia = (iso) => Date.parse(`${iso}T00:00:00-04:00`);
const inicio = dia('2026-01-01');
const HOY_ISO = '2026-12-01';
const normal = dia('2026-10-02');
check('sin marca se lee desde que existe el módulo', ventanaDeCaja(HOY_ISO, 0, { inicio }), { normal, desde: inicio });
check('con un pendiente viejo se lee desde su día', ventanaDeCaja(HOY_ISO, dia('2026-03-10'), { inicio }).desde, dia('2026-03-10'));
check('con la marca al día, solo los últimos 60', [ventanaDeCaja(HOY_ISO, normal, { inicio }).desde, ventanaDeCaja(HOY_ISO, dia('2026-11-20'), { inicio }).desde], [normal, normal]);
check('nunca antes de que existiera el módulo', ventanaDeCaja('2026-01-10', dia('2025-01-01'), { inicio }), { normal: inicio, desde: inicio });
const fila = (estado, iso) => ({ estado, pago: { registradoEn: dia(iso) + 15 * 3600000 } });
check('la marca es el día del pendiente más antiguo', marcaQueCorresponde([fila('RECIBIDO', '2026-02-01'), fila('PENDIENTE', '2026-03-10'), fila('PENDIENTE', '2026-11-01')], { normal, inicio }), dia('2026-03-10'));
check('lo ya recibido no la retiene, y un pendiente reciente tampoco', marcaQueCorresponde([fila('RECIBIDO', '2026-02-01'), fila('PENDIENTE', '2026-11-01')], { normal, inicio }), normal);
check('sin nada pendiente, la ventana normal', marcaQueCorresponde([], { normal, inicio }), normal);
check('se guarda la primera vez y siempre que retrocede', [debeGuardarMarca(0, normal), debeGuardarMarca(normal, dia('2026-03-10'))], [true, true]);
check('para adelantarla espera a que sobren más de 7 días (no se relee todo cada día)', [debeGuardarMarca(normal, normal), debeGuardarMarca(normal, normal + 7 * 86400000), debeGuardarMarca(normal, normal + 8 * 86400000)], [false, false, true]);

// --- Una orden con efectivo que se cancela sale de Caja ---
const pagosCancel = [{ ...documento, ticketId: 'c1' }, { ...documento, ticketId: 'c2' }, { ...documento, ticketId: 'c3' }];
check('cancelada sin recibir: sale de lo que Caja pide; con recepción ya hecha, se queda; sin marca, se queda', sinCanceladas(pagosCancel, { c1: { en: 1 }, c2: { en: 1 } }, { c2: completo }).map((p) => p.ticketId), ['c2', 'c3']);
check('sin marcas ni recibos no se quita nada', sinCanceladas(pagosCancel, {}, {}).length, 3);
check('sin datos no falla', [sinCanceladas(undefined, undefined, undefined), sinCanceladas(pagosCancel, undefined, undefined).length], [[], 3]);
const filasSinCancel = filasDeCaja(sinCanceladas(pagosCancel, { c1: { en: 1 }, c3: { en: 1 } }, {}), {}, desde);
check('lo cancelado no cuenta para las filas ni para el total por recibir', [filasSinCancel.map((f) => f.id), sumaEfectivo(filasSinCancel).USD], [['c2'], 10]);

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
