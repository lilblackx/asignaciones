// Prueba las reglas de la recepción de equipos contra el emulador de Firestore (`npm run emulators` en otra terminal). Usa un proyecto de prueba propio: no borra los datos sembrados en el
// proyecto de la app. Uso: `npm run test:almacenreglas`.
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { conSesionReciente } from './sesion-prueba.mjs';
import { armarReciboEquipo } from '../src/utils/almacen.js';

const APP_ID = 'default-app-id';
const testEnv = await initializeTestEnvironment({
  projectId: 'seguimientons-f2026-almacen-test',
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
const recibo = (uid, id) => base(como(uid)).collection('recibosAlmacen').doc(id);
const AHORA = Date.now();
const orden = (id) => ({ id, codigo: id.toUpperCase(), tecnico: 'GERARDO MOLERO', tipoTrabajo: 'AVERÍA', tipoVisita: 'CAMBIO_EQUIPO', estado: 'FINALIZADO' });

await testEnv.clearFirestore();
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  const b = base(ctx);
  const usuario = (uid, role, username, extra = {}) => b.collection('users').doc(uid).set({ role, username, disabled: false, ...extra });
  await usuario('almacen-uid', 'ALMACEN', 'almacen');
  await usuario('almacen-off-uid', 'ALMACEN', 'almacenoff', { disabled: true });
  await usuario('admin-uid', 'ADMIN', 'admin');
  await usuario('lectura-uid', 'ADMIN_LECTURA', 'lectura');
  await usuario('usuario-uid', 'USUARIO', 'usuario');
  await usuario('caja-uid', 'CAJA', 'caja');
  await usuario('gerardo-uid', 'TECNICO', 'gerardo', { tecnicoAsociado: 'GERARDO MOLERO' });
  await usuario('infra-hist-uid', 'INFRAESTRUCTURA', 'infrahist', { puedeVerHistorial: true });
  await usuario('infra-uid', 'INFRAESTRUCTURA', 'infra');
  await usuario('infra-pagos-uid', 'INFRAESTRUCTURA', 'infrapagos', { puedeAgregarPagos: true });
});

const datos = (id, escrito = {}, por = 'almacen') => armarReciboEquipo(orden(id), escrito, { por, ahora: AHORA }).datos;

