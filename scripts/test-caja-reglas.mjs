// Prueba las reglas de Caja contra el emulador de Firestore (`npm run emulators` en otra terminal): quién lee los pagos y quién anota, corrige o anula lo recibido. Las recepciones se arman con la misma
// función que usa la app. OJO: borra los datos del emulador. Uso: `node scripts/test-caja-reglas.mjs`.
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { conSesionReciente } from './sesion-prueba.mjs';
import { armarRecibo } from '../src/utils/caja.js';

const APP_ID = 'default-app-id';
const testEnv = await initializeTestEnvironment({
  projectId: 'seguimientons-f2026-caja-test',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
});
conSesionReciente(testEnv);

let failures = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log(`PASS  ${name}`);
  } catch (err) {
    failures++;
    console.log(`FAIL  ${name}`);
    console.log(`      ${err.message.split('\n')[0]}`);
  }
}

const base = (ctx) => ctx.firestore().collection('artifacts').doc(APP_ID).collection('public').doc('data');
const como = (uid) => testEnv.authenticatedContext(uid);
const recibo = (uid, id) => base(como(uid)).collection('cajaRecibos').doc(id);

const AHORA = Date.now();
const pago = (id, monto = 10) => ({ ticketId: id, codigo: id.toUpperCase(), tecnico: 'GERARDO MOLERO', tipoTrabajo: 'AVERÍA', pago: { forma: 'Efectivo', moneda: 'USD', monto }, registradoEn: AHORA });

await testEnv.clearFirestore();
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  const b = base(ctx);
  const usuario = (uid, role, username, extra = {}) => b.collection('users').doc(uid).set({ role, username, disabled: false, ...extra });
  await usuario('caja-uid', 'CAJA', 'caja');
  await usuario('caja-off-uid', 'CAJA', 'cajaoff', { disabled: true });
  await usuario('admin-uid', 'ADMIN', 'admin');
  await usuario('usuario-uid', 'USUARIO', 'usuario');
  await usuario('finanzas-uid', 'FINANZAS', 'fina');
  await usuario('admon-uid', 'ADMINISTRACION', 'admon');
  await usuario('gerardo-uid', 'TECNICO', 'gerardo', { tecnicoAsociado: 'GERARDO MOLERO' });
  for (const id of ['o1', 'o2', 'o3', 'o4']) await b.collection('pagosOrdenes').doc(id).set(pago(id));
  await b.collection('tickets').doc('o1').set({ codigo: 'O1', tecnico: 'GERARDO MOLERO', estado: 'FINALIZADO' });
  await b.collection('tickets').doc('o2').set({ codigo: 'O2', tecnico: 'GERARDO MOLERO', estado: 'PENDIENTE' });
  await b.collection('tickets').doc('o3').set({ codigo: 'O3', tecnico: 'GERARDO MOLERO', estado: 'CANCELADO' });
  await b.collection('cobrosClientes').doc('o1').set({ ticketId: 'o1', estado: 'PENDIENTE' });
});

const datos = (id, { usd = '10,00', motivo = '', por = 'caja', monto = 10, previo = null } = {}) => armarRecibo(pago(id, monto), { usd, motivo }, { por, ahora: AHORA, previo }).datos;

await check('Caja lee los pagos, uno y la lista por fecha', async () => {
  await assertSucceeds(base(como('caja-uid')).collection('pagosOrdenes').doc('o1').get());
  await assertSucceeds(base(como('caja-uid')).collection('pagosOrdenes').where('registradoEn', '>=', 0).get());
});
await check('Caja no lee las órdenes, los cobros ni los usuarios, ni cambia un pago', async () => {
  await assertFails(base(como('caja-uid')).collection('tickets').doc('o1').get());
  await assertFails(base(como('caja-uid')).collection('cobrosClientes').doc('o1').get());
  await assertFails(base(como('caja-uid')).collection('users').doc('admin-uid').get());
  await assertFails(base(como('caja-uid')).collection('pagosOrdenes').doc('o1').update({ nota: 'x' }));
});
await check('Caja puede leer una recepción que todavía no existe (la pantalla la lee antes de crearla)', () => assertSucceeds(recibo('caja-uid', 'o1').get()));
await check('el técnico, Usuario, Finanzas y Administración no anotan ni leen recepciones', async () => {
  for (const [uid, por] of [['gerardo-uid', 'gerardo'], ['usuario-uid', 'usuario'], ['finanzas-uid', 'fina'], ['admon-uid', 'admon']]) {
    await assertFails(recibo(uid, 'o1').set(datos('o1', { por })));
    await assertFails(recibo(uid, 'o1').get());
  }
});
await check('una cuenta de Caja desactivada no anota nada', () => assertFails(recibo('caja-off-uid', 'o1').set(datos('o1', { por: 'cajaoff' }))));
await check('no se anota a nombre de otro ni sobre un pago que no existe', async () => {
  await assertFails(recibo('caja-uid', 'o1').set(datos('o1', { por: 'admin' })));
  await assertFails(recibo('caja-uid', 'nada').set(datos('nada')));
});
await check('un monto distinto sin motivo se rechaza, y no se puede ocultar la diferencia', async () => {
  const menos = datos('o1', { usd: '8,00', motivo: 'Entregó menos' });
  await assertFails(recibo('caja-uid', 'o1').set({ ...menos, motivo: '' }));
  await assertFails(recibo('caja-uid', 'o1').set({ ...menos, diferencia: false }));
  await assertFails(recibo('caja-uid', 'o1').set({ ...datos('o1'), extra: 1 }));
});
await check('Caja anota lo recibido completo, y con diferencia y motivo', async () => {
  await assertSucceeds(recibo('caja-uid', 'o1').set(datos('o1')));
  await assertSucceeds(recibo('caja-uid', 'o2').set(datos('o2', { usd: '8,00', motivo: 'Entregó menos' })));
});
await check('Caja no cambia lo que ya recibió ni lo borra', async () => {
  await assertFails(recibo('caja-uid', 'o1').set(datos('o1', { usd: '5,00', motivo: 'me equivoqué' })));
  await assertFails(recibo('caja-uid', 'o1').delete());
});
await check('si el efectivo del pago cambió, Caja lo vuelve a recibir', () => assertSucceeds(recibo('caja-uid', 'o1').set(datos('o1', { monto: 15, usd: '15,00', previo: datos('o1') }))));
await check('el ADMIN anota, corrige y anula', async () => {
  await assertSucceeds(recibo('admin-uid', 'o3').set(datos('o3', { por: 'admin' })));
  await assertSucceeds(recibo('admin-uid', 'o3').set(datos('o3', { por: 'admin', usd: '9,00', motivo: 'corrección' })));
  await assertSucceeds(recibo('admin-uid', 'o3').delete());
});
await check('Revisión (ADMIN) lee las recepciones por fecha', () => assertSucceeds(base(como('admin-uid')).collection('cajaRecibos').where('en', '>=', 0).get()));

