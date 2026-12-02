// Prueba las reglas de Firestore del cobro de cada orden (cobrosClientes) contra el emulador local (`npm run emulators` en otra terminal). Los documentos se arman con las mismas funciones que
// usa la app (utils/cobrosClientes), así se comprueba que lo que la app escribe es lo que las reglas aceptan. Uso: `node scripts/test-cobros-clientes-reglas.mjs`.
import { cambiosPorPago } from '../src/utils/conciliarCobros.js';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { conSesionReciente } from './sesion-prueba.mjs';
import { armarCarga, armarCobro, armarConfirmacionCambio, armarDevolucionCobro, sincronizarCobro } from '../src/utils/cobrosClientes.js';

const APP_ID = 'default-app-id';
const testEnv = await initializeTestEnvironment({
  projectId: 'seguimientons-f2026-cobros-cliente-test',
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
const cobros = (ctx) => base(ctx).collection('cobrosClientes');

await testEnv.clearFirestore();
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  const b = base(ctx);
  await b.collection('users').doc('admin-uid').set({ role: 'ADMIN', disabled: false, username: 'admin' });
  await b.collection('users').doc('usuario-uid').set({ role: 'USUARIO', disabled: false, username: 'usuario' });
  await b.collection('users').doc('cierra-uid').set({ role: 'TECNICO', puedeCerrar: true, tecnicoAsociado: 'GERARDO MOLERO', disabled: false, username: 'cierra' });
  await b.collection('users').doc('gerardo-uid').set({ role: 'TECNICO', tecnicoAsociado: 'GERARDO MOLERO', disabled: false, username: 'gerardo' });
  await b.collection('users').doc('reinel-uid').set({ role: 'TECNICO', tecnicoAsociado: 'REINEL BRAVO', disabled: false, username: 'reinel' });
  await b.collection('users').doc('admon-uid').set({ role: 'ADMINISTRACION', disabled: false, username: 'admon' });
  await b.collection('users').doc('admon-off-uid').set({ role: 'ADMINISTRACION', disabled: true, username: 'admon-off' });
  await b.collection('users').doc('finanzas-uid').set({ role: 'FINANZAS', disabled: false, username: 'fina' });
  await b.collection('users').doc('almacen-uid').set({ role: 'ALMACEN', disabled: false, username: 'alma' });
});

// Una fecha fija anterior a FECHA_INICIO_PAGO_CLIENTE (10/11/2026): los cobros emitidos desde ese día esperan el pago del técnico y Administración no puede cargarlos hasta que lo registre (ver faltaElPagoDelTecnico). Con la fecha de hoy
// esta prueba dejó de funcionar al pasar ese día; lo del pago del técnico lo prueban test-pagos-cliente-reglas y test-pago-en-orden.
const AHORA = Date.parse('2026-11-05T12:00:00-04:00');
const orden = (id, extra = {}) => ({ id, codigo: id.toUpperCase(), nombre: `Cliente ${id}`, cedula: '12345678', telefono: '0414-1234567', tecnico: 'GERARDO MOLERO', tipoTrabajo: 'AVERÍA', falla: 'LOS', tipoVisita: 'CONECTOR_EXTERNO', estado: 'FINALIZADO', cobroBs: '5.696', cobroTipo: 'VISITA_TECNICA', ...extra });
const instalacion = (id) => orden(id, { tipoTrabajo: 'INSTALACIÓN', tipoVisita: '', cobroBs: '', cobroTipo: '' });
const emitir = (ctx, id, por = 'usuario', o = orden(id)) => cobros(ctx).doc(id).set(armarCobro(o, { por, ahora: AHORA }));
const leer = async (id) => { let d; await testEnv.withSecurityRulesDisabled(async (ctx) => { d = (await cobros(ctx).doc(id).get()).data(); }); return d; };

