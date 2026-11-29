// Prueba las reglas de la validación de NAP contra los emuladores de Firestore y Storage (`npm run emulators` en otra terminal): el técnico sube las fotos con la orden todavía PENDIENTE
// y la pre-finaliza solo con los datos de la caja completos. OJO: borra los datos del emulador. Uso: `node scripts/test-validacion-nap-reglas.mjs`.
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { conSesionReciente } from './sesion-prueba.mjs';

const APP_ID = 'default-app-id';
const testEnv = await initializeTestEnvironment({
  projectId: 'seguimientons-f2026',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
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
const orden = (uid, id) => base(como(uid)).collection('tickets').doc(id);

await testEnv.clearFirestore();
await testEnv.clearStorage();
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  const b = base(ctx);
  await b.collection('users').doc('gerardo-uid').set({ role: 'TECNICO', tecnicoAsociado: 'GERARDO MOLERO', disabled: false, username: 'gerardo' });
  await b.collection('users').doc('reinel-uid').set({ role: 'TECNICO', tecnicoAsociado: 'REINEL BRAVO', disabled: false, username: 'reinel' });
  const ord = (id, tipoTrabajo, estado = 'PENDIENTE') => b.collection('tickets').doc(id).set({ codigo: id.toUpperCase(), nombre: 'Validación NAP', tipoTrabajo, tecnico: 'GERARDO MOLERO', estado, nap: '', historialEdiciones: [] });
  for (const id of ['v1', 'v2', 'v3']) await ord(id, 'VALIDACION NAP');
  await ord('vp', 'VALIDACION NAP', 'PRE-FINALIZADO');
  await ord('a1', 'AVERÍA');
});

const fotos = (id, n = 4) => Array.from({ length: n }, (_, i) => ({ ruta: `ordenes/${id}/0${i + 1}-abc.jpg`, bytes: 250000 }));
const caja = (id, cambio = {}) => ({ capacidad: 16, libres: 5, ocupados: 11, fotos: fotos(id), ...cambio });
const prefinalizar = (uid, id, validacionNap, extra = {}) => orden(uid, id).update({ estado: 'PRE-FINALIZADO', nap: 'N10D14', observacionTecnico: 'Listo', tipoVisita: '', ...(validacionNap ? { validacionNap } : {}), ...extra });

await check('no se pre-finaliza sin los datos de la caja', () => assertFails(prefinalizar('gerardo-uid', 'v1', null)));
await check('ni sin la nomenclatura', () => assertFails(prefinalizar('gerardo-uid', 'v1', caja('v1'), { nap: '' })));
await check('ni con 3 o 6 fotos', async () => {
  for (const n of [3, 6]) await assertFails(prefinalizar('gerardo-uid', 'v1', caja('v1', { fotos: fotos('v1', n) })));
});
await check('ni con una capacidad distinta de 8 o 16, ni con puertos que no caben', async () => {
  await assertFails(prefinalizar('gerardo-uid', 'v1', caja('v1', { capacidad: 12 })));
  await assertFails(prefinalizar('gerardo-uid', 'v1', caja('v1', { libres: 6 })));
  await assertFails(prefinalizar('gerardo-uid', 'v1', caja('v1', { libres: -1 })));
});
await check('ni sin los puertos ocupados', () => { const { ocupados: _, ...resto } = caja('v1'); return assertFails(prefinalizar('gerardo-uid', 'v1', resto)); });
await check('ni con fotos de otra orden', () => assertFails(prefinalizar('gerardo-uid', 'v1', caja('v1', { fotos: fotos('v2') }))));
await check('otro técnico no la pre-finaliza', () => assertFails(prefinalizar('reinel-uid', 'v1', caja('v1'))));
await check('con todo completo (4 fotos) se pre-finaliza', () => assertSucceeds(prefinalizar('gerardo-uid', 'v1', caja('v1'))));
await check('con 5 fotos y una NAP de 8 también', () => assertSucceeds(prefinalizar('gerardo-uid', 'v2', caja('v2', { capacidad: 8, libres: 0, ocupados: 8, fotos: fotos('v2', 5) }))));
await check('ya pre-finalizada, el técnico no cambia los datos', () => assertFails(orden('gerardo-uid', 'v1').update({ validacionNap: caja('v1', { libres: 4 }) })));
await check('una avería no admite datos de validación', () => assertFails(prefinalizar('gerardo-uid', 'a1', caja('a1'))));
await check('una avería se sigue pre-finalizando sin ellos', () => assertSucceeds(prefinalizar('gerardo-uid', 'a1', null)));

const CORRIDA = Date.now();
const subir = (uid, ruta) => como(uid).storage().ref(ruta).put(new Uint8Array(200), { contentType: 'image/jpeg' }).then((r) => r);
await check('Storage: el técnico sube fotos a su validación pendiente', () => assertSucceeds(subir('gerardo-uid', `ordenes/v3/01-${CORRIDA}.jpg`)));
await check('Storage: no las sube otro técnico', () => assertFails(subir('reinel-uid', `ordenes/v3/02-${CORRIDA}.jpg`)));
await check('Storage: no las sube con la validación ya pre-finalizada', () => assertFails(subir('gerardo-uid', `ordenes/vp/01-${CORRIDA}.jpg`)));
await check('Storage: una avería pendiente no admite fotos', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await base(ctx).collection('tickets').doc('a1').update({ estado: 'PENDIENTE' }); });
  await assertFails(subir('gerardo-uid', `ordenes/a1/01-${CORRIDA}.jpg`));
});

await testEnv.cleanup();
if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
