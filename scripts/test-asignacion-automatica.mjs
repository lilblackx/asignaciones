// La asignación automática de instalaciones por el turno semanal (utils/asignacionAutomatica.js): el interruptor, qué órdenes toca asignar y cómo se conecta con el resto.
// No necesita el emulador (las reglas las prueba test-rules.mjs). Uso: `npm run test:asignacionauto`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DETALLE_AUTOMATICO, ESPERA_ANTES_DE_ASIGNAR_MS, OPERADOR_AUTOMATICO, cambioDeAsignacionAutomatica, leerAsignacionAutomatica, motivoSinAsignar, ordenesPorAsignar, yaTuvoTecnico } from '../src/utils/asignacionAutomatica.js';

let fallos = 0;
function check(nombre, fn) {
  try { fn(); console.log(`PASS  ${nombre}`); } catch (e) { fallos++; console.log(`FAIL  ${nombre}\n      ${e.message.split('\n')[0]}`); }
}
const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');

const DESDE = Date.parse('2026-12-14T09:00:00-04:00');
const AHORA = DESDE + 10 * 60000;
const orden = (id, extra = {}) => ({ id, codigo: id.toUpperCase(), tipoTrabajo: 'INSTALACIÓN', estado: 'PENDIENTE', tecnico: '', telefono: '0414-1234567', ubicacion: 'https://maps.google.com/?q=10.5,-66.9', createdAt: DESDE + 60000, ...extra });
const ids = (lista) => lista.map((o) => o.id);

check('nace apagada: sin documento, sin el campo o con otro valor no se asigna nada', () => {
  for (const d of [null, undefined, {}, { asignacionAutomatica: 'true' }, { asignacionAutomatica: 1 }, { asignacionAutomatica: false, asignacionAutomaticaDesde: DESDE }]) assert.deepEqual(leerAsignacionAutomatica(d), { activa: false, desde: 0 });
  assert.deepEqual(leerAsignacionAutomatica({ asignacionAutomatica: true, asignacionAutomaticaDesde: DESDE }), { activa: true, desde: DESDE });
});
check('encenderla guarda desde cuándo, quién y cuándo; apagarla pone la fecha en 0', () => {
  assert.deepEqual(cambioDeAsignacionAutomatica(true, 'lfernandez', DESDE), { asignacionAutomatica: true, asignacionAutomaticaDesde: DESDE, asignacionAutomaticaPor: 'lfernandez', asignacionAutomaticaEn: DESDE });
  assert.deepEqual(cambioDeAsignacionAutomatica(false, 'lfernandez', AHORA), { asignacionAutomatica: false, asignacionAutomaticaDesde: 0, asignacionAutomaticaPor: 'lfernandez', asignacionAutomaticaEn: AHORA });
  assert.equal(cambioDeAsignacionAutomatica('si', 'x', 1).asignacionAutomatica, false);
});
check('solo toca las instalaciones pendientes, sin técnico y creadas después de encenderla', () => {
  const tickets = [
    orden('ok'), orden('vieja', { createdAt: DESDE - 1 }), orden('conTecnico', { tecnico: 'EDGAR' }), orden('conEspacios', { tecnico: '  ' }),
    orden('averia', { tipoTrabajo: 'AVERÍA' }), orden('reconexion', { tipoTrabajo: 'RECONEXIÓN' }), orden('preFinalizada', { estado: 'PRE-FINALIZADO' }), orden('cancelada', { estado: 'CANCELADO' }),
  ];
  assert.deepEqual(ids(ordenesPorAsignar(tickets, { desde: DESDE, ahora: AHORA }).listas), ['ok', 'conEspacios']);
});
check('apagada (desde 0) no toca nada', () => {
  assert.deepEqual(ordenesPorAsignar([orden('ok')], { desde: 0, ahora: AHORA }), { listas: [], sinPoder: [], proximaEn: null });
});
check('espera un minuto desde que se creó, y dice cuándo volver a mirar', () => {
  const recien = orden('recien', { createdAt: AHORA - 20000 });
  const r = ordenesPorAsignar([recien, orden('lista')], { desde: DESDE, ahora: AHORA });
  assert.deepEqual([ids(r.listas), r.proximaEn], [['lista'], AHORA - 20000 + ESPERA_ANTES_DE_ASIGNAR_MS]);
  assert.deepEqual(ids(ordenesPorAsignar([recien], { desde: DESDE, ahora: AHORA + ESPERA_ANTES_DE_ASIGNAR_MS }).listas), ['recien']);
});
check('se asignan de la más vieja a la más nueva', () => {
  const r = ordenesPorAsignar([orden('c', { createdAt: DESDE + 3000 }), orden('a', { createdAt: DESDE + 1000 }), orden('b', { createdAt: DESDE + 2000 })], { desde: DESDE, ahora: AHORA });
  assert.deepEqual(ids(r.listas), ['a', 'b', 'c']);
});
check('sin teléfono o sin ubicación no se asigna sola y queda avisada con su motivo', () => {
  const r = ordenesPorAsignar([orden('sinTel', { telefono: '' }), orden('sinUbi', { ubicacion: '' }), orden('ok')], { desde: DESDE, ahora: AHORA });
  assert.deepEqual(ids(r.listas), ['ok']);
  assert.deepEqual(r.sinPoder.map((x) => [x.orden.id, x.motivo]), [['sinTel', 'falta el teléfono del cliente'], ['sinUbi', 'falta la ubicación del cliente']]);
  assert.equal(motivoSinAsignar(orden('ok')), '');
});
check('el interruptor vive en el documento del turno y guardar el orden no lo borra', () => {
  const hook = leer('src/hooks/useTurnoInstalaciones.js');
  assert.ok(hook.includes("setDoc(TURNO_REF(), cambioDeAsignacionAutomatica(valor, usuario), { merge: true })"));
  assert.ok(/actualizadoEn: Date\.now\(\)\r?\n\s*\}, \{ merge: true \}\)/.test(hook));
});
check('solo el ADMIN lo cambia y lo ejecuta, con los frenos de las escrituras automáticas', () => {
  const app = leer('src/App.jsx');
  assert.ok(app.includes('habilitada: role === ROLES.ADMIN'));
  assert.ok(app.includes('onCambiarAsignacionAutomatica={role === ROLES.ADMIN ?'));
  const hook = leer('src/hooks/useAsignacionAutomatica.js');
  assert.ok(hook.includes('ejecutarAutomatica(`asignar-turno:'));
  assert.ok(hook.includes('setDoc(reclamo(orden.id)'));
});
check('las reglas: el reclamo solo se crea (no se actualiza), con campos fijos y solo el ADMIN', () => {
  const reglas = leer('firestore.rules');
  const bloque = reglas.slice(reglas.indexOf('match /artifacts/{appId}/public/data/asignacionesAutomaticas/'));
  assert.ok(bloque.includes('allow read, delete: if isAdminUser(appId);'));
  assert.ok(bloque.includes("hasOnly(['tecnico', 'por', 'en'])"));
  assert.ok(bloque.includes('allow update: if false;'));
});