// --- Emitir ---
await check('la oficina (USUARIO, ADMIN o quien cierra) emite el cobro de una orden finalizada', async () => {
  await assertSucceeds(emitir(como('usuario-uid'), 'c1', 'usuario'));
  await assertSucceeds(emitir(como('admin-uid'), 'c2', 'admin'));
  await assertSucceeds(emitir(como('cierra-uid'), 'c3', 'cierra'));
});
await check('también una instalación, sin monto (lo escribe Administración al cargarlo)', () => assertSucceeds(emitir(como('usuario-uid'), 'i1', 'usuario', instalacion('i1'))));
await check('un técnico sin permiso de cierre, Finanzas, Almacén, quien no inició sesión y Administración no emiten', async () => {
  await assertFails(emitir(como('gerardo-uid'), 'x1', 'gerardo'));
  await assertFails(emitir(como('finanzas-uid'), 'x2', 'fina'));
  await assertFails(emitir(como('almacen-uid'), 'x3', 'alma'));
  await assertFails(emitir(testEnv.unauthenticatedContext(), 'x4', 'nadie'));
  await assertFails(emitir(como('admon-uid'), 'x5', 'admon'));
});
await check('el cobro sale a nombre de quien lo emite, pendiente, sin cargar y con el id de la orden', async () => {
  const ctx = como('usuario-uid');
  const doc = armarCobro(orden('c9'), { por: 'usuario', ahora: AHORA });
  await assertFails(cobros(ctx).doc('c9').set({ ...doc, creadoPor: 'otro' }));
  await assertFails(cobros(ctx).doc('c9').set({ ...doc, estado: 'CARGADO', cargadoPor: 'usuario', cargadoEn: AHORA }));
  await assertFails(cobros(ctx).doc('c9').set({ ...doc, anulado: true }));
  await assertFails(cobros(ctx).doc('otro-id').set(doc));
  await assertFails(cobros(ctx).doc('c9').set({ ...doc, extra: 1 }));
  await assertFails(cobros(ctx).doc('c9').set({ ...doc, monto: -5 }));
  await assertFails(cobros(ctx).doc('c9').set({ ...doc, monto: null, moneda: '' }));
  await assertFails(cobros(ctx).doc('c9').set({ ...doc, moneda: 'EUR' }));
  await assertFails(cobros(ctx).doc('c9').set({ ...doc, historial: [] }));
});

// --- Leer ---
await check('lo leen Administración, el ADMIN, la oficina y Finanzas; no el técnico, Almacén ni un Administración inactivo', async () => {
  await assertSucceeds(cobros(como('admon-uid')).doc('c1').get());
  await assertSucceeds(cobros(como('admin-uid')).get());
  await assertSucceeds(cobros(como('usuario-uid')).doc('c1').get());
  await assertSucceeds(cobros(como('finanzas-uid')).get());
  await assertFails(cobros(como('gerardo-uid')).doc('c1').get());
  await assertFails(cobros(como('almacen-uid')).doc('c1').get());
  await assertFails(cobros(como('admon-off-uid')).doc('c1').get());
  await assertFails(cobros(testEnv.unauthenticatedContext()).doc('c1').get());
});

