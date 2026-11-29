// La red de seguridad de Administración (utils/conciliarCobros): qué cobro quedó distinto de su orden o de su pago y cómo se corrige. Uso: `node scripts/test-conciliar-cobros.mjs`.
import { RESULTADO_CERRADA } from '../src/utils/infraestructura.js';
import assert from 'node:assert/strict';
import { armarCarga, armarCobro, armarConfirmacionCambio, retiradoAMano, sincronizarCobro } from '../src/utils/cobrosClientes.js';
import { cambiosPorOrden, cambiosPorPago, cobroQueFalta, porConciliar } from '../src/utils/conciliarCobros.js';

let fallos = 0;
function check(nombre, fn) {
  try {
    fn();
    console.log(`PASS  ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`FAIL  ${nombre}\n      ${e.message.split('\n')[0]}`);
  }
}

const AHORA = Date.parse('2026-11-05T12:00:00-04:00');
const contexto = { por: 'admon', ahora: AHORA + 100 };
const orden = (id, extra = {}) => ({ id, codigo: id.toUpperCase(), nombre: `Cliente ${id}`, tecnico: 'GERARDO MOLERO', tipoTrabajo: 'AVERÍA', tipoVisita: 'CONECTOR', cobroBs: '5.000', estado: 'FINALIZADO', finalizadoEn: AHORA, ...extra });
const cobro = (id, extra) => ({ id, ...armarCobro(orden(id, extra), { por: 'usuario', ahora: AHORA }) });
const aplicar = (c, cambios) => ({ ...c, ...cambios });
const PAGO = { pago: { moneda: 'USD', forma: 'Zelle', monto: 20, banco: 'Banco', titular: 'Ana', cuentaEmpresa: 'x', referencia: 'Z1', pagadoEn: AHORA }, nota: '', compartidoCon: null, monedaDistinta: false, diferencia: false, registradoPor: 'gerardo', registradoEn: AHORA };

check('un cobro que coincide con su orden y ya muestra su pago no se toca', () => {
  const c = cobro('a1');
  assert.deepEqual(porConciliar({ cobros: [c], ordenes: { a1: orden('a1') } }, contexto), []);
  const conPago = aplicar(c, cambiosPorPago(c, PAGO, contexto));
  assert.equal(cambiosPorPago(conPago, PAGO, contexto), null);
});
check('el pago que no se copió se agrega, con su entrada en el historial', () => {
  const c = cobro('a1');
  const cambios = cambiosPorPago(c, PAGO, contexto);
  assert.equal(cambios.pagoCliente.pago.referencia, 'Z1');
  assert.equal(cambios.historial.length, c.historial.length + 1);
  assert.deepEqual(porConciliar({ cobros: [c], pagos: { a1: PAGO } }, contexto).map((a) => a.tipo), ['PAGO']);
});
check('el monto de la orden cambió: pendiente se actualiza; cargado queda con el aviso y no se repite', () => {
  const c = cobro('a1');
  const nueva = orden('a1', { cobroBs: '8.000' });
  assert.equal(cambiosPorOrden(c, nueva, contexto).monto, 8000);
  const cargado = aplicar(c, armarCarga({ ...c, creadoEn: 0 }, {}, contexto).cambios);
  const conAviso = aplicar(cargado, cambiosPorOrden(cargado, nueva, contexto));
  assert.equal(conAviso.montoCambio.nuevo.monto, 8000);
  assert.equal(cambiosPorOrden(conAviso, nueva, contexto), null);
  // Firestore devuelve los campos del monto en otro orden: no es un cambio nuevo.
  const releido = { ...conAviso, montoCambio: { nuevo: { moneda: conAviso.montoCambio.nuevo.moneda, monto: 8000 }, anterior: conAviso.montoCambio.anterior } };
  assert.equal(cambiosPorOrden(releido, nueva, contexto), null);
  const confirmado = aplicar(releido, armarConfirmacionCambio(releido, contexto).cambios);
  assert.equal(cambiosPorOrden(confirmado, nueva, contexto), null);
});
check('orden cancelada o cerrada como trabajo adicional: el cobro pendiente se retira una sola vez', () => {
  const c = cobro('a1');
  for (const cerrada of [orden('a1', { estado: 'CANCELADO' }), orden('a1', { infraestructura: { resultado: RESULTADO_CERRADA } })]) {
    const cambios = cambiosPorOrden(c, cerrada, contexto);
    assert.equal(cambios.anulado, true);
    assert.equal(cambiosPorOrden(aplicar(c, cambios), cerrada, contexto), null);
  }
  assert.equal(cobroQueFalta(orden('a1', { infraestructura: { resultado: RESULTADO_CERRADA } }), contexto), null);
});
check('una orden abierta (devuelta o reabierta) no toca su cobro', () => {
  const c = cobro('a1');
  assert.equal(cambiosPorOrden(c, orden('a1', { estado: 'PENDIENTE', cobroBs: '1' }), contexto), null);
});
check('un cobro retirado a mano no se vuelve a activar ni recibe pago', () => {
  const c = { ...cobro('a1'), anulado: true, historial: [{ en: 1, por: 'x', detalle: 'Retirado a mano: no corresponde' }] };
  assert.equal(retiradoAMano(c), true);
  assert.equal(sincronizarCobro(c, orden('a1'), contexto), null);
  assert.equal(cambiosPorPago(c, PAGO, contexto), null);
  assert.deepEqual(porConciliar({ cobros: [c], ordenes: { a1: orden('a1') }, pagos: { a1: PAGO } }, contexto), []);
});
check('falta el cobro solo de una orden finalizada que lo lleva y desde que existen los cobros', () => {
  assert.equal(cobroQueFalta(orden('a1'), contexto).monto, 5000);
  assert.equal(cobroQueFalta(orden('a1', { estado: 'CANCELADO' }), contexto), null);
  assert.equal(cobroQueFalta(orden('a1', { cobroTipo: 'EXONERADO', cobroBs: null }), contexto), null);
  assert.equal(cobroQueFalta(orden('a1', { finalizadoEn: Date.parse('2026-10-01T12:00:00-04:00') }), contexto), null);
  assert.equal(cobroQueFalta(orden('a1', { finalizadoEn: 0 }), contexto), null);
  assert.deepEqual(porConciliar({ ordenes: { a1: orden('a1') }, sinCobro: ['a1'] }, contexto).map((a) => a.tipo), ['FALTA']);
});
check('la marca de un arreglo cambia cuando cambia el cobro', () => {
  const c = cobro('a1');
  const ordenes = { a1: orden('a1', { cobroBs: '8.000' }) };
  const [uno] = porConciliar({ cobros: [c], ordenes }, contexto);
  const [dos] = porConciliar({ cobros: [{ ...c, actualizadoEn: c.actualizadoEn + 1 }], ordenes }, contexto);
  assert.notEqual(uno.marca, dos.marca);
});

if (fallos > 0) { console.log(`\n${fallos} prueba(s) fallaron.`); process.exit(1); }
console.log('\nTodas las pruebas pasaron.');
