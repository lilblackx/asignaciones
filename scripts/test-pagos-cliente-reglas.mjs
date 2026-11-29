// Prueba las reglas de Firestore de los pagos que los clientes hacen por las órdenes (pagosOrdenes, referenciasPago) y del rol ADMINISTRACION, contra el
// emulador local (`npm run emulators` en otra terminal). Los documentos se arman con las mismas funciones que usa la app (utils/pagoCliente), así se
// comprueba que lo que la app escribe es lo que las reglas aceptan. Uso: `node scripts/test-pagos-cliente-reglas.mjs`.
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { conSesionReciente } from './sesion-prueba.mjs';
import { armarCobro } from '../src/utils/cobrosClientes.js';
import { resumenDePago } from '../src/utils/pagoEnOrden.js';
import { armarConciliacion, armarCorreccion, armarCorreccionAdmin, armarDevolucion, armarPagoPendiente, armarPagoRegistrado, armarSinCobrar, claveReferencia, clavesDePago, parsePagoCliente as parseSinComprobante } from '../src/utils/pagoCliente.js';

// Como lo escribe el técnico: cada parte que no es en efectivo lleva su comprobante.
const conComprobante = (parte, i = 0) => (parte.forma === 'Efectivo' || 'comprobante' in parte ? parte : { ...parte, comprobante: `p${i + 1}-abc123.jpg` });
const parsePagoCliente = (entrada, opciones) => parseSinComprobante(entrada.pagos ? { ...entrada, pagos: entrada.pagos.map(conComprobante) } : conComprobante(entrada), opciones);

const APP_ID = 'default-app-id';
const testEnv = await initializeTestEnvironment({
  projectId: 'seguimientons-f2026-pagos-cliente-test',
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
const pagos = (ctx) => base(ctx).collection('pagosOrdenes');
const refs = (ctx) => base(ctx).collection('referenciasPago');

await testEnv.clearFirestore();
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  const b = base(ctx);
  await b.collection('users').doc('admin-uid').set({ role: 'ADMIN', disabled: false, username: 'admin' });
  await b.collection('users').doc('usuario-uid').set({ role: 'USUARIO', disabled: false, username: 'usuario' });
  await b.collection('users').doc('gerardo-uid').set({ role: 'TECNICO', tecnicoAsociado: 'GERARDO MOLERO', disabled: false, username: 'gerardo' });
  await b.collection('users').doc('reinel-uid').set({ role: 'TECNICO', tecnicoAsociado: 'REINEL BRAVO', disabled: false, username: 'reinel' });
  await b.collection('users').doc('admon-uid').set({ role: 'ADMINISTRACION', disabled: false, username: 'admon' });
  await b.collection('users').doc('admon-off-uid').set({ role: 'ADMINISTRACION', disabled: true, username: 'admon-off' });
  await b.collection('users').doc('finanzas-uid').set({ role: 'FINANZAS', disabled: false, username: 'fina' });
  await b.collection('users').doc('almacen-uid').set({ role: 'ALMACEN', disabled: false, username: 'alma' });
  const orden = (id, extra) => b.collection('tickets').doc(id).set({ codigo: id.toUpperCase(), nombre: `Cliente ${id}`, cedula: '12345678', tipoTrabajo: 'AVERÍA', falla: 'LOS', cobroBs: '5.696', cobroTipo: 'VISITA_TECNICA', ...extra });
  await orden('g1', { tecnico: 'GERARDO MOLERO', estado: 'FINALIZADO' });
  await orden('g2', { tecnico: 'GERARDO MOLERO', estado: 'PRE-FINALIZADO' });
  await orden('g3', { tecnico: 'GERARDO MOLERO', estado: 'PENDIENTE' });
  await orden('g4', { tecnico: 'GERARDO MOLERO', estado: 'FINALIZADO' });
  await orden('g5', { tecnico: 'GERARDO MOLERO', estado: 'FINALIZADO' });
  await orden('g6', { tecnico: 'GERARDO MOLERO', estado: 'FINALIZADO' });
  await orden('g7', { tecnico: 'GERARDO MOLERO', estado: 'FINALIZADO' });
  await orden('g8', { tecnico: 'GERARDO MOLERO', estado: 'FINALIZADO' });
  await orden('g9', { tecnico: 'GERARDO MOLERO', estado: 'FINALIZADO' });
  await orden('r1', { tecnico: 'REINEL BRAVO', estado: 'FINALIZADO' });
  await orden('r2', { tecnico: 'REINEL BRAVO', estado: 'FINALIZADO' });
  await b.collection('technicians').doc('tec-1').set({ name: 'GERARDO MOLERO', activo: true });
  await b.collection('reports').doc('rep-1').set({ tipoReporte: 'CIERRE', createdAt: 1, ticketsDetalle: [] });
  await b.collection('config').doc('formasPago').set({ formas: [] });
});

const AHORA = Date.now();
const valor = (extra = {}) => parsePagoCliente({ moneda: 'BS', forma: 'Pago móvil', monto: '5696', banco: 'Banesco', cuentaEmpresa: '', referencia: '123456', fecha: '2026-10-28', hora: '10:00', nota: '', ...extra }, { ahora: Date.parse('2026-10-28T15:00:00-04:00') }).valor;
const ordenDe = (id, tecnico = 'GERARDO MOLERO', estado = 'FINALIZADO') => ({ id, codigo: id.toUpperCase(), nombre: `Cliente ${id}`, cedula: '12345678', telefono: '0414-1234567', tipoTrabajo: 'AVERÍA', falla: 'LOS', tipoVisita: '', tecnico, estado, cobroBs: '5.696', cobroTipo: 'VISITA_TECNICA' });
const registro = (id, { por = 'gerardo', tecnico = 'GERARDO MOLERO', extra, estado } = {}) => armarPagoRegistrado(ordenDe(id, tecnico, estado), valor(extra), { por, ahora: AHORA });
const pendiente = (id, { por = 'gerardo', tecnico = 'GERARDO MOLERO', nota = 'Paga el viernes', compartidoCon = null } = {}) => armarPagoPendiente(ordenDe(id, tecnico), { nota, compartidoCon }, { por, ahora: AHORA });
const reserva = (doc, por = 'gerardo') => ({ ticketId: doc.ticketId, codigo: doc.codigo, por, en: AHORA });
// El técnico registra: el pago y la reserva de su referencia, en un solo lote.
async function registrar(ctx, doc, { reservar = true, por } = {}) {
  const lote = ctx.firestore().batch();
  lote.set(pagos(ctx).doc(doc.ticketId), doc);
  if (reservar && doc.referenciaClave) lote.set(refs(ctx).doc(doc.referenciaClave), reserva(doc, por || doc.registradoPor));
  await lote.commit();
}