// --- Administración ---
await check('Administración carga un cobro (quien lo cargó queda a su nombre) y lo devuelve a pendiente', async () => {
  const antes = await leer('c1');
  const { cambios } = armarCarga(antes, {}, { por: 'admon', ahora: AHORA + 1 });
  await assertSucceeds(cobros(como('admon-uid')).doc('c1').update(cambios));
  const { cambios: devuelto } = armarDevolucionCobro(await leer('c1'), { por: 'admon', ahora: AHORA + 2 });
  await assertSucceeds(cobros(como('admon-uid')).doc('c1').update(devuelto));
});
await check('el ADMIN también carga; una instalación se carga con el monto y la moneda que escribe Administración', async () => {
  await assertSucceeds(cobros(como('admin-uid')).doc('c2').update(armarCarga(await leer('c2'), {}, { por: 'admin', ahora: AHORA + 1 }).cambios));
  await assertSucceeds(cobros(como('admon-uid')).doc('i1').update(armarCarga(await leer('i1'), { monto: '45,50', moneda: 'USD' }, { por: 'admon', ahora: AHORA + 1 }).cambios));
});
await check('no firma la carga a nombre de otro, no cambia los datos de la orden y no borra el historial', async () => {
  const antes = await leer('c3');
  const { cambios } = armarCarga(antes, {}, { por: 'admon', ahora: AHORA + 1 });
  const ctx = como('admon-uid');
  await assertFails(cobros(ctx).doc('c3').update({ ...cambios, cargadoPor: 'otro' }));
  await assertFails(cobros(ctx).doc('c3').update({ ...cambios, nombre: 'Otro cliente' }));
  await assertFails(cobros(ctx).doc('c3').update({ ...cambios, tecnico: 'REINEL BRAVO' }));
  await assertFails(cobros(ctx).doc('c3').update({ ...cambios, historial: antes.historial }));
  await assertFails(cobros(ctx).doc('c3').update({ ...cambios, historial: [{ en: 1, por: 'x', detalle: 'otra cosa' }] }));
  await assertFails(cobros(ctx).doc('c3').delete());
});
await check('Administración no puede cargar sin monto un cobro que no lo trae', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => cobros(ctx).doc('i2').set(armarCobro(instalacion('i2'), { por: 'usuario', ahora: AHORA })));
  const { cambios } = armarCarga(await leer('i2'), { monto: '45', moneda: 'USD' }, { por: 'admon', ahora: AHORA + 1 });
  await assertFails(cobros(como('admon-uid')).doc('i2').update({ ...cambios, monto: null, moneda: '' }));
});

// --- Si la orden cambia ---
await check('la oficina actualiza el monto de un cobro pendiente cuando la orden cambia (sin tocar su estado)', async () => {
  const { cambios } = sincronizarCobro(await leer('c1'), orden('c1', { cobroBs: '8.000' }), { por: 'usuario', ahora: AHORA + 3 });
  await assertSucceeds(cobros(como('usuario-uid')).doc('c1').update(cambios));
  await assertFails(cobros(como('usuario-uid')).doc('c1').update({ ...cambios, estado: 'CARGADO' }));
});
await check('cargado, retirado del portal y la orden vuelve a tener cobro: la oficina lo deja como cambio de monto (sin cambiar su estado) y Administración lo confirma', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => cobros(ctx).doc('c-ret').set(armarCobro(orden('c-ret'), { por: 'usuario', ahora: AHORA })));
  await assertSucceeds(cobros(como('admon-uid')).doc('c-ret').update(armarCarga(await leer('c-ret'), {}, { por: 'admon', ahora: AHORA + 1 }).cambios));
  await assertSucceeds(cobros(como('usuario-uid')).doc('c-ret').update(sincronizarCobro(await leer('c-ret'), orden('c-ret', { cobroTipo: 'EXONERADO', cobroBs: null }), { por: 'usuario', ahora: AHORA + 2 }).cambios));
  await assertSucceeds(cobros(como('admon-uid')).doc('c-ret').update(armarConfirmacionCambio(await leer('c-ret'), { por: 'admon', ahora: AHORA + 3 }).cambios));
  const reactivar = sincronizarCobro(await leer('c-ret'), orden('c-ret', { cobroBs: '8.000' }), { por: 'usuario', ahora: AHORA + 4 });
  await assertSucceeds(cobros(como('usuario-uid')).doc('c-ret').update(reactivar.cambios));
  // Cambiarle el estado a un cobro sigue siendo cosa de Administración.
  await assertFails(cobros(como('usuario-uid')).doc('c-ret').update({ ...reactivar.cambios, estado: 'PENDIENTE' }));
  await assertSucceeds(cobros(como('admon-uid')).doc('c-ret').update(armarConfirmacionCambio(await leer('c-ret'), { por: 'admon', ahora: AHORA + 5 }).cambios));
  const final = await leer('c-ret');
  if (final.estado !== 'CARGADO' || final.anulado !== false || final.monto !== 8000) throw new Error('el cobro no quedó cargado con el monto nuevo');
});
await check('si ya estaba cargado, la oficina deja la alerta de cambio de monto y Administración la confirma', async () => {
  await assertSucceeds(cobros(como('admon-uid')).doc('c1').update(armarCarga(await leer('c1'), {}, { por: 'admon', ahora: AHORA + 4 }).cambios));
  const { cambios } = sincronizarCobro(await leer('c1'), orden('c1', { cobroBs: '9.000' }), { por: 'usuario', ahora: AHORA + 5 });
  await assertSucceeds(cobros(como('usuario-uid')).doc('c1').update(cambios));
  await assertSucceeds(cobros(como('admon-uid')).doc('c1').update(armarConfirmacionCambio(await leer('c1'), { por: 'admon', ahora: AHORA + 6 }).cambios));
});
await check('la oficina retira un cobro pendiente si la orden se cancela; un técnico no toca nada', async () => {
  const { cambios } = sincronizarCobro(await leer('c3'), orden('c3', { estado: 'CANCELADO' }), { por: 'usuario', ahora: AHORA + 3 });
  await assertFails(cobros(como('gerardo-uid')).doc('c3').update(cambios));
  await assertSucceeds(cobros(como('usuario-uid')).doc('c3').update(cambios));
});
await check('Finanzas y Almacén no escriben ningún cobro', async () => {
  const { cambios } = armarCarga(await leer('i2'), { monto: '45', moneda: 'USD' }, { por: 'fina', ahora: AHORA + 1 });
  await assertFails(cobros(como('finanzas-uid')).doc('i2').update(cambios));
  await assertFails(cobros(como('almacen-uid')).doc('i2').update(cambios));
});

