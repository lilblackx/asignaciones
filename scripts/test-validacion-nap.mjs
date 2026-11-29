// Prueba la orden de validación de NAP (utils/validacionNap): lo que se le exige al técnico, que no lleve tipo de visita ni cobro, sus pasos, la confirmación y la plantilla. No necesita el emulador.
// Uso: `node scripts/test-validacion-nap.mjs`.
import { armarPago, grupoDePago, ordenesPagables, resumenPagos, tarifasCompletas } from '../src/utils/finanzas.js';
import { armarRevision, motivoSinDetalles, motivoSinPago } from '../src/utils/revisionPagos.js';
import { errorFotosNap, parseValidacionNap, textoPuertosNap, validacionNapCompleta } from '../src/utils/validacionNap.js';
import { llevaCobro } from '../src/utils/cobro.js';
import { errorTipoVisita } from '../src/utils/tipoVisita.js';
import { pasosDePreFinalizar } from '../src/utils/pasosPreFinalizar.js';
import { datosParaConfirmar } from '../src/utils/confirmarPreFinalizar.js';
import { fotosVisibles, tieneDetalles } from '../src/utils/detallesOrden.js';
import { exigeValoresCliente } from '../src/utils/valoresCliente.js';
import { generarMensajeWhatsApp } from '../src/utils/whatsapp.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

const bien = { nap: ' N10D14 ', capacidad: '16', libres: '5', ocupados: '11' };
const fallan = (cambio) => Object.keys(parseValidacionNap({ ...bien, ...cambio }).errores);
check('completa: la nomenclatura sin espacios y los números convertidos', parseValidacionNap(bien).valor, { nap: 'N10D14', capacidad: 16, libres: 5, ocupados: 11 });
check('sin nada: los cuatro datos son obligatorios', Object.keys(parseValidacionNap({}).errores), ['nap', 'capacidad', 'libres', 'ocupados']);
check('"SN" no es una nomenclatura', fallan({ nap: 'SN' }), ['nap']);
check('solo hay NAP de 8 o de 16 puertos', fallan({ capacidad: '12' }), ['capacidad']);
check('0 puertos libres vale', parseValidacionNap({ ...bien, libres: '0', ocupados: '16' }).error, false);
check('un campo vacío no cuenta como 0', fallan({ libres: '' }), ['libres']);
check('no más puertos que la capacidad', fallan({ capacidad: '8', libres: '9', ocupados: '0' }), ['libres']);
check('libres más ocupados no pasan de la capacidad', fallan({ libres: '10', ocupados: '7' }), ['ocupados']);
check('pueden sumar menos (un puerto dañado)', parseValidacionNap({ ...bien, ocupados: '10' }).error, false);

const fotos = (n) => Array.from({ length: n }, (_, i) => ({ ruta: `ordenes/v1/0${i + 1}-a.jpg`, bytes: 1000 }));
check('de 4 a 5 fotos', [3, 4, 5, 6].map((n) => errorFotosNap(fotos(n)) === ''), [false, true, true, false]);
const orden = { tipoTrabajo: 'VALIDACION NAP', codigo: 'A1', nap: 'N10D14', direccion: 'Sector X', validacionNap: { capacidad: 16, libres: 5, ocupados: 11, fotos: fotos(4) } };
check('orden completa', validacionNapCompleta(orden), true);
check('sin fotos no está completa', validacionNapCompleta({ ...orden, validacionNap: { ...orden.validacionNap, fotos: [] } }), false);
check('texto de los puertos', textoPuertosNap(orden), '16 puertos · 5 libres · 11 ocupados');
check('sus fotos se ven, pero no cuentan como los detalles de una instalación', [fotosVisibles(orden).length, tieneDetalles(orden)], [4, false]);