// --- El técnico registra el pago de su orden ---
await check('el técnico registra el pago de su orden finalizada: el pago y la reserva de su referencia en un solo lote', () => assertSucceeds(registrar(como('gerardo-uid'), registro('g1'))));
await check('también el de una orden pre-finalizada (conector interno: el cobro sale al pre-finalizar)', () => assertSucceeds(registrar(como('gerardo-uid'), registro('g2', { extra: { referencia: '222222' } }))));
await check('en efectivo no hay referencia ni reserva', () => assertSucceeds(registrar(como('gerardo-uid'), registro('g4', { extra: { forma: 'Efectivo', referencia: '', banco: '' } }))));
await check('el cliente que paga en taquilla con punto de venta: se guarda con su referencia (sin banco) y reserva esa referencia', () => assertSucceeds(registrar(como('gerardo-uid'), registro('g9', { extra: { forma: 'Punto de venta', banco: '', referencia: '004512' } }))));
await check('sin reservar la referencia, no se guarda', () => assertFails(registrar(como('gerardo-uid'), registro('g5', { extra: { referencia: '555555' } }), { reservar: false })));
await check('otro técnico no puede repetir la misma referencia (misma forma y banco) en su orden', () => assertFails(registrar(como('reinel-uid'), registro('r1', { por: 'reinel', tecnico: 'REINEL BRAVO' }))));
await check('con otro banco el mismo número sí es otra referencia', () => assertSucceeds(registrar(como('reinel-uid'), registro('r1', { por: 'reinel', tecnico: 'REINEL BRAVO', extra: { banco: 'Mercantil' } }))));
await check('dos técnicos a la vez con la misma referencia: solo uno guarda (el segundo ya la encuentra reservada)', async () => {
  const a = registro('g6', { extra: { referencia: '999001' } });
  const b = registro('r2', { por: 'reinel', tecnico: 'REINEL BRAVO', extra: { referencia: '999001' } });
  await assertSucceeds(registrar(como('gerardo-uid'), a));
  await assertFails(registrar(como('reinel-uid'), b));
});
await check('no registra el pago de la orden de otro técnico', () => assertFails(registrar(como('gerardo-uid'), registro('r2', { por: 'gerardo', tecnico: 'GERARDO MOLERO', extra: { referencia: '777777' } }))));
await check('ni el de una orden que aún está pendiente', () => assertFails(registrar(como('gerardo-uid'), registro('g3', { extra: { referencia: '333333' } }))));
await check('ni a nombre de otro técnico', () => assertFails(registrar(como('gerardo-uid'), { ...registro('g7', { extra: { referencia: '888888' } }), tecnico: 'REINEL BRAVO' })));
await check('ni firmando como otro usuario', () => assertFails(registrar(como('gerardo-uid'), registro('g7', { por: 'reinel', extra: { referencia: '888888' } }))));
await check('no se crea ya conciliado ni con nota de Administración', async () => {
  const ctx = como('gerardo-uid');
  const doc = registro('g7', { extra: { referencia: '888888' } });
  await assertFails(registrar(ctx, { ...doc, estado: 'CONCILIADO' }));
  await assertFails(registrar(ctx, { ...doc, notaAdministracion: 'ya está' }));
  await assertFails(registrar(ctx, { ...doc, conciliadoPor: 'admon', conciliadoEn: AHORA }));
});
await check('el titular de Zelle se guarda en el pago, con tope de largo', async () => {
  const ctx = como('gerardo-uid');
  const doc = registro('g8', { extra: { moneda: 'USD', forma: 'Zelle', banco: 'Chase', titular: 'Juan Pérez', monto: '30', referencia: 'ZL-9001' } });
  await assertFails(registrar(ctx, { ...doc, pago: { ...doc.pago, titular: 'x'.repeat(81) } }));
  await assertSucceeds(registrar(ctx, doc));
});
await check('un monto cero, una forma inventada o un campo de más se rechazan', async () => {
  const ctx = como('gerardo-uid');
  const doc = registro('g7', { extra: { referencia: '888888' } });
  await assertFails(registrar(ctx, { ...doc, pago: { ...doc.pago, monto: 0 } }));
  await assertFails(registrar(ctx, { ...doc, pago: { ...doc.pago, forma: 'Cheque' } }));
  await assertFails(registrar(ctx, { ...doc, extra: 1 }));
});