// --- El pago que registró el técnico ---
// El técnico registra el pago del cliente (ver test-pagos-cliente-reglas.mjs) y deja una copia resumida en su orden y en el cobro, para que Administración y Finanzas la vean junto al cobro. Solo ese campo, una
// sola vez y solo en el cobro de su orden; solo el ADMIN la corrige.
const PAGO = {
  tipo: 'PAGO', pago: { moneda: 'USD', forma: 'Zelle', monto: 20, banco: 'Bank of America', titular: 'Juan Pérez', cuentaEmpresa: 'Zelle · empresa', referencia: 'Z1', pagadoEn: AHORA },
  nota: 'Pagó en efectivo', compartidoCon: null, monedaDistinta: false, diferencia: false, registradoPor: 'gerardo', registradoEn: AHORA,
};
const copiar = (ctx, id, pagoCliente = PAGO) => cobros(ctx).doc(id).update({ pagoCliente });
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  for (const id of ['n1', 'n5', 'n6']) await cobros(ctx).doc(id).set(armarCobro(orden(id), { por: 'usuario', ahora: AHORA }));
  await cobros(ctx).doc('n2').set(armarCobro(orden('n2', { tecnico: 'REINEL BRAVO' }), { por: 'usuario', ahora: AHORA }));
});
await check('el técnico de la orden copia al cobro el pago que registró, una vez, a su nombre', async () => {
  await assertSucceeds(copiar(como('gerardo-uid'), 'n1'));
  if ((await leer('n1')).pagoCliente?.pago?.referencia !== 'Z1') throw new Error('el pago no quedó en el cobro');
});
await check('una vez copiado, el técnico no lo cambia ni lo quita (solo el ADMIN lo corrige)', async () => {
  await assertFails(copiar(como('gerardo-uid'), 'n1', { ...PAGO, nota: 'Otra nota' }));
  await assertFails(copiar(como('gerardo-uid'), 'n1', null));
});
await check('copia también "paga después" y "pagó junto con otra orden"', async () => {
  const despues = { tipo: 'DESPUES', pago: null, nota: 'Paga el viernes', compartidoCon: null, monedaDistinta: false, diferencia: false, registradoPor: 'gerardo', registradoEn: AHORA };
  await assertSucceeds(copiar(como('gerardo-uid'), 'n5', despues));
  await assertSucceeds(copiar(como('gerardo-uid'), 'n6', { ...despues, tipo: 'JUNTO', nota: 'Pagó junto con AO3.', compartidoCon: { id: 'T0', codigo: 'AO3' } }));
});
await check('no lo escribe en el cobro de otro técnico, ni Finanzas, Almacén, Administración o alguien sin sesión', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => cobros(ctx).doc('n7').set(armarCobro(orden('n7'), { por: 'usuario', ahora: AHORA })));
  await assertFails(copiar(como('gerardo-uid'), 'n2'));
  await assertFails(copiar(como('reinel-uid'), 'n7'));
  await assertFails(copiar(como('finanzas-uid'), 'n7'));
  await assertFails(copiar(como('almacen-uid'), 'n7'));
  await assertFails(copiar(como('admon-uid'), 'n7'));
  await assertFails(copiar(testEnv.unauthenticatedContext(), 'n7'));
});
await check('el técnico solo toca ese campo: ni el monto, ni el estado, ni los datos de la orden', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => cobros(ctx).doc('n8').set(armarCobro(orden('n8'), { por: 'usuario', ahora: AHORA })));
  const ctx = como('gerardo-uid');
  await assertFails(cobros(ctx).doc('n8').update({ pagoCliente: PAGO, monto: 1 }));
  await assertFails(cobros(ctx).doc('n8').update({ pagoCliente: PAGO, estado: 'CARGADO' }));
  await assertFails(cobros(ctx).doc('n8').update({ pagoCliente: PAGO, anulado: true }));
  await assertFails(cobros(ctx).doc('n8').update({ pagoCliente: PAGO, tecnico: 'REINEL BRAVO' }));
  await assertFails(cobros(ctx).doc('n8').update({ estado: 'CARGADO' }));
});
await check('el pago debe ser válido y a nombre de quien lo copia', async () => {
  const ctx = como('gerardo-uid');
  const intento = (extra) => copiar(ctx, 'n8', { ...PAGO, ...extra });
  await assertFails(intento({ registradoPor: 'otro' }));
  await assertFails(intento({ tipo: 'OTRO' }));
  await assertFails(intento({ tipo: 'DESPUES' }));
  await assertFails(intento({ nota: 'x'.repeat(301) }));
  await assertFails(intento({ extra: 'no va' }));
  await assertFails(intento({ pago: { ...PAGO.pago, monto: 0 } }));
  await assertFails(intento({ pago: { ...PAGO.pago, moneda: 'EUR' } }));
  await assertFails(intento({ pago: { ...PAGO.pago, forma: 'Cheque' } }));
  await assertFails(copiar(ctx, 'n8', 'Pagó en efectivo'));
  await assertSucceeds(intento({}));
});
await check('el ADMIN y Administración corrigen el pago del cobro con una entrada en el historial; la oficina y el técnico no', async () => {
  const antes = await leer('n1');
  const corregido = { ...PAGO, pago: { ...PAGO.pago, referencia: 'Z2' }, corregidoPor: 'admin', corregidoEn: AHORA + 5 };
  const cambios = { pagoCliente: corregido, actualizadoEn: AHORA + 5, historial: [...antes.historial, { en: AHORA + 5, por: 'admin', detalle: 'Pago del cliente corregido: Zelle · Z2 | Era otra referencia' }] };
  await assertFails(cobros(como('usuario-uid')).doc('n1').update(cambios));
  await assertFails(cobros(como('gerardo-uid')).doc('n1').update(cambios));
  await assertFails(cobros(como('admon-off-uid')).doc('n1').update(cambios));
  await assertFails(cobros(como('admin-uid')).doc('n1').update({ pagoCliente: corregido, actualizadoEn: AHORA + 5 }));
  await assertFails(cobros(como('admin-uid')).doc('n1').update({ ...cambios, monto: 1 }));
  await assertFails(cobros(como('admon-uid')).doc('n1').update({ pagoCliente: corregido, actualizadoEn: AHORA + 5 }));
  await assertFails(cobros(como('admon-uid')).doc('n1').update({ ...cambios, monto: 1 }));
  await assertSucceeds(cobros(como('admin-uid')).doc('n1').update(cambios));
  if ((await leer('n1')).pagoCliente.pago.referencia !== 'Z2') throw new Error('la corrección no quedó');
  // Administración también: otra entrada de historial sobre lo que ya quedó (la referencia sigue siendo Z2).
  const despues = await leer('n1');
  const deAdmon = { pagoCliente: { ...corregido, corregidoPor: 'admon', corregidoEn: AHORA + 6 }, actualizadoEn: AHORA + 6, historial: [...despues.historial, { en: AHORA + 6, por: 'admon', detalle: 'Pago del cliente corregido: Zelle · Z2 | Nota de Administración' }] };
  await assertSucceeds(cobros(como('admon-uid')).doc('n1').update(deAdmon));
  if ((await leer('n1')).pagoCliente.corregidoPor !== 'admon') throw new Error('la corrección de Administración no quedó');
});
await check('con el pago puesto, Administración carga y devuelve el cobro y la oficina lo sigue: el pago no estorba', async () => {
  await assertSucceeds(cobros(como('admon-uid')).doc('n1').update(armarCarga(await leer('n1'), {}, { por: 'admon', ahora: AHORA + 10 }).cambios));
  await assertSucceeds(cobros(como('admon-uid')).doc('n1').update(armarDevolucionCobro(await leer('n1'), { por: 'admon', ahora: AHORA + 11 }).cambios));
  const { cambios } = sincronizarCobro(await leer('n1'), orden('n1', { cobroBs: '8.000' }), { por: 'usuario', ahora: AHORA + 12 });
  await assertSucceeds(cobros(como('usuario-uid')).doc('n1').update(cambios));
  if ((await leer('n1')).pagoCliente?.pago?.referencia !== 'Z2') throw new Error('el pago se perdió');
});
await check('la oficina emite el cobro ya con el pago si la orden lo traía (una instalación lo registra al pre-finalizar); uno que no es válido no pasa', async () => {
  await assertSucceeds(emitir(como('usuario-uid'), 'n3', 'usuario', orden('n3', { pagoCliente: PAGO })));
  const doc = armarCobro(orden('n4'), { por: 'usuario', ahora: AHORA });
  await assertFails(cobros(como('usuario-uid')).doc('n4').set({ ...doc, pagoCliente: { ...PAGO, nota: 'x'.repeat(301) } }));
  await assertFails(cobros(como('usuario-uid')).doc('n4').set({ ...doc, pagoCliente: 5 }));
  await assertFails(cobros(como('usuario-uid')).doc('n4').set({ ...doc, pagoCliente: { ...PAGO, tipo: 'OTRO' } }));
});

