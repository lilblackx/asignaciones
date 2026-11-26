// Prueba los planes (src/utils/planes.js): validar y armar un plan (solo su nombre), ordenarlos, lo que guarda la orden, el monto y la nota que se escriben, la venta, que exige plan y monto,
// y que ambos le lleguen a Administración en el cobro (la plantilla nunca pone el plan ni el monto; los formularios se prueban en `npm run test:humopasos`). No necesita el emulador (las reglas se prueban en `npm run test:rules`). Uso: `npm run test:planes`.
import {
  CATALOGO_VACIO, MENSAJE_COSTO_OBLIGATORIO, MENSAJE_PLAN_OBLIGATORIO, armarPlan, avisoSinPlanes, claveDePlan, fotoDePlan, limpiarNotaCosto, ordenarPlanes, parseCostoInstalacion, planValido, textoCostoDeOrden, validarPlan,
} from '../src/utils/planes.js';
import { armarVentaPromotora, camposDePlantillaVenta, errorVentaPromotora } from '../src/utils/ventaPromotora.js';
import { armarCobro, avisoDeCobro, sincronizarCobro, textoParaCopiar } from '../src/utils/cobrosClientes.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

const GIGA = { id: 'p1', nombre: 'Hasta 1 GB' };
const MEDIO = { id: 'p2', nombre: 'Hasta 600 Mb' };
const DIEZ = { id: 'p3', nombre: 'Hasta 10 GB' };
const planes = [GIGA, MEDIO, DIEZ];

// --- Validar y armar ---
check('un plan escrito en el editor: solo el nombre, con los espacios juntos', validarPlan({ nombre: '  Hasta  2 GB ', costo: '30,00' }, planes).valor, { nombre: 'Hasta 2 GB' });
check('sin nombre no se guarda', validarPlan({ nombre: '  ' }).campo, 'nombre');
check('el nombre admite hasta 80 letras', [validarPlan({ nombre: 'x'.repeat(80) }).error || '', validarPlan({ nombre: 'x'.repeat(81) }).campo], ['', 'nombre']);
check('no se repite un nombre (sin contar mayúsculas, tildes ni espacios)', [validarPlan({ nombre: ' HASTA  1 gb ' }, planes).error, claveDePlan('  Básico  PLUS ')], ['Ya hay un plan con ese nombre.', 'basico plus']);
check('al editar un plan su propio nombre no cuenta como repetido', validarPlan({ nombre: 'hasta 1 gb' }, planes, 'p1').valor?.nombre, 'hasta 1 gb');
check('el documento lleva exactamente las claves que aceptan las reglas, sin precio', armarPlan({ nombre: 'A', costo: 1, moneda: 'USD' }, { por: 'ventas', ahora: 5 }), { nombre: 'A', actualizadoPor: 'ventas', actualizadoEn: 5 });
check('un plan es válido con su id y su nombre (uno guardado antes, con precio, también)', [planValido(GIGA), planValido({ ...GIGA, costo: 30, moneda: 'USD' }), planValido(null), planValido({ id: 'p1' }), planValido({ ...GIGA, nombre: '' }), planValido({ ...GIGA, id: 'a/b' })], [true, true, false, false, false, false]);

// --- Ordenar y mostrar ---
check('se ordenan por nombre, con los números en orden (1, 10, 600) y sin tocar la lista original', [ordenarPlanes(planes).map((p) => p.nombre), planes[0].id], [['Hasta 1 GB', 'Hasta 10 GB', 'Hasta 600 Mb'], 'p1']);
check('del plan la orden guarda solo cuál es y su nombre', fotoDePlan({ ...MEDIO, costo: 25, moneda: 'USD' }), { planId: 'p2', planNombre: 'Hasta 600 Mb' });
check('el monto de una orden: con plan, sin plan (anterior) y sin monto', [textoCostoDeOrden({ planNombre: 'Hasta 1 GB', costoInstalacion: 30, costoMoneda: 'USD' }), textoCostoDeOrden({ costoInstalacion: 30 }), textoCostoDeOrden({}), textoCostoDeOrden({ planNombre: 'X' })], ['Hasta 1 GB · 30 $', '30 $', '', '']);

// --- El monto escrito y su nota ---
check('el monto escrito se guarda como número con su moneda', [parseCostoInstalacion('25,00', 'USD').valor, parseCostoInstalacion('1.500,50', 'BS').valor], [{ costoInstalacion: 25, costoMoneda: 'USD' }, { costoInstalacion: 1500.5, costoMoneda: 'BS' }]);
check('sin monto, con 0 o pasado del tope de las reglas no sirve', [parseCostoInstalacion('', 'USD').error, parseCostoInstalacion('0,00', 'USD').error, Boolean(parseCostoInstalacion('999.999.999,99', 'BS').error)], [MENSAJE_COSTO_OBLIGATORIO, MENSAJE_COSTO_OBLIGATORIO, true]);
check('la nota se limpia y no pasa de 300 letras', [limpiarNotaCosto('  Cancela 25$ por la instalación\n+ 20$ por un MR '), limpiarNotaCosto('x'.repeat(400)).length, limpiarNotaCosto(undefined)], ['Cancela 25$ por la instalación + 20$ por un MR', 300, '']);