// --- El ADMIN registra el pago a nombre del técnico (Revisión: la orden espera el pago y el técnico no lo registra) ---
const porOficina = (id, { por = 'admin', tecnico = 'GERARDO MOLERO', extra, marcado = true } = {}) => {
  const doc = armarPagoRegistrado(ordenDe(id, tecnico), valor(extra), { por, ahora: AHORA, aNombreDelTecnico: marcado });
  if (!marcado) delete doc.aNombreDelTecnico;
  return doc;
};
await check('el ADMIN registra el pago a nombre del técnico: el pago marcado y la reserva de su referencia, en un solo lote', () => assertSucceeds(registrar(como('admin-uid'), porOficina('of1', { extra: { referencia: '770077' } }))));
await check('también "paga después" por la oficina, con su nota', () => assertSucceeds(registrar(como('admin-uid'), armarPagoPendiente(ordenDe('of2'), { nota: 'El técnico no está' }, { por: 'admin', ahora: AHORA, aNombreDelTecnico: true }))));
await check('el ADMIN lo registra aunque la orden ya no esté entre las vivas (archivada en un Cierre)', () => assertSucceeds(registrar(como('admin-uid'), porOficina('archivada1', { extra: { referencia: '880088' } }))));
await check('el ADMIN no lo registra sin la marca de "a nombre del técnico"', () => assertFails(registrar(como('admin-uid'), porOficina('of3', { marcado: false, extra: { referencia: '990099' } }))));
await check('el ADMIN no lo registra a nombre de otro usuario', () => assertFails(registrar(como('admin-uid'), porOficina('of4', { por: 'gerardo', extra: { referencia: '990100' } }))));
await check('el técnico no puede ponerle la marca de la oficina a su pago', () => assertFails(registrar(como('gerardo-uid'), porOficina('of5', { por: 'gerardo', extra: { referencia: '660066' } }))));
await check('el USUARIO (oficina) no registra pagos por el técnico: solo el ADMIN', () => assertFails(registrar(como('usuario-uid'), porOficina('of6', { por: 'usuario', extra: { referencia: '660067' } }))));

// --- "El cliente paga después" ---
await check('el técnico dice que el cliente paga después: queda pendiente de cobro, con nota', () => assertSucceeds(registrar(como('gerardo-uid'), pendiente('g7'))));
await check('sin nota no se guarda', () => assertFails(registrar(como('reinel-uid'), pendiente('r2', { por: 'reinel', tecnico: 'REINEL BRAVO', nota: '' }))));
await check('"pagó junto con otra orden": pendiente con la otra orden, sin reserva', () => assertSucceeds(registrar(como('reinel-uid'), pendiente('r2', { por: 'reinel', tecnico: 'REINEL BRAVO', nota: 'Pagó junto con G1 (misma referencia 123456).', compartidoCon: { id: 'g1', codigo: 'G1' } }))));

// --- El técnico no edita ni borra lo registrado ---
await check('el técnico no edita su pago', () => assertFails(pagos(como('gerardo-uid')).doc('g1').update({ nota: 'cambio' })));
await check('ni lo borra', () => assertFails(pagos(como('gerardo-uid')).doc('g1').delete()));
await check('ni completa su pendiente después (ahora lo cobra Administración)', () => assertFails(pagos(como('gerardo-uid')).doc('g7').update({ estado: 'POR_CONCILIAR' })));
await check('lo vuelve a crear: es otro documento y las reglas lo tratan como edición, que no puede', () => assertFails(registrar(como('gerardo-uid'), registro('g1', { extra: { referencia: '111222' } }))));

// --- Quién lee ---
await check('el técnico lee solo lo suyo (consulta por su nombre)', async () => {
  await assertSucceeds(pagos(como('gerardo-uid')).where('tecnico', '==', 'GERARDO MOLERO').get());
  await assertFails(pagos(como('gerardo-uid')).where('tecnico', '==', 'REINEL BRAVO').get());
  await assertFails(pagos(como('gerardo-uid')).get());
});
await check('ADMINISTRACION, ADMIN y la oficina leen todos los pagos', async () => {
  await assertSucceeds(pagos(como('admon-uid')).get());
  await assertSucceeds(pagos(como('admin-uid')).get());
  await assertSucceeds(pagos(como('usuario-uid')).get());
});
await check('FINANZAS, ALMACEN, un ADMINISTRACION inactivo y quien no inició sesión no los leen', async () => {
  await assertFails(pagos(como('finanzas-uid')).get());
  await assertFails(pagos(como('almacen-uid')).get());
  await assertFails(pagos(como('admon-off-uid')).get());
  await assertFails(pagos(testEnv.unauthenticatedContext()).get());
});
await check('el técnico consulta una referencia por su id (para decir en qué orden está), nunca la lista', async () => {
  await assertSucceeds(refs(como('reinel-uid')).doc(registro('g1').referenciaClave).get());
  await assertFails(refs(como('reinel-uid')).get());
  await assertSucceeds(refs(como('admon-uid')).get());
});