await check('Almacén marca un equipo recibido, a su nombre, y lee la lista', async () => {
  await assertSucceeds(recibo('almacen-uid', 'o1').get());
  await assertSucceeds(recibo('almacen-uid', 'o1').set(datos('o1')));
  await assertSucceeds(base(como('almacen-uid')).collection('recibosAlmacen').where('en', '>=', 0).get());
});
await check('Almacén aprueba con diferencia solo si escribe el motivo', async () => {
  await assertSucceeds(recibo('almacen-uid', 'o2').set(datos('o2', { diferencia: true, motivo: 'No entregó el equipo' })));
  await assertFails(recibo('almacen-uid', 'o3').set({ ...datos('o3'), diferencia: true }));
});
await check('Almacén registra que el cliente no lo devolvió; la marca va con motivo, sin diferencia y solo en true', async () => {
  await assertSucceeds(recibo('almacen-uid', 'o7').set(datos('o7', { resultado: 'NO_DEVOLVIO', razon: 'Se niega a devolverlo' })));
  await assertFails(recibo('almacen-uid', 'o8').set({ ...datos('o8'), clienteNoDevolvio: true }));
  await assertFails(recibo('almacen-uid', 'o8').set({ ...datos('o8', { diferencia: true, motivo: 'x' }), clienteNoDevolvio: true }));
  await assertFails(recibo('almacen-uid', 'o8').set({ ...datos('o8', { resultado: 'NO_DEVOLVIO', razon: 'Se niega a devolverlo' }), clienteNoDevolvio: false }));
});
await check('no se puede anotar a nombre de otro, con otro id ni con campos de más (por ejemplo un serial)', async () => {
  await assertFails(recibo('almacen-uid', 'o3').set(datos('o3', {}, 'admin')));
  await assertFails(recibo('almacen-uid', 'o3').set(datos('o4')));
  await assertFails(recibo('almacen-uid', 'o3').set({ ...datos('o3'), serial: 'X' }));
});
await check('Almacén no cambia ni anula una recepción ya hecha; el ADMIN sí', async () => {
  await assertFails(recibo('almacen-uid', 'o1').set(datos('o1', { diferencia: true, motivo: 'cambio' })));
  await assertFails(recibo('almacen-uid', 'o1').delete());
  await assertSucceeds(recibo('admin-uid', 'o1').set(datos('o1', { diferencia: true, motivo: 'corregido' }, 'admin')));
  await assertSucceeds(recibo('admin-uid', 'o1').delete());
});
await check('el Admin solo lectura lee y no escribe', async () => {
  await assertSucceeds(recibo('lectura-uid', 'o2').get());
  await assertFails(recibo('lectura-uid', 'o5').set(datos('o5', {}, 'lectura')));
  await assertFails(recibo('lectura-uid', 'o2').delete());
});
await check('oficina, Caja, técnicos y una cuenta de Almacén desactivada no leen ni escriben', async () => {
  for (const uid of ['usuario-uid', 'caja-uid', 'gerardo-uid', 'almacen-off-uid']) {
    await assertFails(recibo(uid, 'o2').get());
    await assertFails(recibo(uid, 'o6').set(datos('o6')));
  }
});
await check('Infraestructura con permiso de historial lee y marca recibido a su nombre, como Almacén', async () => {
  await assertSucceeds(recibo('infra-hist-uid', 'i1').get());
  await assertSucceeds(recibo('infra-hist-uid', 'i1').set(datos('i1', {}, 'infrahist')));
  await assertSucceeds(base(como('infra-hist-uid')).collection('recibosAlmacen').where('en', '>=', 0).get());
  await assertSucceeds(recibo('infra-hist-uid', 'i2').set(datos('i2', { diferencia: true, motivo: 'No entregó el equipo' }, 'infrahist')));
});
await check('Infraestructura con permiso de historial no anota a nombre de otro ni cambia o anula una recepción', async () => {
  await assertFails(recibo('infra-hist-uid', 'i3').set(datos('i3', {}, 'almacen')));
  await assertFails(recibo('infra-hist-uid', 'i1').set(datos('i1', { diferencia: true, motivo: 'cambio' }, 'infrahist')));
  await assertFails(recibo('infra-hist-uid', 'i1').update({ motivo: 'cambio' }));
  await assertFails(recibo('infra-hist-uid', 'i1').delete());
  await assertFails(recibo('infra-hist-uid', 'o2').delete());
});
await check('Infraestructura sin permiso de historial (o solo con pagos adicionales) no lee ni escribe', async () => {
  for (const [uid, username] of [['infra-uid', 'infra'], ['infra-pagos-uid', 'infrapagos']]) {
    await assertFails(recibo(uid, 'o2').get());
    await assertFails(base(como(uid)).collection('recibosAlmacen').where('en', '>=', 0).get());
    await assertFails(recibo(uid, 'i4').set(datos('i4', {}, username)));
  }
});
await check('Almacén sigue sin poder cambiar las órdenes', async () => {
  await assertFails(base(como('almacen-uid')).collection('tickets').doc('o1').set({ estado: 'PENDIENTE' }));
});

await check('el técnico pre-finaliza un cambio de equipo y un retiro guardando el tipo del equipo retirado', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    for (const id of ['p1', 'p2']) await base(ctx).collection('tickets').doc(id).set({ codigo: id, tecnico: 'GERARDO MOLERO', estado: 'PENDIENTE', tipoTrabajo: id === 'p2' ? 'RETIRO EQUIPO' : 'AVERÍA', historialEdiciones: [] });
  });
  const preFinalizar = (id, extra) => base(como('gerardo-uid')).collection('tickets').doc(id).update({ estado: 'PRE-FINALIZADO', observacionTecnico: 'Listo', prefinalizadoEn: AHORA, historialEdiciones: [{ fecha: 'hoy', operador: 'gerardo', detalle: 'x' }], ...extra });
  await assertSucceeds(preFinalizar('p1', { tipoVisita: 'CAMBIO_EQUIPO', serialEquipo: 'HWTC1A2B3C4D', tipoEquipoNuevo: 'MRTV', tipoEquipoRetirado: 'MR' }));
  await assertSucceeds(preFinalizar('p2', { tipoVisita: 'RETIRO_EQUIPOS', tipoEquipoRetirado: 'SM' }));
});

await testEnv.cleanup();
if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
process.exit(0);