check('en el historial de la orden queda a nombre del sistema y diciendo que fue automática', () => {
  assert.equal(OPERADOR_AUTOMATICO, 'Sistema (asignación automática)');
  assert.equal(DETALLE_AUTOMATICO, 'Asignado automáticamente por el turno semanal');
  const hook = leer('src/hooks/useTickets.js');
  assert.ok(hook.includes("operador: automatica ? OPERADOR_AUTOMATICO : (currentUser || 'OPERADOR'),"));
  assert.ok(hook.includes('(automatica ? [DETALLE_AUTOMATICO, ...cambios] : cambios).join'));
});

check('no pisa una venta del técnico ni una orden que ya tuvo técnico y la oficina dejó sin él', () => {
  const h = (detalle) => [{ fecha: 'x', operador: 'adm', detalle }];
  const tickets = [
    orden('nunca', { historialEdiciones: [] }),
    orden('ventaTecnicoQuitada', { ventaTecnico: 'EDGAR', historialEdiciones: h('Técnico: Sin asignar → EDGAR') }),
    orden('asignadaYQuitada', { historialEdiciones: h('Obs. modificada | Técnico: ABRAHAM → Sin asignar') }),
    orden('conHoras', { asignadoEn: DESDE + 5 }),
    orden('primera', { primerAsignadoEn: DESDE + 5 }),
    orden('soloEditada', { historialEdiciones: h('Obs. modificada | Prog: 2026-12-20') }),
  ];
  assert.deepEqual(ids(ordenesPorAsignar(tickets, { desde: DESDE, ahora: AHORA }).listas), ['nunca', 'soloEditada']);
  assert.deepEqual([yaTuvoTecnico(orden('x')), yaTuvoTecnico({ historialEdiciones: h('Técnico: GERARDO') }), yaTuvoTecnico({ historialEdiciones: h('Técnico: Sin asignar → Sin asignar') })], [false, true, false]);
});

if (fallos) { console.log(`\n${fallos} prueba(s) con fallo.`); process.exit(1); }
console.log('\nTodas las pruebas pasaron.');