// --- Administración concilia ---
const actual = async (id) => (await testEnv.withSecurityRulesDisabled(async (ctx) => { actual.ultimo = (await pagos(ctx).doc(id).get()).data(); }), actual.ultimo);
await check('ADMINISTRACION concilia un pago registrado: queda conciliado, con quién y cuándo', async () => {
  const antes = await actual('g1');
  const { cambios } = armarConciliacion(antes, {}, { por: 'admon', ahora: AHORA + 1 });
  await assertSucceeds(pagos(como('admon-uid')).doc('g1').update(cambios));
});
await check('ADMINISTRACION cobra un pendiente: registra los datos y queda conciliado (la referencia se reserva en el mismo lote)', async () => {
  const antes = await actual('g7');
  const { cambios } = armarConciliacion(antes, { valor: valor({ referencia: '424242' }) }, { por: 'admon', ahora: AHORA + 2 });
  const ctx = como('admon-uid');
  const lote = ctx.firestore().batch();
  lote.update(pagos(ctx).doc('g7'), cambios);
  lote.set(refs(ctx).doc(cambios.referenciaClave), { ticketId: 'g7', codigo: 'G7', por: 'admon', en: AHORA });
  await assertSucceeds(lote.commit());
});
await check('ADMINISTRACION puede repetir una referencia (con nota): un solo pago para dos órdenes', async () => {
  const antes = await actual('r2');
  const { cambios } = armarConciliacion(antes, { valor: valor({ referencia: '123456' }), nota: 'Un solo pago para G1 y R2', repiteReferencia: true }, { por: 'admon', ahora: AHORA + 3 });
  await assertSucceeds(pagos(como('admon-uid')).doc('r2').update(cambios));
});
await check('el ADMIN también concilia', async () => {
  const antes = await actual('g2');
  const { cambios } = armarConciliacion(antes, {}, { por: 'admin', ahora: AHORA + 4 });
  await assertSucceeds(pagos(como('admin-uid')).doc('g2').update(cambios));
});
await check('"sin cobrar" y corregir también se escriben, dejando el historial', async () => {
  const antes = await actual('g4');
  const sin = armarSinCobrar(antes, { nota: 'El cliente se mudó' }, { por: 'admon', ahora: AHORA + 5 });
  await assertSucceeds(pagos(como('admon-uid')).doc('g4').update(sin.cambios));
  const corr = armarCorreccion(await actual('g6'), { valor: valor({ referencia: '999002' }), nota: 'Estaba mal tecleada' }, { por: 'admon', ahora: AHORA + 6 });
  await assertSucceeds(pagos(como('admon-uid')).doc('g6').update(corr.cambios));
});
await check('ADMINISTRACION devuelve un pago conciliado a por conciliar, con nota', async () => {
  const antes = await actual('g2');
  const { cambios } = armarDevolucion(antes, { nota: 'Falta verificar la referencia' }, { por: 'admon', ahora: AHORA + 8 });
  await assertSucceeds(pagos(como('admon-uid')).doc('g2').update(cambios));
  await assertFails(pagos(como('gerardo-uid')).doc('g2').update(cambios));
});
await check('liberar una referencia (borrar su reserva) lo hace ADMINISTRACION, no el técnico', async () => {
  await assertFails(refs(como('gerardo-uid')).doc(registro('g1').referenciaClave).delete());
  await assertSucceeds(refs(como('admon-uid')).doc(registro('g1').referenciaClave).delete());
});
await check('ADMINISTRACION no cambia lo que no es suyo: el técnico, el código o el cobro del pago', async () => {
  const antes = await actual('g2');
  const { cambios } = armarConciliacion(antes, { nota: 'otra' }, { por: 'admon', ahora: AHORA + 7 });
  await assertFails(pagos(como('admon-uid')).doc('g2').update({ ...cambios, tecnico: 'REINEL BRAVO' }));
  await assertFails(pagos(como('admon-uid')).doc('g2').update({ ...cambios, codigo: 'X1' }));
  await assertFails(pagos(como('admon-uid')).doc('g2').update({ ...cambios, cobro: { monto: 1, moneda: 'BS' } }));
});
await check('un cambio sin dejar una línea más en el historial se rechaza', async () => {
  const antes = await actual('g2');
  const { cambios } = armarConciliacion(antes, { nota: 'otra' }, { por: 'admon', ahora: AHORA + 8 });
  await assertFails(pagos(como('admon-uid')).doc('g2').update({ ...cambios, historial: antes.historial }));
  await assertFails(pagos(como('admon-uid')).doc('g2').update({ ...cambios, historial: [cambios.historial.at(-1)] }));
});
await check('no se puede firmar la conciliación como otro usuario', async () => {
  const antes = await actual('g2');
  const { cambios } = armarConciliacion(antes, { nota: 'otra' }, { por: 'otro', ahora: AHORA + 9 });
  await assertFails(pagos(como('admon-uid')).doc('g2').update(cambios));
});
await check('la oficina, Finanzas, Almacén y los técnicos no concilian', async () => {
  const antes = await actual('g2');
  const { cambios } = armarConciliacion(antes, { nota: 'x' }, { por: 'usuario', ahora: AHORA + 10 });
  await assertFails(pagos(como('usuario-uid')).doc('g2').update(cambios));
  await assertFails(pagos(como('finanzas-uid')).doc('g2').update(cambios));
  await assertFails(pagos(como('almacen-uid')).doc('g2').update(cambios));
  await assertFails(pagos(como('gerardo-uid')).doc('g2').update(cambios));
  await assertFails(pagos(como('admon-off-uid')).doc('g2').update(cambios));
});
await check('nadie borra un pago, ni ADMINISTRACION ni el ADMIN', async () => {
  await assertFails(pagos(como('admon-uid')).doc('g2').delete());
  await assertFails(pagos(como('admin-uid')).doc('g2').delete());
});

// --- El rol ADMINISTRACION: lee las órdenes, los técnicos y los reportes; no escribe nada de eso ---
await check('ADMINISTRACION lee órdenes, técnicos, reportes y la configuración de formas de pago', async () => {
  await assertSucceeds(base(como('admon-uid')).collection('tickets').get());
  await assertSucceeds(base(como('admon-uid')).collection('technicians').get());
  await assertSucceeds(base(como('admon-uid')).collection('reports').get());
  await assertSucceeds(base(como('admon-uid')).collection('config').doc('formasPago').get());
});
await check('pero no escribe órdenes ni reportes', async () => {
  await assertFails(base(como('admon-uid')).collection('tickets').doc('g1').update({ nombre: 'x' }));
  await assertFails(base(como('admon-uid')).collection('reports').doc('rep-1').update({ total: 2 }));
  await assertFails(base(como('admon-uid')).collection('tickets').doc('nueva').set({ codigo: 'X', tecnico: 'GERARDO MOLERO' }));
});
await check('un ADMINISTRACION inactivo no lee las órdenes', () => assertFails(base(como('admon-off-uid')).collection('tickets').get()));
await check('la clave de una referencia solo admite letras minúsculas, números y guion bajo', async () => {
  const ctx = como('admon-uid');
  const doc = await actual('g2');
  const lote = ctx.firestore().batch();
  lote.update(pagos(ctx).doc('g2'), { referenciaClave: 'Ref con Espacios' });
  await assertFails(lote.commit());
  await assertFails(refs(ctx).doc('Mala Clave').set({ ticketId: 'g2', codigo: doc.codigo, por: 'admon', en: AHORA }));
});