// --- La red de seguridad de Administración (utils/conciliarCobros) ---
const guardado = (extra = {}) => ({ pago: { ...PAGO.pago }, nota: PAGO.nota, compartidoCon: null, monedaDistinta: false, diferencia: false, registradoPor: 'gerardo', registradoEn: AHORA, ...extra });
const sembrar = (coleccion, id, datos) => testEnv.withSecurityRulesDisabled(async (ctx) => base(ctx).collection(coleccion).doc(id).set(datos));
// La corrección también deja la copia del pago y su entrada de historial en la orden (corregirPagoCliente): ADMINISTRACION solo puede escribir esos dos campos, y el historial solo crece.
await check('Administración deja la copia del pago corregido en la orden (solo pagoCliente e historialEdiciones, y el historial solo crece); no edita nada más', async () => {
  await sembrar('tickets', 'corr1', orden('corr1', { estado: 'FINALIZADO', historialEdiciones: [{ en: 1, por: 'admin' }] }));
  const orden1 = (ctx) => base(ctx).collection('tickets').doc('corr1');
  const copia = { pagoCliente: PAGO, historialEdiciones: [{ en: 1, por: 'admin' }, { en: AHORA + 7, por: 'admon' }] };
  await assertFails(orden1(como('admon-off-uid')).update(copia));
  await assertFails(orden1(como('admon-uid')).update({ ...copia, observacion: 'cambio' }));
  await assertFails(orden1(como('admon-uid')).update({ ...copia, estado: 'CANCELADO' }));
  await assertFails(orden1(como('admon-uid')).update({ ...copia, historialEdiciones: [] }));
  await assertFails(orden1(como('admon-uid')).update({ ...copia, pagoCliente: 5 }));
  await assertSucceeds(orden1(como('admon-uid')).update(copia));
});
for (const id of ['r1', 'r2', 'r3']) await sembrar('cobrosClientes', id, armarCobro(orden(id), { por: 'usuario', ahora: AHORA }));
await sembrar('pagosOrdenes', 'r1', guardado());
await sembrar('pagosOrdenes', 'r3', guardado({ pago: null, nota: 'Paga el viernes' }));
await check('Administración copia el pago que no llegó al cobro, con su entrada en el historial (también un "paga después")', async () => {
  for (const id of ['r1', 'r3']) {
    const doc = (await (async () => { let d; await testEnv.withSecurityRulesDisabled(async (ctx) => { d = (await base(ctx).collection('pagosOrdenes').doc(id).get()).data(); }); return d; })());
    await assertSucceeds(cobros(como('admon-uid')).doc(id).update(cambiosPorPago(await leer(id), doc, { por: 'admon', ahora: AHORA + 20 })));
  }
  if ((await leer('r1')).pagoCliente?.pago?.referencia !== 'Z1') throw new Error('el pago no quedó en el cobro');
});
// Desde el 2026-12-02 Administración también corrige el pago (ver "el ADMIN y Administración corrigen el pago"): la regla de la copia ya no es el único camino. Lo que sigue sin poder: tocar otros campos del cobro,
// quitar o saltarse la entrada del historial, ni Finanzas ni nadie más.
await check('Administración copia el pago guardado y también puede corregir uno ya puesto, pero solo ese campo y con su entrada de historial; Finanzas no', async () => {
  const cambios = cambiosPorPago(await leer('r2'), guardado(), { por: 'admon', ahora: AHORA + 20 });
  const ctx = como('admon-uid');
  await sembrar('pagosOrdenes', 'r2', guardado());
  await assertFails(cobros(ctx).doc('r2').update({ ...cambios, monto: 1 }));
  await assertFails(cobros(ctx).doc('r2').update({ pagoCliente: cambios.pagoCliente, actualizadoEn: AHORA + 20 }));
  await assertFails(cobros(ctx).doc('r2').update({ ...cambios, pagoCliente: { ...cambios.pagoCliente, tipo: 'OTRO' } }));
  await assertFails(cobros(como('finanzas-uid')).doc('r2').update(cambios));
  await assertSucceeds(cobros(ctx).doc('r2').update(cambios));
  const otro = await leer('r1');
  await assertFails(cobros(ctx).doc('r1').update({ pagoCliente: { ...otro.pagoCliente, nota: 'Otra' }, actualizadoEn: AHORA + 30 }));
  await assertFails(cobros(ctx).doc('r1').update({ pagoCliente: { ...otro.pagoCliente, nota: 'Otra' }, actualizadoEn: AHORA + 30, historial: [...otro.historial, { en: AHORA + 30, por: 'admon', detalle: 'x' }], monto: 1 }));
  await assertSucceeds(cobros(ctx).doc('r1').update({ pagoCliente: { ...otro.pagoCliente, nota: 'Otra' }, actualizadoEn: AHORA + 30, historial: [...otro.historial, { en: AHORA + 30, por: 'admon', detalle: 'x' }] }));
});
await check('también copia un pago mixto de cuatro partes (cabe en el tope de expresiones)', async () => {
  await sembrar('cobrosClientes', 'r4', armarCobro(orden('r4'), { por: 'usuario', ahora: AHORA }));
  const partes = [1, 2, 3, 4].map((n) => ({ ...PAGO.pago, referencia: `M${n}`, monto: 5, comprobante: `c${n}.jpg` }));
  const mixto = guardado({ pago: partes[0], pagos: partes });
  await sembrar('pagosOrdenes', 'r4', mixto);
  await assertSucceeds(cobros(como('admon-uid')).doc('r4').update(cambiosPorPago(await leer('r4'), mixto, { por: 'admon', ahora: AHORA + 20 })));
});
await check('Administración crea el cobro que falta de una orden finalizada, y solo de esa y a nombre de su técnico', async () => {
  const ctx = como('admon-uid');
  const falta = armarCobro(orden('f1'), { por: 'admon', ahora: AHORA + 20 });
  await assertFails(cobros(ctx).doc('f1').set(falta));
  await sembrar('tickets', 'f1', orden('f1', { estado: 'PENDIENTE' }));
  await assertFails(cobros(ctx).doc('f1').set(falta));
  await sembrar('tickets', 'f1', orden('f1', { estado: 'FINALIZADO' }));
  await assertFails(cobros(ctx).doc('f1').set({ ...falta, tecnico: 'REINEL BRAVO' }));
  await assertFails(cobros(ctx).doc('f1').set({ ...falta, creadoPor: 'otro' }));
  await assertFails(cobros(como('finanzas-uid')).doc('f1').set({ ...falta, creadoPor: 'fina' }));
  await assertSucceeds(cobros(ctx).doc('f1').set(falta));
});
await check('Administración aplica lo que pide la orden: retira un pendiente, actualiza el monto y la nota de una instalación', async () => {
  await sembrar('cobrosClientes', 'o1', armarCobro(orden('o1'), { por: 'usuario', ahora: AHORA }));
  await assertSucceeds(cobros(como('admon-uid')).doc('o1').update(sincronizarCobro(await leer('o1'), orden('o1', { estado: 'CANCELADO' }), { por: 'admon', ahora: AHORA + 20 }).cambios));
  await sembrar('cobrosClientes', 'o2', armarCobro(instalacion('o2'), { por: 'usuario', ahora: AHORA }));
  const nueva = { ...instalacion('o2'), costoInstalacion: 45, costoMoneda: 'USD', costoNota: 'Incluye un MR' };
  const { cambios: conNota } = sincronizarCobro(await leer('o2'), nueva, { por: 'admon', ahora: AHORA + 20 });
  await sembrar('tickets', 'o2', nueva);
  // La nota solo puede quedar igual a la de la orden.
  await assertFails(cobros(como('admon-uid')).doc('o2').update({ ...conNota, costoNota: 'Inventada' }));
  await assertSucceeds(cobros(como('admon-uid')).doc('o2').update(sincronizarCobro(await leer('o2'), nueva, { por: 'admon', ahora: AHORA + 20 }).cambios));
});

await testEnv.cleanup();
if (failures > 0) { console.log(`\n${failures} prueba(s) fallaron.`); process.exit(1); }
console.log('\nTodas las pruebas pasaron.');
