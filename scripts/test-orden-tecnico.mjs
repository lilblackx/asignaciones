// Prueba el orden de la lista del técnico (src/utils/ordenTecnico.js): primero lo que tiene en marcha (en camino o en sitio),
// luego lo que le devolvió la oficina, luego el resto en el orden que traía. No necesita el emulador.
// Uso: `npm run test:ordentecnico`.
import { esDevueltaPorAtender, esTrabajando, trabajandoYDevueltasPrimero } from '../src/utils/ordenTecnico.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

const AHORA = Date.parse('2026-12-17T17:00:00-04:00');
const MIN = 60 * 1000;
const base = (id, extra = {}) => ({ id, estado: 'PENDIENTE', tecnico: 'jose', ...extra });
const enCamino = (id) => base(id, { enCamino: { tecnico: 'jose', desde: AHORA - 12 * MIN } });
const enSitio = (id) => base(id, { enCamino: { tecnico: 'jose', desde: AHORA - 30 * MIN, llegoEn: AHORA - 5 * MIN } });
const devuelta = (id, extra = {}) => base(id, { historialEdiciones: [{ tipo: 'devuelto', detalle: 'Devuelta al técnico | Motivo: Mejorar valores.', operador: 'lfernandez', fecha: '17/12/26' }], ...extra });

// --- Quién cuenta ---
check('en camino y en sitio cuentan como trabajando', [esTrabajando(enCamino('a'), AHORA), esTrabajando(enSitio('b'), AHORA), esTrabajando(base('c'), AHORA)], [true, true, false]);
check('un viaje vencido ya no cuenta', esTrabajando(base('d', { enCamino: { tecnico: 'jose', desde: AHORA - 5 * 60 * MIN } }), AHORA), false);
check('una orden devuelta sin volver a pre-finalizar cuenta', [esDevueltaPorAtender(devuelta('e')), esDevueltaPorAtender(base('f'))], [true, false]);
check('una devuelta que ya se pre-finalizó de nuevo no cuenta',
  esDevueltaPorAtender(devuelta('g', { historialEdiciones: [{ detalle: 'Devuelta al técnico | Motivo: x' }, { detalle: 'Marcado como PRE-FINALIZADO' }] })), false);

// --- Orden ---
const prioritaria = base('P', { prioridadAlta: true });
const normal = base('N');
const lista = [prioritaria, normal, devuelta('D'), enCamino('C')];
check('en camino primero, luego la devuelta, luego prioridad alta y el resto', trabajandoYDevueltasPrimero(lista, AHORA).map((t) => t.id), ['C', 'D', 'P', 'N']);
check('en sitio también va primero', trabajandoYDevueltasPrimero([normal, enSitio('S')], AHORA).map((t) => t.id), ['S', 'N']);
check('una devuelta con prioridad alta sigue entre las devueltas', trabajandoYDevueltasPrimero([normal, devuelta('D1'), devuelta('D2', { prioridadAlta: true })], AHORA).map((t) => t.id), ['D1', 'D2', 'N']);
check('una orden devuelta y en camino va con las que están en marcha', trabajandoYDevueltasPrimero([devuelta('D'), devuelta('DC', { enCamino: { tecnico: 'jose', desde: AHORA - MIN } })], AHORA).map((t) => t.id), ['DC', 'D']);
check('sin nada en marcha ni devuelto no cambia el orden', trabajandoYDevueltasPrimero([normal, prioritaria], AHORA).map((t) => t.id), ['N', 'P']);
check('lista vacía', trabajandoYDevueltasPrimero([], AHORA), []);
check('no modifica la lista original', (() => { const l = [normal, enCamino('C')]; trabajandoYDevueltasPrimero(l, AHORA); return l.map((t) => t.id); })(), ['N', 'C']);

if (failures) { console.log(`\n${failures} prueba(s) fallaron.`); process.exit(1); }
console.log('\nTodas las pruebas pasaron.');