// --- FINANZAS ve el pago de una instalación y de un cambio de equipo, en cualquier estado ---
const inst = (id, estado, tipoTrabajo = 'INSTALACIÓN', extra = {}) => {
  const doc = armarPagoRegistrado({ ...ordenDe(id), tipoTrabajo, ...extra }, valor({ referencia: `fin${id}` }, null), { por: 'gerardo', ahora: AHORA });
  return { ...doc, estado };
};
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  await pagos(ctx).doc('fi-conciliada').set(inst('fi-conciliada', 'CONCILIADO'));
  await pagos(ctx).doc('fi-por-conciliar').set(inst('fi-por-conciliar', 'POR_CONCILIAR'));
  await pagos(ctx).doc('fi-cambio').set(inst('fi-cambio', 'POR_CONCILIAR', 'AVERÍA', { tipoVisita: 'CAMBIO_EQUIPO' }));
  await pagos(ctx).doc('fi-cambio-trabajo').set(inst('fi-cambio-trabajo', 'POR_CONCILIAR', 'CAMBIO DE EQUIPO'));
  await pagos(ctx).doc('fi-averia').set(inst('fi-averia', 'CONCILIADO', 'AVERÍA', { tipoVisita: 'CONECTOR_INTERNO' }));
});
await check('FINANZAS lee el pago de una instalación, completo, conciliado o no', async () => {
  const snap = await assertSucceeds(pagos(como('finanzas-uid')).doc('fi-conciliada').get());
  if (snap.data().pago.referencia !== 'finfi-conciliada') throw new Error('no trae los datos del pago');
  await assertSucceeds(pagos(como('finanzas-uid')).doc('fi-por-conciliar').get());
});
await check('y el de un cambio de equipo (por su tipo de visita o por el tipo de trabajo)', async () => {
  await assertSucceeds(pagos(como('finanzas-uid')).doc('fi-cambio').get());
  await assertSucceeds(pagos(como('finanzas-uid')).doc('fi-cambio-trabajo').get());
});
await check('pero no el de una avería u otra visita, aunque esté conciliado', () => assertFails(pagos(como('finanzas-uid')).doc('fi-averia').get()));
await check('FINANZAS lista los pagos de instalaciones y de cambios de equipo por su tipo y fecha (las consultas de la sección)', async () => {
  const ctx = como('finanzas-uid');
  const a = await assertSucceeds(pagos(ctx).where('tipoTrabajo', '==', 'INSTALACIÓN').where('creadoEn', '>=', 0).where('creadoEn', '<=', AHORA + 1000).get());
  if (!a.docs.some((d) => d.id === 'fi-por-conciliar') || a.docs.some((d) => d.id === 'fi-averia')) throw new Error('la consulta de instalaciones trae otra cosa');
  const b = await assertSucceeds(pagos(ctx).where('tipoVisita', '==', 'CAMBIO_EQUIPO').where('creadoEn', '>=', 0).where('creadoEn', '<=', AHORA + 1000).get());
  if (!b.docs.some((d) => d.id === 'fi-cambio')) throw new Error('la consulta de cambios de equipo no trae el pago');
  await assertSucceeds(pagos(ctx).where('tipoTrabajo', '==', 'CAMBIO DE EQUIPO').where('creadoEn', '>=', 0).get());
});
await check('pero no puede listar todo ni otros tipos de orden, y no escribe en los pagos', async () => {
  const ctx = como('finanzas-uid');
  await assertFails(pagos(ctx).get());
  await assertFails(pagos(ctx).where('estado', '==', 'CONCILIADO').get());
  await assertFails(pagos(ctx).where('tipoTrabajo', '==', 'AVERÍA').get());
  await assertFails(pagos(ctx).doc('fi-conciliada').update({ nota: 'x' }));
});
await check('ALMACEN sigue sin ver ese pago', () => assertFails(pagos(como('almacen-uid')).doc('fi-conciliada').get()));