check('no lleva cobro', llevaCobro(orden), false);
check('una cerrada antes con cobro lo conserva', llevaCobro({ ...orden, cobroBs: '5.000', cobroTipo: 'VISITA_TECNICA' }), true);
check('las demás visitas siguen con cobro', llevaCobro({ tipoTrabajo: 'AVERÍA' }), true);
check('no exige valores del cliente', exigeValoresCliente(orden), false);
check('no pide tipo de visita', errorTipoVisita('VALIDACION NAP', ''), '');
check('sus pasos', pasosDePreFinalizar({ validacionNap: true }), ['orden', 'nap', 'fotos', 'cierre']);
check('la confirmación muestra los datos de la caja', datosParaConfirmar({ nap: 'N10D14', validacionNap: { capacidad: 8, libres: 0, ocupados: 8 }, fotos: fotos(4), observacionTecnico: 'Ok', potenciaDbm: null }).map((f) => `${f.etiqueta}: ${f.valor}`), ['Nomenclatura de la NAP: N10D14', 'Tamaño de la NAP: 8 puertos', 'Puertos libres: 0', 'Puertos ocupados: 8', 'Fotos: 4', 'Observación: Ok']);
const mensaje = generarMensajeWhatsApp(orden, { montoBaseEUR: 10, tasa: 100 });
check('la plantilla lleva los puertos', mensaje.includes('Puertos libres: 5') && mensaje.includes('Tamaño: 16 puertos'), true);
check('la plantilla no habla de cliente ni de cobro', /Cliente|cancelar|C\.I/.test(mensaje), false);

// --- Finanzas: se le paga al técnico con la tarifa "Validación de NAP" ---
const finalizada = { ...orden, id: 'v9', estado: 'FINALIZADO', tecnico: 'GERARDO MOLERO', nombre: 'Validación NAP', cedula: '', telefono: '', tipoVisita: '', finalizadoEn: Date.parse('2026-11-20T15:00:00-04:00'), createdAt: Date.parse('2026-11-20T09:00:00-04:00') };
const otra = { ...finalizada, id: 'v10', codigo: 'A2' };
const periodo = { desde: '2026-11-01', hasta: '2026-11-30' };
const tarifas = tarifasCompletas({ AVERIA: 10, VALIDACION_NAP: 7, INSTALACION: 20 });
const items = ordenesPagables([finalizada, otra], periodo);
check('dos validaciones sin cliente ni cobro entran, cada una por separado y con su concepto', items.map((i) => [i.clave, i.concepto, i.tecnico]), [['v9', 'VALIDACION_NAP', 'GERARDO MOLERO'], ['v10', 'VALIDACION_NAP', 'GERARDO MOLERO']].sort((a, b) => items.findIndex((i) => i.clave === a[0]) - items.findIndex((i) => i.clave === b[0])));
check('una pre-finalizada, una cancelada o una pendiente no se pagan', ordenesPagables(['PRE-FINALIZADO', 'CANCELADO', 'PENDIENTE'].map((estado, i) => ({ ...finalizada, id: `x${i}`, estado })), periodo).length, 0);
check('no la frena el pago del cliente ni los detalles de instalación', [motivoSinPago({ orden: finalizada }), motivoSinDetalles({ orden: finalizada })], ['', '']);
const revisada = armarRevision({ ...items[0], tecnicoOriginal: items[0].tecnico, conceptoOriginal: items[0].concepto }, 'APROBAR', { por: 'admin', ahora: Date.now() });
check('Revisión la deja aprobar', [Boolean(revisada.error), revisada.datos?.estado], [false, 'APROBADA']);
const [fila] = resumenPagos(items, tarifas, new Set());
check('Finanzas le debe dos veces la tarifa de validación de NAP, no la de avería', [fila.cantidades.VALIDACION_NAP, fila.cantidades.AVERIA, fila.total], [2, 0, 14]);
const pago = armarPago(fila, periodo, tarifas, { por: 'finanzas', ahora: Date.now() });
check('el pago guarda cada orden con su concepto y monto', pago.ordenes.map((o) => [o.datos.concepto, o.datos.monto]), [['VALIDACION_NAP', 7], ['VALIDACION_NAP', 7]]);
check('en las tablas sale como "Validación de NAP"', grupoDePago('VALIDACION_NAP'), 'Validación de NAP');

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