// --- Sin planes ---
check('el motivo cuando no hay planes: cargando, con error o ninguno cargado; con planes no hay aviso', [
  avisoSinPlanes(CATALOGO_VACIO), avisoSinPlanes({ planes: [], cargado: true, error: true }).startsWith('No se pudieron cargar'), avisoSinPlanes({ planes: [], cargado: true, error: false }).startsWith('Todavía no hay planes'), avisoSinPlanes({ planes, cargado: true, error: false }),
], ['Cargando los planes...', true, true, '']);

// --- La venta exige el plan y el monto ---
const datos = { cedula: '12.345.678', tipoDocumento: 'V', nombre: 'ana pérez', telefono: '0414-1234567', direccion: 'Av. 5', falla: 'MRTV', promotora: 'sariana', ubicacion: 'https://maps.app.goo.gl/abc' };
const propia = { verTodas: false, promotoraClaves: ['sariana'] };
const quien = { username: 'sariana', nombre: 'Sariana' };
check('sin plan (o con uno incompleto) la venta no se guarda', [errorVentaPromotora({ ...datos, costo: '30,00' }, propia), errorVentaPromotora({ ...datos, costo: '30,00', plan: { id: 'p1' } }, propia)], [MENSAJE_PLAN_OBLIGATORIO, MENSAJE_PLAN_OBLIGATORIO]);
check('sin monto la venta no se guarda', errorVentaPromotora({ ...datos, plan: GIGA }, propia), MENSAJE_COSTO_OBLIGATORIO);
check('con plan y monto la venta está completa (la nota es opcional)', errorVentaPromotora({ ...datos, plan: GIGA, costo: '25,00', costoMoneda: 'USD' }, propia), '');
const venta = armarVentaPromotora({ ...datos, plan: MEDIO, costo: '45,00', costoMoneda: 'USD', costoNota: ' Cancela 25$ + 20$ por un MR ' }, quien);
check('la venta guarda el plan, el monto escrito y la nota', [venta.planId, venta.planNombre, venta.costoInstalacion, venta.costoMoneda, venta.costoNota, 'plan' in venta, 'costo' in venta], ['p2', 'Hasta 600 Mb', 45, 'USD', 'Cancela 25$ + 20$ por un MR', false, false]);
check('sin nota la venta no lleva el campo', 'costoNota' in armarVentaPromotora({ ...datos, plan: MEDIO, costo: '45,00' }, quien), false);
const plantilla = (plan) => `*Nombres completos:* Ana Pérez\n*Plan a contratar:* ${plan}\n*Costo:* 30$`;
check('la plantilla no rellena ni el plan ni el monto en la venta', Object.keys(camposDePlantillaVenta(plantilla('Hasta 1 GB'))).filter((c) => /costo|plan/i.test(c)), []);

// --- El monto y la nota le llegan a Administración ---
const orden = { id: 'T1', codigo: 'IO1', nombre: 'Ana', tipoTrabajo: 'INSTALACIÓN', estado: 'FINALIZADO', costoInstalacion: 45, costoMoneda: 'USD', costoNota: 'Cancela 25$ + 20$ por un MR' };
const cobro = armarCobro(orden, { por: 'oficina', ahora: 1 });
check('el cobro nace con el monto y la nota de la venta, y se copian juntos', [cobro.monto, cobro.moneda, cobro.costoNota, textoParaCopiar(cobro).includes('Nota del monto: Cancela 25$ + 20$ por un MR')], [45, 'USD', 'Cancela 25$ + 20$ por un MR', true]);
const soloNota = sincronizarCobro(cobro, { ...orden, costoNota: 'Pagó todo' }, { por: 'oficina', ahora: 2 });
check('si solo cambia la nota, el cobro la sigue y queda en su historial', [soloNota.cambios.costoNota, soloNota.cambios.monto, soloNota.cambios.historial.length], ['Pagó todo', undefined, 2]);
const montoYNota = sincronizarCobro(cobro, { ...orden, costoInstalacion: 25, costoNota: '' }, { por: 'oficina', ahora: 2 });
check('si cambian el monto y la nota, el cobro toma los dos', [montoYNota.cambios.monto, montoYNota.cambios.costoNota, montoYNota.cambios.historial.length], [25, '', 3]);
check('sin cambios no se escribe nada, y en una orden cancelada la nota no se toca', [sincronizarCobro(cobro, orden, { por: 'oficina', ahora: 2 }), 'costoNota' in sincronizarCobro(cobro, { ...orden, estado: 'CANCELADO', costoNota: 'otra' }, { por: 'oficina', ahora: 2 }).cambios], [null, false]);

// --- Un cobro de instalación sin monto (órdenes anteriores) no muestra nada en su lugar ---
const sinCosto = armarCobro({ id: 'T3', codigo: 'IO3', nombre: 'Ana', tipoTrabajo: 'INSTALACIÓN', estado: 'FINALIZADO' }, { por: 'oficina', ahora: 1 });
check('sin monto: el historial, el aviso y lo que se copia no dejan etiquetas vacías', [sinCosto.historial[0].detalle, avisoDeCobro(sinCosto).body, textoParaCopiar(sinCosto).includes('Monto')], ['Cobro emitido', 'IO3 · Ana', false]);

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
process.exit(0);