// --- El lote real de la app: el pago, la reserva de su referencia, la copia en la orden y la copia en el cobro, todo junto ---
const ordenes = (ctx) => base(ctx).collection('tickets');
const cobrosC = (ctx) => base(ctx).collection('cobrosClientes');
const sembrar = (id, { estado = 'FINALIZADO', cobro = true } = {}) => testEnv.withSecurityRulesDisabled(async (ctx) => {
  await ordenes(ctx).doc(id).set({ ...ordenDe(id, 'GERARDO MOLERO', estado), historialEdiciones: [{ detalle: 'creada' }] });
  if (cobro) await cobrosC(ctx).doc(id).set(armarCobro(ordenDe(id), { por: 'usuario', ahora: AHORA }));
});
const leerDoc = async (coleccion, id) => { let d; await testEnv.withSecurityRulesDisabled(async (ctx) => { d = (await coleccion(ctx).doc(id).get()).data(); }); return d; };
async function registrarCompleto(ctx, doc, { cobro = true } = {}) {
  const resumen = resumenDePago(doc);
  const actual = await leerDoc(ordenes, doc.ticketId);
  const lote = ctx.firestore().batch();
  lote.set(pagos(ctx).doc(doc.ticketId), doc);
  if (doc.referenciaClave) lote.set(refs(ctx).doc(doc.referenciaClave), reserva(doc, doc.registradoPor));
  lote.update(ordenes(ctx).doc(doc.ticketId), { pagoCliente: resumen, historialEdiciones: [...actual.historialEdiciones, { fecha: 'f', operador: doc.registradoPor, tipo: 'pagoCliente', detalle: 'Pago del cliente' }] });
  if (cobro) lote.update(cobrosC(ctx).doc(doc.ticketId), { pagoCliente: resumen });
  await lote.commit();
}
await sembrar('lote1');
await sembrar('lote2', { estado: 'PRE-FINALIZADO', cobro: false });
await sembrar('lote3');
await check('el técnico registra el pago con el lote completo (pago, referencia, orden y cobro) y queda todo', async () => {
  await assertSucceeds(registrarCompleto(como('gerardo-uid'), registro('lote1', { extra: { referencia: '700001' } })));
  if ((await leerDoc(ordenes, 'lote1')).pagoCliente?.pago?.referencia !== '700001') throw new Error('falta la copia en la orden');
  if ((await leerDoc(cobrosC, 'lote1')).pagoCliente?.pago?.referencia !== '700001') throw new Error('falta la copia en el cobro');
});
await check('una instalación pre-finalizada lo registra antes de que exista su cobro (lote sin la copia del cobro)', () => assertSucceeds(registrarCompleto(como('gerardo-uid'), registro('lote2', { extra: { referencia: '700002' } }), { cobro: false })));
await check('si la referencia ya está en otra orden el lote entero se rechaza: ni el pago ni las copias quedan', async () => {
  await assertFails(registrarCompleto(como('gerardo-uid'), registro('lote3', { extra: { referencia: '700001' } })));
  if ((await leerDoc(ordenes, 'lote3')).pagoCliente) throw new Error('quedó una copia en la orden');
  if ((await leerDoc(cobrosC, 'lote3')).pagoCliente) throw new Error('quedó una copia en el cobro');
});
await check('el técnico no puede registrar el lote en la orden de otro técnico', async () => {
  await sembrar('lote4');
  await assertFails(registrarCompleto(como('reinel-uid'), registro('lote4', { por: 'reinel', tecnico: 'GERARDO MOLERO', extra: { referencia: '700004' } })));
});
await check('el ADMIN corrige el pago con una transacción equivalente: documento, referencia vieja y nueva, orden y cobro', async () => {
  const actual = await leerDoc(pagos, 'lote1');
  const { cambios } = armarCorreccionAdmin(actual, { valor: valor({ referencia: '700099' }), nota: 'Era otra referencia' }, { por: 'admin', ahora: AHORA + 5 });
  const resumen = resumenDePago({ ...actual, ...cambios }, { corregidoPor: 'admin', corregidoEn: AHORA + 5 });
  const orden = await leerDoc(ordenes, 'lote1');
  const cobro = await leerDoc(cobrosC, 'lote1');
  const ctx = como('admin-uid');
  const lote = ctx.firestore().batch();
  lote.update(pagos(ctx).doc('lote1'), cambios);
  lote.set(refs(ctx).doc(cambios.referenciaClave), reserva(actual, 'admin'));
  lote.delete(refs(ctx).doc(actual.referenciaClave));
  lote.update(ordenes(ctx).doc('lote1'), { pagoCliente: resumen, historialEdiciones: [...orden.historialEdiciones, { fecha: 'f', operador: 'admin', tipo: 'pagoCliente', detalle: 'corregido' }] });
  lote.update(cobrosC(ctx).doc('lote1'), { pagoCliente: resumen, actualizadoEn: AHORA + 5, historial: [...cobro.historial, { en: AHORA + 5, por: 'admin', detalle: 'Pago del cliente corregido' }] });
  await assertSucceeds(lote.commit());
  if ((await leerDoc(cobrosC, 'lote1')).pagoCliente.corregidoPor !== 'admin') throw new Error('el cobro no quedó corregido');
});

// El ADMIN registra el pago a nombre del técnico (Revisión): la copia al cobro de una orden que todavía no la tiene. Solo `{ pagoCliente }` (lo que escribe el técnico) se rechaza; con `actualizadoEn` y una entrada
// nueva en el historial (lo que escribe registrarPagoPorAdmin) pasa. Sin la copia, Administración seguía viendo "Técnico sin registrar el pago".
await sembrar('admin1');
await check('el ADMIN copia al cobro el pago que registró por el técnico, con su entrada en el historial', async () => {
  const documento = armarPagoRegistrado(ordenDe('admin1'), valor({ referencia: '700201' }), { por: 'admin', ahora: AHORA + 7, aNombreDelTecnico: true });
  const resumen = resumenDePago(documento);
  const ctx = como('admin-uid');
  await assertFails(cobrosC(ctx).doc('admin1').update({ pagoCliente: resumen }));
  await assertSucceeds(cobrosC(ctx).doc('admin1').update({ pagoCliente: resumen, actualizadoEn: AHORA + 7, historial: [...(await leerDoc(cobrosC, 'admin1')).historial, { en: AHORA + 7, por: 'admin', detalle: 'Pago del cliente registrado por la oficina' }] }));
  if (!(await leerDoc(cobrosC, 'admin1')).pagoCliente) throw new Error('el cobro no quedó con el pago');
});

// --- Pagos mixtos (reglas de pagosOrdenes, referenciasPago y copia en orden) ---
await sembrar('mix1');
await sembrar('mix2');
await sembrar('mix3');
const mixtoValor = (refUsd, refBs) => parsePagoCliente({
  pagos: [
    { moneda: 'USD', forma: 'Zelle', monto: '20', banco: 'Chase', titular: 'Ana', cuentaEmpresa: '', referencia: refUsd, fecha: '2026-10-28', hora: '10:00' },
    { moneda: 'BS', forma: 'Pago móvil', monto: '1500', banco: 'Banesco', titular: '', cuentaEmpresa: '', referencia: refBs, fecha: '2026-10-28', hora: '10:05' },
  ],
  nota: 'Pago mixto',
}, { ahora: Date.parse('2026-10-28T15:00:00-04:00') }).valor;

async function registrarMixto(ctx, doc, { omitirUnaRef = false } = {}) {
  const resumen = resumenDePago(doc);
  const actual = await leerDoc(ordenes, doc.ticketId);
  const lote = ctx.firestore().batch();
  lote.set(pagos(ctx).doc(doc.ticketId), doc);
  const claves = clavesDePago(doc);
  for (let i = 0; i < claves.length; i++) {
    if (omitirUnaRef && i === 1) continue;
    lote.set(refs(ctx).doc(claves[i]), reserva(doc, doc.registradoPor));
  }
  lote.update(ordenes(ctx).doc(doc.ticketId), { pagoCliente: resumen, historialEdiciones: [...actual.historialEdiciones, { fecha: 'f', operador: doc.registradoPor, tipo: 'pagoCliente', detalle: 'Pago mixto' }] });
  await lote.commit();
}