const marca = (uid) => base(como(uid)).collection('config').doc('caja');
await check('Caja guarda desde dónde lee, a su nombre', async () => {
  await assertSucceeds(marca('caja-uid').get());
  await assertSucceeds(marca('caja-uid').set({ desde: AHORA - 1000, por: 'caja', en: AHORA }));
  await assertSucceeds(marca('caja-uid').set({ desde: 0, por: 'caja', en: AHORA }));
  await assertSucceeds(marca('admin-uid').set({ desde: 0, por: 'admin', en: AHORA }));
});
await check('no a nombre de otro, ni una fecha futura, ni con otros campos', async () => {
  await assertFails(marca('caja-uid').set({ desde: 0, por: 'admin', en: AHORA }));
  await assertFails(marca('caja-uid').set({ desde: AHORA + 86400000, por: 'caja', en: AHORA }));
  await assertFails(marca('caja-uid').set({ desde: 0, por: 'caja', en: AHORA, extra: 1 }));
});
await check('el técnico, Usuario y Finanzas no la cambian, y Caja no escribe otra configuración', async () => {
  for (const [uid, por] of [['gerardo-uid', 'gerardo'], ['usuario-uid', 'usuario'], ['finanzas-uid', 'fina']]) await assertFails(marca(uid).set({ desde: 0, por, en: AHORA }));
  await assertFails(base(como('caja-uid')).collection('config').doc('funciones').set({ desde: 0, por: 'caja', en: AHORA }));
});
await check('Caja lee los pagos por la fecha de su último cambio', () => assertSucceeds(base(como('caja-uid')).collection('pagosOrdenes').where('actualizadoEn', '>=', 0).get()));

// --- Las órdenes con efectivo que se cancelaron (cajaCanceladas): las anota la oficina y las lee Caja ---
const cancelada = (uid, id) => base(como(uid)).collection('cajaCanceladas').doc(id);
const marcaCancelada = (id, { por = 'usuario', extra = {} } = {}) => ({ ticketId: id, codigo: id.toUpperCase(), tecnico: 'GERARDO MOLERO', por, en: AHORA, ...extra });
await check('Usuario y ADMIN anotan que una orden cancelada sale de Caja', async () => {
  await assertSucceeds(cancelada('usuario-uid', 'o3').set(marcaCancelada('o3')));
  await assertSucceeds(cancelada('admin-uid', 'o3').set(marcaCancelada('o3', { por: 'admin' })));
});
await check('no se anota una orden que no está cancelada, ni a nombre de otro, ni con otros campos', async () => {
  await assertFails(cancelada('usuario-uid', 'o2').set(marcaCancelada('o2')));
  await assertFails(cancelada('usuario-uid', 'o3').set(marcaCancelada('o3', { por: 'admin' })));
  await assertFails(cancelada('usuario-uid', 'o3').set(marcaCancelada('o3', { extra: { recibidoUsd: 0 } })));
  await assertFails(cancelada('usuario-uid', 'o3').set(marcaCancelada('o4')));
});
await check('Caja y ADMIN leen las marcas; Usuario, el técnico, Finanzas y Administración no', async () => {
  await assertSucceeds(cancelada('caja-uid', 'o3').get());
  await assertSucceeds(base(como('caja-uid')).collection('cajaCanceladas').where('en', '>=', 0).get());
  await assertSucceeds(cancelada('admin-uid', 'o3').get());
  for (const uid of ['usuario-uid', 'gerardo-uid', 'finanzas-uid', 'admon-uid']) await assertFails(cancelada(uid, 'o3').get());
});
await check('Caja, el técnico, Finanzas y Administración no anotan ni borran marcas', async () => {
  for (const uid of ['caja-uid', 'gerardo-uid', 'finanzas-uid', 'admon-uid']) {
    await assertFails(cancelada(uid, 'o3').set(marcaCancelada('o3', { por: 'caja' })));
    await assertFails(cancelada(uid, 'o3').delete());
  }
});
await check('si la orden se reabre, Usuario borra la marca', () => assertSucceeds(cancelada('usuario-uid', 'o3').delete()));

await testEnv.cleanup();
if (failures > 0) { console.log(`\n${failures} prueba(s) fallaron.`); process.exit(1); }
console.log('\nTodas las pruebas pasaron.');