await check('pago mixto ($ + Bs) con dos referencias: se guardan el pago, ambas reservas y la copia en la orden', async () => {
  const doc = armarPagoRegistrado(ordenDe('mix1'), mixtoValor('MX-101', 'MX-102'), { por: 'gerardo', ahora: AHORA });
  await assertSucceeds(registrarMixto(como('gerardo-uid'), doc));
  if ((await leerDoc(ordenes, 'mix1')).pagoCliente?.pagos?.length !== 2) throw new Error('falta pagos[] en la orden');
});
await check('pago mixto: si falta reservar alguna de las referencias, las reglas rechazan el lote', () => {
  const doc = armarPagoRegistrado(ordenDe('mix2'), mixtoValor('MX-201', 'MX-202'), { por: 'gerardo', ahora: AHORA });
  return assertFails(registrarMixto(como('gerardo-uid'), doc, { omitirUnaRef: true }));
});
await check('pago mixto: si una de las referencias ya estaba usada en otra orden, se rechaza todo', () => {
  const doc = armarPagoRegistrado(ordenDe('mix2'), mixtoValor('MX-203', 'MX-102'), { por: 'gerardo', ahora: AHORA });
  return assertFails(registrarMixto(como('gerardo-uid'), doc));
});
await check('pago mixto con efectivo + pago móvil (una sola referencia): pasa reservando solo esa referencia', () => {
  const v = parsePagoCliente({
    pagos: [
      { moneda: 'USD', forma: 'Efectivo', monto: '15', banco: '', titular: '', cuentaEmpresa: '', referencia: '', fecha: '2026-10-28', hora: '10:00' },
      { moneda: 'BS', forma: 'Pago móvil', monto: '1200', banco: 'Banesco', titular: '', cuentaEmpresa: '', referencia: 'MX-301', fecha: '2026-10-28', hora: '10:05' },
    ],
    nota: '',
  }, { ahora: Date.parse('2026-10-28T15:00:00-04:00') }).valor;
  const doc = armarPagoRegistrado(ordenDe('mix3'), v, { por: 'gerardo', ahora: AHORA });
  return assertSucceeds(registrarMixto(como('gerardo-uid'), doc));
});

// El caso más caro para el tope de 1.000 expresiones y de lecturas por lote: 4 partes, cada una con su referencia.
const cuatroValor = (prefijo) => parsePagoCliente({
  pagos: [1, 2, 3, 4].map((n) => ({ moneda: 'BS', forma: 'Pago móvil', monto: '1000', banco: 'Banesco', titular: '', cuentaEmpresa: '', referencia: `${prefijo}-${n}`, fecha: '2026-10-28', hora: '10:00' })),
  nota: 'Pagó en cuatro partes',
}, { ahora: Date.parse('2026-10-28T15:00:00-04:00') }).valor;
await sembrar('mix4');
await sembrar('mix5');
await sembrar('mix6');
await check('las partes 2 a 4 se validan igual que la primera: forma inventada, campo de más o textos largos se rechazan, en el pago y en la copia de la orden', async () => {
  const doc = armarPagoRegistrado(ordenDe('mix4'), cuatroValor('V4'), { por: 'gerardo', ahora: AHORA });
  for (const i of [1, 2, 3]) {
    for (const malo of [{ forma: 'Cheque' }, { extra: 'x' }, { banco: 'x'.repeat(41) }, { titular: 'x'.repeat(81) }, { cuentaEmpresa: 'x'.repeat(161) }, { referencia: 'x'.repeat(41) }, { pagadoEn: 'ayer' }, { monto: 0 }]) {
      const pagosMalos = doc.pagos.map((p, j) => (j === i ? { ...p, ...malo } : p));
      await assertFails(registrarMixto(como('gerardo-uid'), { ...doc, pagos: pagosMalos }));
    }
  }
  await assertFails(ordenes(como('gerardo-uid')).doc('mix4').update({ pagoCliente: { ...resumenDePago(doc), pagos: [doc.pago, { ...doc.pagos[1], forma: 'Cheque' }] } }));
});
await check('el técnico registra un pago de 4 partes con 4 referencias (pago, 4 reservas y la orden en un lote)', () => assertSucceeds(registrarMixto(como('gerardo-uid'), armarPagoRegistrado(ordenDe('mix4'), cuatroValor('C4'), { por: 'gerardo', ahora: AHORA }))));
await check('el ADMIN también registra uno de 4 partes a nombre del técnico', () => assertSucceeds(registrarMixto(como('admin-uid'), armarPagoRegistrado(ordenDe('mix5'), cuatroValor('A4'), { por: 'admin', ahora: AHORA, aNombreDelTecnico: true }))));
await check('no se acepta la misma clave repetida para saltarse la reserva de otra referencia', () => {
  const doc = armarPagoRegistrado(ordenDe('mix6'), mixtoValor('DUP-1', 'DUP-2'), { por: 'gerardo', ahora: AHORA });
  return assertFails(registrarMixto(como('gerardo-uid'), { ...doc, referenciasClaves: [doc.referenciaClave, doc.referenciaClave] }));
});

await check('el pago de 4 partes se copia al cobro: el técnico y, con su entrada en el historial, el ADMIN', async () => {
  const doc = await leerDoc(pagos, 'mix4');
  await assertSucceeds(cobrosC(como('gerardo-uid')).doc('mix4').update({ pagoCliente: resumenDePago(doc) }));
  const delAdmin = await leerDoc(pagos, 'mix5');
  const cobro = await leerDoc(cobrosC, 'mix5');
  await assertSucceeds(cobrosC(como('admin-uid')).doc('mix5').update({ pagoCliente: resumenDePago(delAdmin), actualizadoEn: AHORA + 1, historial: [...cobro.historial, { en: AHORA + 1, por: 'admin', detalle: 'Pago registrado por la oficina' }] }));
});
await check('el ADMIN corrige un pago de 4 partes cambiando las 4 referencias (nuevas reservadas, viejas liberadas, orden y cobro)', async () => {
  const actualDoc = await leerDoc(pagos, 'mix4');
  const { cambios } = armarCorreccionAdmin(actualDoc, { valor: cuatroValor('N4'), nota: 'Eran otras referencias' }, { por: 'admin', ahora: AHORA + 9 });
  const resumen = resumenDePago({ ...actualDoc, ...cambios }, { corregidoPor: 'admin', corregidoEn: AHORA + 9 });
  const orden = await leerDoc(ordenes, 'mix4');
  const cobro = await leerDoc(cobrosC, 'mix4');
  const ctx = como('admin-uid');
  const lote = ctx.firestore().batch();
  lote.update(pagos(ctx).doc('mix4'), cambios);
  for (const clave of cambios.referenciasClaves) lote.set(refs(ctx).doc(clave), reserva(actualDoc, 'admin'));
  for (const clave of actualDoc.referenciasClaves) lote.delete(refs(ctx).doc(clave));
  lote.update(ordenes(ctx).doc('mix4'), { pagoCliente: resumen, historialEdiciones: [...orden.historialEdiciones, { fecha: 'f', operador: 'admin', tipo: 'pagoCliente', detalle: 'corregido' }] });
  lote.update(cobrosC(ctx).doc('mix4'), { pagoCliente: resumen, actualizadoEn: AHORA + 9, historial: [...cobro.historial, { en: AHORA + 9, por: 'admin', detalle: 'Pago corregido' }] });
  await assertSucceeds(lote.commit());
});
await check('ADMINISTRACION concilia un pago de 4 partes', async () => {
  const { cambios } = armarConciliacion(await leerDoc(pagos, 'mix4'), {}, { por: 'admon', ahora: AHORA + 10 });
  await assertSucceeds(pagos(como('admon-uid')).doc('mix4').update(cambios));
});

await check('la copia de un pago mixto tiene que ser la del documento: una distinta se rechaza en el cobro', async () => {
  await sembrar('mix7');
  await assertSucceeds(registrarMixto(como('gerardo-uid'), armarPagoRegistrado(ordenDe('mix7'), cuatroValor('K4'), { por: 'gerardo', ahora: AHORA })));
  const resumen = resumenDePago(await leerDoc(pagos, 'mix7'));
  await assertFails(cobrosC(como('gerardo-uid')).doc('mix7').update({ pagoCliente: { ...resumen, pagos: resumen.pagos.map((x, i) => (i === 2 ? { ...x, monto: 1 } : x)) } }));
  await assertSucceeds(cobrosC(como('gerardo-uid')).doc('mix7').update({ pagoCliente: resumen }));
});
await check('la oficina emite el cobro de una orden que ya trae un pago de 4 partes', async () => {
  const resumen = resumenDePago(await leerDoc(pagos, 'mix7'));
  await testEnv.withSecurityRulesDisabled(async (ctx) => cobrosC(ctx).doc('mix7').delete());
  await assertSucceeds(cobrosC(como('usuario-uid')).doc('mix7').set(armarCobro({ ...ordenDe('mix7'), pagoCliente: resumen }, { por: 'usuario', ahora: AHORA })));
});

// --- El comprobante del pago ---
await check('el técnico no registra un pago sin comprobante (salvo en efectivo)', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => { for (const id of ['comp1', 'comp2', 'comp4']) await base(ctx).collection('tickets').doc(id).set({ codigo: id.toUpperCase(), nombre: `Cliente ${id}`, tipoTrabajo: 'AVERÍA', tecnico: 'GERARDO MOLERO', estado: 'FINALIZADO' }); });
  await assertFails(registrar(como('gerardo-uid'), registro('comp1', { extra: { comprobante: '', referencia: '900001' } })));
});
await check('en efectivo sí, sin comprobante', () => assertSucceeds(registrar(como('gerardo-uid'), registro('comp2', { extra: { forma: 'Efectivo', banco: '', referencia: '', comprobante: '' } }))));
const loteDe = (id, v) => {
  const doc = armarPagoRegistrado(ordenDe(id), v, { por: 'gerardo', ahora: AHORA });
  const ctx = como('gerardo-uid');
  const lote = ctx.firestore().batch();
  lote.set(pagos(ctx).doc(id), doc);
  for (const clave of clavesDePago(doc)) lote.set(refs(ctx).doc(clave), reserva(doc));
  return lote.commit();
};
await check('en un pago mixto, basta que falte el de la segunda parte para rechazarlo; con todos, el de 4 partes pasa', async () => {
  const v = cuatroValor('77');
  const sinUno = v.pagos.map((p, i) => (i === 1 ? (({ comprobante: _, ...resto }) => resto)(p) : p));
  await assertFails(loteDe('comp4', { ...v, pagos: sinUno }));
  await assertSucceeds(loteDe('comp4', v));
});
await check('el ADMIN lo registra por el técnico sin comprobante', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await base(ctx).collection('tickets').doc('comp5').set({ codigo: 'COMP5', tipoTrabajo: 'AVERÍA', tecnico: 'GERARDO MOLERO', estado: 'FINALIZADO' }); });
  await assertSucceeds(registrar(como('admin-uid'), armarPagoRegistrado(ordenDe('comp5'), { ...valor({ comprobante: '', referencia: '900005' }), nota: 'Lo envió por WhatsApp' }, { por: 'admin', ahora: AHORA, aNombreDelTecnico: true })));
});

await testEnv.cleanup();
if (failures > 0) { console.log(`\n${failures} prueba(s) fallaron.`); process.exit(1); }
console.log('\nTodas las pruebas pasaron.');
