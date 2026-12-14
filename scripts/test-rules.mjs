// Prueba las reglas de Firestore contra el emulador local, sin tocar producción.
// Requiere que el emulador esté corriendo: `npm run emulators` en otra terminal
// (o se levanta uno efímero automáticamente vía initializeTestEnvironment si ya
// hay un host de firestore configurado en firebase.json).
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { conSesionReciente } from './sesion-prueba.mjs';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';

const { tokensConEste } = await import('../src/utils/tokensPush.js');
const APP_ID = 'default-app-id';

const testEnv = await initializeTestEnvironment({
  projectId: 'seguimientons-f2026-rules-test',
  firestore: {
    rules: readFileSync('firestore.rules', 'utf8'),
    host: '127.0.0.1',
    port: 8080
  }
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

// --- Seed de datos de prueba, con reglas desactivadas (contexto admin del test) ---
// Empieza de cero: lo que dejó una corrida anterior (órdenes creadas por las pruebas) haría fallar las que crean documentos.
await testEnv.clearFirestore();
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  const base = db.collection('artifacts').doc(APP_ID).collection('public').doc('data');

  await base.collection('users').doc('admin-uid').set({ role: 'ADMIN', disabled: false, username: 'admin' });
  await base.collection('users').doc('usuario-uid').set({ role: 'USUARIO', disabled: false, username: 'usuario' });
  await base.collection('users').doc('tecnico-uid').set({ role: 'TECNICO', tecnicoAsociado: 'GERARDO MOLERO', disabled: false, username: 'gerardo' });
  await base.collection('users').doc('otro-tecnico-uid').set({ role: 'TECNICO', tecnicoAsociado: 'REINEL BRAVO', disabled: false });
  await base.collection('users').doc('almacen-uid').set({ role: 'ALMACEN', disabled: false });
  await base.collection('users').doc('cierra-uid').set({ role: 'USUARIO', disabled: false, puedeCerrar: true });
  await base.collection('users').doc('lfernandez-uid').set({ role: 'ADMIN', disabled: false, username: 'lfernandez' });
  await base.collection('users').doc('eurdaneta-uid').set({ role: 'ADMIN', disabled: false, username: 'eurdaneta' });
  await base.collection('users').doc('jcastellano-uid').set({ role: 'ADMIN', disabled: false, username: 'jcastellano' });
  await base.collection('telecomEnvios').doc('alerta-1').set({ ticketId: 'alerta-1', estado: 'SERIAL_NO_ENCONTRADO', codigo: 'IS10', serial: 'HWTC1A2B3C4D', intentos: 1 });
  await base.collection('telecomEnvios').doc('alerta-3').set({ ticketId: 'alerta-3', estado: 'EQUIPO_NO_ASIGNADO', codigo: 'IS13', serial: 'HWTC1A2B3C4D', intentos: 1 });
  await base.collection('telecomEnvios').doc('alerta-2').set({ ticketId: 'alerta-2', estado: 'ERROR', codigo: 'IS11', intentos: 4 });
  await base.collection('telecomEnvios').doc('enviado-1').set({ ticketId: 'enviado-1', estado: 'ENVIADO', codigo: 'IS12', intentos: 1 });
  await base.collection('users').doc('promotora-uid').set({ role: 'PROMOTORA', disabled: false, promotoraNombres: ['Sariana'], promotoraClaves: ['sariana'] });
  await base.collection('users').doc('promotora2-uid').set({ role: 'PROMOTORA', disabled: false, promotoraNombres: ['Alexis Añez', 'Alexis'], promotoraClaves: ['alexis anez', 'alexis'] });
  await base.collection('users').doc('promotora-sin-uid').set({ role: 'PROMOTORA', disabled: false, promotoraNombres: [], promotoraClaves: [] });
  await base.collection('users').doc('ventas-uid').set({ role: 'PROMOTORA', disabled: false, verTodasInstalaciones: true, promotoraNombres: [], promotoraClaves: [] });
  await base.collection('users').doc('ventas-planes-uid').set({ role: 'PROMOTORA', disabled: false, username: 'ventas-planes', verTodasInstalaciones: true, promotoraNombres: [], promotoraClaves: [] });
  await base.collection('users').doc('ventas-off-uid').set({ role: 'PROMOTORA', disabled: true, username: 'ventas-off', verTodasInstalaciones: true, promotoraNombres: [], promotoraClaves: [] });
  await base.collection('planes').doc('plan-100').set({ nombre: 'Plan 100 megas', actualizadoPor: 'admin', actualizadoEn: 1 });
  await base.collection('planes').doc('plan-600').set({ nombre: 'Plan 600 megas', actualizadoPor: 'admin', actualizadoEn: 1 });
  // Un plan guardado cuando todavía tenían precio.
  await base.collection('planes').doc('plan-viejo').set({ nombre: 'Plan viejo', costo: 20, moneda: 'USD', actualizadoPor: 'admin', actualizadoEn: 1 });
  // Un documento más abajo de un plan: un planId con "/" no debe poder llegar a él.
  await base.collection('planes').doc('plan-100').collection('otros').doc('escondido').set({ nombre: 'Plan inventado' });
  await base.collection('users').doc('creadora-uid').set({ role: 'PROMOTORA', disabled: false, username: 'sariana', puedeCrearVentas: true, promotoraNombres: ['Sariana'], promotoraClaves: ['sariana'] });
  await base.collection('users').doc('ventas-crea-uid').set({ role: 'PROMOTORA', disabled: false, username: 'ventas', puedeCrearVentas: true, verTodasInstalaciones: true, promotoraNombres: [], promotoraClaves: [] });
  await base.collection('users').doc('finanzas-uid').set({ role: 'FINANZAS', disabled: false, username: 'fina' });
  await base.collection('users').doc('finanzas-off-uid').set({ role: 'FINANZAS', disabled: true, username: 'fina-off' });
  await base.collection('users').doc('promotora-off-uid').set({ role: 'PROMOTORA', disabled: true, promotoraNombres: ['Sariana'], promotoraClaves: ['sariana'] });
  await base.collection('tickets').doc('instalacion-1').set({ codigo: 'IO1', tipoTrabajo: 'INSTALACIÓN', estado: 'PENDIENTE', nombre: 'Cliente', cedula: '1', tecnico: '', promotora: 'Sariana', promotoraClave: 'sariana' });
  await base.collection('tickets').doc('instalacion-2').set({ codigo: 'IO2', tipoTrabajo: 'INSTALACIÓN', estado: 'PENDIENTE', nombre: 'Otro cliente', cedula: '2', tecnico: '', promotora: 'Alexis Añez', promotoraClave: 'alexis anez' });
  await base.collection('tickets').doc('instalacion-3').set({ codigo: 'IO3', tipoTrabajo: 'INSTALACIÓN', estado: 'PENDIENTE', nombre: 'Cliente del alias', cedula: '3', tecnico: '', promotora: 'Alexis', promotoraClave: 'alexis' });
  await base.collection('tickets').doc('averia-los').set({ codigo: 'AS7', tipoTrabajo: 'AVERÍA', falla: 'LOS', estado: 'PENDIENTE', nombre: 'Cliente LOS', cedula: '7', tecnico: 'GERARDO MOLERO' });
  await base.collection('tickets').doc('averia-otra').set({ codigo: 'AS8', tipoTrabajo: 'AVERÍA', falla: 'Tensado de drop', estado: 'PENDIENTE', nombre: 'Cliente otra falla', cedula: '8', tecnico: 'GERARDO MOLERO' });
  await base.collection('tickets').doc('instalacion-4').set({ codigo: 'IO4', tipoTrabajo: 'INSTALACIÓN', estado: 'PENDIENTE', nombre: 'Orden vieja sin promotora', cedula: '4', tecnico: '' });
  await base.collection('tickets').doc('instalacion-5').set({ codigo: 'IO5', tipoTrabajo: 'INSTALACIÓN', estado: 'PENDIENTE', nombre: 'Otra promotora', cedula: '5', tecnico: '', promotora: 'Maria', promotoraClave: 'maria' });
  await base.collection('reports').doc('reporte-1').set({ total: 1, tipoReporte: 'CIERRE', createdAt: 1 });
  await base.collection('reports').doc('reporte-cancelados').set({ total: 1, tipoReporte: 'CANCELADOS', createdAt: 2 });
  await base.collection('users').doc('infra-uid').set({ role: 'INFRAESTRUCTURA', disabled: false, username: 'infra' });
  await base.collection('users').doc('infra-off-uid').set({ role: 'INFRAESTRUCTURA', disabled: true, username: 'infra-off' });
  // Con el permiso de historial (puedeVerHistorial): ve todas las órdenes y reportes. Desactivado no ve nada; y el permiso no vale en otro rol.
  await base.collection('users').doc('infra-historial-uid').set({ role: 'INFRAESTRUCTURA', disabled: false, username: 'infrahist', puedeVerHistorial: true });
  await base.collection('users').doc('infra-historial-off-uid').set({ role: 'INFRAESTRUCTURA', disabled: true, username: 'infrahist-off', puedeVerHistorial: true });
  await base.collection('users').doc('almacen-con-historial-uid').set({ role: 'ALMACEN', disabled: false, username: 'almhist', puedeVerHistorial: true });
  await base.collection('users').doc('tecnico-con-historial-uid').set({ role: 'TECNICO', disabled: false, username: 'techist', tecnicoAsociado: 'GERARDO MOLERO', puedeVerHistorial: true });
  // Con el permiso de pagos adicionales (puedeAgregarPagos): registra pagos adicionales a un técnico. Desactivado, sin el permiso o en otro rol no puede.
  await base.collection('users').doc('infra-pagos-uid').set({ role: 'INFRAESTRUCTURA', disabled: false, username: 'infrapagos', puedeAgregarPagos: true });
  await base.collection('users').doc('infra-pagos-off-uid').set({ role: 'INFRAESTRUCTURA', disabled: true, username: 'infrapagos-off', puedeAgregarPagos: true });
  await base.collection('users').doc('almacen-con-pagos-uid').set({ role: 'ALMACEN', disabled: false, username: 'almpagos', puedeAgregarPagos: true });
  await base.collection('tickets').doc('instalacion-final').set({ codigo: 'IO9', tipoTrabajo: 'INSTALACIÓN', estado: 'FINALIZADO', nombre: 'Cliente instalado', cedula: '9', tecnico: 'GERARDO MOLERO', nap: 'NAP O02D10 - Puerto 3' });
  await base.collection('historialInstalaciones').doc('hist-1').set({ codigo: 'IO0', estado: 'FINALIZADO', archivadoEn: Date.now(), promotora: 'Sariana', promotoraClave: 'sariana' });
  await base.collection('historialInstalaciones').doc('hist-otra').set({ codigo: 'IO9', estado: 'FINALIZADO', archivadoEn: Date.now(), promotora: 'Maria', promotoraClave: 'maria' });

  await base.collection('tickets').doc('ticket-de-gerardo').set({
    tecnico: 'GERARDO MOLERO', codigo: 'AS1', tipoTrabajo: 'AVERÍA', creado: 'usuario', estado: 'PENDIENTE'
  });
  await base.collection('tickets').doc('ticket-de-reinel').set({
    tecnico: 'REINEL BRAVO', codigo: 'AS2', tipoTrabajo: 'AVERÍA', creado: 'usuario', estado: 'PENDIENTE'
  });

  await base.collection('tickets').doc('gerardo-campos').set({
    tecnico: 'GERARDO MOLERO', codigo: 'AS3', tipoTrabajo: 'AVERÍA', creado: 'usuario', estado: 'PENDIENTE',
    nombre: 'CLIENTE', direccion: 'CALLE 1', nap: '', observacion: '', historialEdiciones: [{ detalle: 'creada' }]
  });
  await base.collection('tickets').doc('gerardo-finalizado').set({
    tecnico: 'GERARDO MOLERO', codigo: 'AS4', tipoTrabajo: 'AVERÍA', creado: 'usuario', estado: 'FINALIZADO',
    finalizadoEn: 1000, cobroBs: '5.696', cobroTipo: 'VISITA_TECNICA', observacion: ''
  });
  // Órdenes para probar el pago del cliente (pagoCliente): una finalizada, una pre-finalizada y una pendiente de Gerardo, y una finalizada de Reinel.
  const ordenPago = (id, tecnico, estado) => base.collection('tickets').doc(id).set({ tecnico, codigo: id.toUpperCase(), tipoTrabajo: 'AVERÍA', creado: 'usuario', estado, cobroBs: '5.696', cobroTipo: 'VISITA_TECNICA', finalizadoEn: 1000, observacion: '', historialEdiciones: [{ detalle: 'creada' }] });
  await ordenPago('pago-fin', 'GERARDO MOLERO', 'FINALIZADO');
  await ordenPago('pago-fin-2', 'GERARDO MOLERO', 'FINALIZADO');
  await ordenPago('pago-pre', 'GERARDO MOLERO', 'PRE-FINALIZADO');
  await ordenPago('pago-pend', 'GERARDO MOLERO', 'PENDIENTE');
  await ordenPago('pago-reinel', 'REINEL BRAVO', 'FINALIZADO');
  // Avisos de "alguien está revisando": uno vigente de otra persona y uno ya vencido.
  await base.collection('bloqueosOrden').doc('ticket-de-reinel__usuario').set({ ticketId: 'ticket-de-reinel', por: 'usuario', nombre: 'Usuario Demo', desde: Date.now(), venceEn: Date.now() + 5 * 60000 });
  await base.collection('bloqueosOrden').doc('ticket-de-gerardo__usuario').set({ ticketId: 'ticket-de-gerardo', por: 'usuario', nombre: 'Usuario Demo', desde: 1, venceEn: 2 });
  // Escalar a infraestructura: una orden pendiente sin escalar y otra que ya espera a infraestructura.
  await base.collection('tickets').doc('gerardo-infra').set({ tecnico: 'GERARDO MOLERO', codigo: 'AS5', tipoTrabajo: 'AVERÍA', creado: 'usuario', estado: 'PENDIENTE', historialEdiciones: [{ detalle: 'creada' }] });
  await base.collection('tickets').doc('gerardo-infra-activa').set({
    tecnico: 'GERARDO MOLERO', codigo: 'AS6', tipoTrabajo: 'AVERÍA', creado: 'usuario', estado: 'PENDIENTE', historialEdiciones: [{ detalle: 'creada' }],
    infraestructura: { activa: true, motivo: 'Falta un poste', por: 'gerardo', origen: 'TECNICO', en: 1000, tecnico: 'GERARDO MOLERO' }
  });
  await base.collection('counters').doc('A_O_2026').set({ ultimo: 5, actualizadoEn: 0 });

  await base.collection('technicians').doc('GERARDO-MOLERO').set({ name: 'GERARDO MOLERO', color: 'bg-fuchsia-500 text-white', activo: true });
  await base.collection('technicians').doc('REINEL-BRAVO').set({ name: 'REINEL BRAVO', color: 'bg-green-500 text-white', activo: true });
  // Como los crea la app: el id es el nombre en mayúsculas (la regla de las ventas de la promotora lo usa para comprobar que el técnico existe).
  await base.collection('technicians').doc('EDGAR MONTERO').set({ name: 'EDGAR MONTERO', color: 'bg-green-500 text-white', activo: true });

  await base.collection('config').doc('turnoInstalaciones').set({ orden: ['GERARDO MOLERO', 'REINEL BRAVO'], turnoActualIndex: 0 });
  await base.collection('config').doc('formasPago').set({ formas: [{ tipo: 'PAGO_MOVIL', banco: 'BNC', telefono: '0412-0000000', rif: 'J-000000000' }] });
});

const asAdmin = () => testEnv.authenticatedContext('admin-uid').firestore();
const asUsuario = () => testEnv.authenticatedContext('usuario-uid').firestore();
const asTecnico = () => testEnv.authenticatedContext('tecnico-uid').firestore();
const asOtroTecnico = () => testEnv.authenticatedContext('otro-tecnico-uid').firestore();
const ticketPath = (db, id) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('tickets').doc(id);

await check('ADMIN lee cualquier ticket', async () => {
  await assertSucceeds(ticketPath(asAdmin(), 'ticket-de-reinel').get());
});

await check('TECNICO lee su propio ticket (con where)', async () => {
  const db = asTecnico();
  const q = db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('tickets').where('tecnico', '==', 'GERARDO MOLERO');
  await assertSucceeds(q.get());
});

await check('TECNICO NO puede listar todos los tickets (sin where)', async () => {
  const db = asTecnico();
  const q = db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('tickets');
  await assertFails(q.get());
});

await check('TECNICO NO puede leer directo el ticket de otro técnico', async () => {
  await assertFails(ticketPath(asTecnico(), 'ticket-de-reinel').get());
});

await check('TECNICO puede marcar su ticket PRE-FINALIZADO', async () => {
  await assertSucceeds(ticketPath(asTecnico(), 'ticket-de-gerardo').set({
    tecnico: 'GERARDO MOLERO', codigo: 'AS1', tipoTrabajo: 'AVERÍA', creado: 'usuario',
    estado: 'PRE-FINALIZADO', nap: '', observacion: ''
  }));
});

await check('TECNICO NO puede poner su ticket en FINALIZADO', async () => {
  await assertFails(ticketPath(asTecnico(), 'ticket-de-gerardo').set({
    tecnico: 'GERARDO MOLERO', codigo: 'AS1', tipoTrabajo: 'AVERÍA', creado: 'usuario', estado: 'FINALIZADO'
  }));
});

await check('TECNICO NO puede reasignar el ticket a otro técnico', async () => {
  await assertFails(ticketPath(asTecnico(), 'ticket-de-gerardo').set({
    tecnico: 'REINEL BRAVO', codigo: 'AS1', tipoTrabajo: 'AVERÍA', creado: 'usuario', estado: 'PENDIENTE'
  }));
});

await check('TECNICO NO puede escribir el ticket de otro técnico', async () => {
  await assertFails(ticketPath(asTecnico(), 'ticket-de-reinel').set({
    tecnico: 'REINEL BRAVO', codigo: 'AS2', tipoTrabajo: 'AVERÍA', creado: 'usuario', estado: 'PRE-FINALIZADO'
  }));
});

await check('USUARIO puede aprobar (poner FINALIZADO) un ticket ajeno', async () => {
  await assertSucceeds(ticketPath(asUsuario(), 'ticket-de-reinel').set({
    tecnico: 'REINEL BRAVO', codigo: 'AS2', tipoTrabajo: 'AVERÍA', creado: 'usuario', estado: 'FINALIZADO'
  }));
});

await check('TECNICO NO puede crear tickets', async () => {
  const db = asTecnico();
  await assertFails(db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('tickets').doc('nuevo').set({
    tecnico: 'GERARDO MOLERO', codigo: 'AS3', tipoTrabajo: 'AVERÍA', creado: 'tecnico', estado: 'PENDIENTE'
  }));
});

const techPathGerardo = (db) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('technicians').doc('GERARDO-MOLERO');
const techPathReinel = (db) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('technicians').doc('REINEL-BRAVO');
const techsCol = (db) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('technicians');

await check('USUARIO puede togglear "activo" de un técnico', async () => {
  await assertSucceeds(techPathGerardo(asUsuario()).update({ activo: false, activoUpdatedBy: 'usuario', activoUpdatedByRole: 'USUARIO', activoUpdatedAt: Date.now() }));
});

await check('USUARIO NO puede cambiar el color de un técnico', async () => {
  await assertFails(techPathGerardo(asUsuario()).update({ color: 'bg-red-500 text-white' }));
});

await check('TECNICO lee su propio técnico (con where)', async () => {
  await assertSucceeds(techsCol(asTecnico()).where('name', '==', 'GERARDO MOLERO').get());
});

await check('TECNICO NO puede listar todos los técnicos (sin where)', async () => {
  await assertFails(techsCol(asTecnico()).get());
});

await check('TECNICO NO puede leer directo el técnico de otro', async () => {
  await assertFails(techPathReinel(asTecnico()).get());
});

await check('TECNICO puede togglear "activo" de SU PROPIO técnico', async () => {
  await assertSucceeds(techPathGerardo(asTecnico()).update({ activo: false, activoUpdatedBy: 'gerardo', activoUpdatedByRole: 'TECNICO', activoUpdatedAt: Date.now() }));
});

await check('TECNICO NO puede togglear "activo" del técnico de otro', async () => {
  await assertFails(techPathReinel(asTecnico()).update({ activo: false, activoUpdatedBy: 'gerardo', activoUpdatedByRole: 'TECNICO', activoUpdatedAt: Date.now() }));
});

await check('TECNICO NO puede cambiar el color aunque sea su propio técnico', async () => {
  await assertFails(techPathGerardo(asTecnico()).update({ color: 'bg-red-500 text-white' }));
});

// Lo que manda la app al alternar (useTechnicians), cambiando un solo dato en cada caso.
const alternar = (por, rol, extra = {}) => ({ activo: true, activoUpdatedBy: por, activoUpdatedByRole: rol, activoUpdatedAt: Date.now(), ...extra });
const quienesAlternan = () => [[asTecnico(), 'gerardo', 'TECNICO'], [asUsuario(), 'usuario', 'USUARIO']];

await check('alternar técnico: un "activo" que no es sí/no y una hora que no es entera se rechazan (TECNICO y USUARIO)', async () => {
  for (const [db, por, rol] of quienesAlternan()) {
    await assertFails(techPathGerardo(db).update(alternar(por, rol, { activo: 'x' })));
    await assertFails(techPathGerardo(db).update(alternar(por, rol, { activoUpdatedAt: 'ahora' })));
    await assertSucceeds(techPathGerardo(db).update(alternar(por, rol)));
  }
});

await check('alternar técnico: desde la app no se firma como SISTEMA ni con un rol ajeno (TECNICO y USUARIO)', async () => {
  for (const [db, por, rol] of quienesAlternan()) {
    await assertFails(techPathGerardo(db).update(alternar(por, 'SISTEMA', { activo: false })));
    await assertFails(techPathGerardo(db).update(alternar(por, rol === 'TECNICO' ? 'USUARIO' : 'TECNICO', { activo: false })));
  }
});

await check('alternar técnico: no se firma con el usuario de otra persona', async () => {
  await assertFails(techPathGerardo(asTecnico()).update(alternar('usuario', 'TECNICO', { activo: false })));
  await assertFails(techPathGerardo(asUsuario()).update(alternar('admin', 'USUARIO', { activo: false })));
});

await check('alternar técnico: tras el apagado del Worker (SISTEMA) no basta cambiar "activo"; con la firma completa el técnico se reactiva', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => techPathGerardo(ctx.firestore()).update(alternar('Sistema', 'SISTEMA', { activo: false })));
  await assertFails(techPathGerardo(asTecnico()).update({ activo: true }));
  await assertSucceeds(techPathGerardo(asTecnico()).update(alternar('gerardo', 'TECNICO')));
});

await check('ADMIN puede cambiar cualquier campo de un técnico', async () => {
  await assertSucceeds(techPathGerardo(asAdmin()).update({ activo: true, color: 'bg-blue-500 text-white' }));
});

await check('técnico: el ADMIN tampoco pone SISTEMA, ni al crear ni al cambiar', async () => {
  const nuevo = techsCol(asAdmin()).doc('NUEVO SISTEMA');
  await assertFails(nuevo.set({ name: 'NUEVO SISTEMA', color: 'bg-red-500 text-white', ...alternar('admin', 'SISTEMA') }));
  await assertSucceeds(nuevo.set({ name: 'NUEVO SISTEMA', color: 'bg-red-500 text-white', activo: true }));
  await assertFails(nuevo.update({ activoUpdatedByRole: 'SISTEMA' }));
  await assertFails(techPathGerardo(asAdmin()).update(alternar('admin', 'SISTEMA', { activo: false })));
  await assertSucceeds(nuevo.delete());
});

await check('técnico: con SISTEMA ya guardado por el Worker, el ADMIN edita otros campos y alterna firmando como ADMIN', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => techPathGerardo(ctx.firestore()).update(alternar('sistema', 'SISTEMA', { activo: false })));
  await assertSucceeds(techPathGerardo(asAdmin()).update({ color: 'bg-red-500 text-white' }));
  await assertSucceeds(techPathGerardo(asAdmin()).update({ activo: true }));
  await assertSucceeds(techPathGerardo(asAdmin()).update(alternar('admin', 'ADMIN')));
  await assertFails(techPathGerardo(asAdmin()).update({ activoUpdatedByRole: 'SISTEMA' }));
});

const turnoPath = (db) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('config').doc('turnoInstalaciones');

await check('USUARIO puede avanzar el puntero del turno', async () => {
  await assertSucceeds(turnoPath(asUsuario()).update({ turnoActualIndex: 1 }));
});

await check('USUARIO NO puede cambiar el orden del turno', async () => {
  await assertFails(turnoPath(asUsuario()).update({ orden: ['REINEL BRAVO', 'GERARDO MOLERO'] }));
});

await check('TECNICO NO puede tocar el turno de instalaciones', async () => {
  await assertFails(turnoPath(asTecnico()).update({ turnoActualIndex: 1 }));
});

await check('ADMIN puede reordenar el turno de instalaciones', async () => {
  await assertSucceeds(turnoPath(asAdmin()).set({ orden: ['REINEL BRAVO', 'GERARDO MOLERO'], turnoActualIndex: 0, actualizadoPor: 'admin', actualizadoEn: Date.now() }));
});

// --- Formas de pago: todos las leen (el técnico las copia), solo ADMIN las cambia ---
const formasPagoPath = (db) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('config').doc('formasPago');
const formasNuevas = { formas: [{ tipo: 'CUENTA', banco: 'Banesco', numero: '0134-0000-00-0000000000', titular: 'Empresa', rif: 'J-000000000' }], actualizadoEn: 1, actualizadoPor: 'admin' };

await check('TECNICO puede leer las formas de pago', async () => {
  await assertSucceeds(formasPagoPath(asTecnico()).get());
});

await check('TECNICO NO puede modificar las formas de pago', async () => {
  await assertFails(formasPagoPath(asTecnico()).set(formasNuevas));
});

await check('USUARIO NO puede modificar las formas de pago', async () => {
  await assertFails(formasPagoPath(asUsuario()).set(formasNuevas));
});

await check('ADMIN puede guardar las formas de pago', async () => {
  await assertSucceeds(formasPagoPath(asAdmin()).set(formasNuevas));
});

// --- Campos que el TECNICO puede tocar en su propia orden ---
const camposGerardo = (db) => ticketPath(db, 'gerardo-campos');

await check('TECNICO puede pre-finalizar con NAP, potencia, observación e historial', async () => {
  await assertSucceeds(camposGerardo(asTecnico()).update({
    estado: 'PRE-FINALIZADO', nap: 'N10D14', potenciaDbm: -19.5, observacion: 'listo', observacionInterna: false,
    napCoordenadas: '10.1,-71.1', historialEdiciones: [{ detalle: 'creada' }, { detalle: 'prefinalizado' }]
  }));
});

await check('TECNICO puede escribir su observación aparte de la de la oficina', async () => {
  await assertSucceeds(camposGerardo(asTecnico()).update({ observacionTecnico: 'Drop partido, se requiere recablear' }));
});

// El pago del cliente: el técnico deja una copia resumida (pagoCliente) en su orden ya pre-finalizada o finalizada, una sola vez y a su nombre; el documento que manda es el de pagosOrdenes (ver
// test-pagos-cliente-reglas.mjs). Solo el ADMIN (o la oficina) la corrige. No toca el cobro ni el estado.
const pagoCopia = (extra = {}) => ({
  tipo: 'PAGO', pago: { moneda: 'BS', forma: 'Pago móvil', monto: 5696, banco: 'Banesco', titular: '', cuentaEmpresa: '', referencia: '123456', pagadoEn: 1000 },
  nota: 'Pagó en efectivo', compartidoCon: null, monedaDistinta: false, diferencia: false, registradoPor: 'gerardo', registradoEn: 1000, ...extra,
});
const reponerPago = (id) => testEnv.withSecurityRulesDisabled(async (ctx) => ticketPath(ctx.firestore(), id).set({ tecnico: 'GERARDO MOLERO', codigo: id.toUpperCase(), tipoTrabajo: 'AVERÍA', creado: 'usuario', estado: 'FINALIZADO', cobroBs: '5.696', cobroTipo: 'VISITA_TECNICA', finalizadoEn: 1000, observacion: '', historialEdiciones: [{ detalle: 'creada' }] }));
const historialPago = [{ detalle: 'creada' }, { fecha: '10/11/26', operador: 'gerardo', tipo: 'pagoCliente', detalle: 'Pago del cliente: Pago móvil · Banesco · ref. 123456 · 5.696 Bs' }];

await check('TECNICO puede dejar el pago del cliente en una orden ya finalizada, a su nombre', async () => {
  await assertSucceeds(ticketPath(asTecnico(), 'pago-fin').update({ pagoCliente: pagoCopia(), historialEdiciones: historialPago }));
});

await check('TECNICO puede dejar el pago del cliente en una orden pre-finalizada (una instalación lo registra al pre-finalizar)', async () => {
  await assertSucceeds(ticketPath(asTecnico(), 'pago-pre').update({ pagoCliente: pagoCopia({ nota: '' }), historialEdiciones: historialPago }));
});

await check('TECNICO puede dejar "el cliente paga después" y "pagó junto con otra orden"', async () => {
  const despues = { tipo: 'DESPUES', pago: null, nota: 'Paga el viernes', compartidoCon: null, monedaDistinta: false, diferencia: false, registradoPor: 'gerardo', registradoEn: 1000 };
  const junto = { ...despues, tipo: 'JUNTO', nota: 'Pagó junto con AO3.', compartidoCon: { id: 'T0', codigo: 'AO3' } };
  await assertSucceeds(ticketPath(asTecnico(), 'pago-fin-2').update({ pagoCliente: despues, historialEdiciones: historialPago }));
  await reponerPago('pago-fin-2');
  await assertSucceeds(ticketPath(asTecnico(), 'pago-fin-2').update({ pagoCliente: junto, historialEdiciones: historialPago }));
});

await check('TECNICO NO puede dejar el pago en una orden pendiente ni en la de otro técnico', async () => {
  await assertFails(ticketPath(asTecnico(), 'pago-pend').update({ pagoCliente: pagoCopia(), historialEdiciones: historialPago }));
  await assertFails(ticketPath(asTecnico(), 'pago-reinel').update({ pagoCliente: pagoCopia(), historialEdiciones: historialPago }));
});

await check('TECNICO NO puede cambiar el pago una vez registrado (solo el ADMIN lo corrige)', async () => {
  await assertFails(ticketPath(asTecnico(), 'pago-fin').update({ pagoCliente: pagoCopia({ nota: 'Otra nota' }) }));
  await assertFails(ticketPath(asTecnico(), 'pago-fin').update({ pagoCliente: null }));
});

await check('TECNICO NO puede registrar el pago a nombre de otro ni con una forma que no es válida', async () => {
  await reponerPago('pago-fin-2');
  const intento = (pagoCliente) => ticketPath(asTecnico(), 'pago-fin-2').update({ pagoCliente, historialEdiciones: historialPago });
  await assertFails(intento(pagoCopia({ registradoPor: 'otro' })));
  await assertFails(intento(pagoCopia({ tipo: 'OTRO' })));
  await assertFails(intento(pagoCopia({ tipo: 'DESPUES' })));
  await assertFails(intento(pagoCopia({ nota: 'x'.repeat(301) })));
  await assertFails(intento(pagoCopia({ extra: 'no va' })));
  await assertFails(intento(pagoCopia({ pago: { ...pagoCopia().pago, monto: -1 } })));
  await assertFails(intento(pagoCopia({ pago: { ...pagoCopia().pago, forma: 'Cheque' } })));
  await assertFails(intento(pagoCopia({ pago: { ...pagoCopia().pago, referencia: 'x'.repeat(41) } })));
  await assertFails(intento('Pagó en efectivo'));
});

await check('TECNICO NO puede cambiar el cobro ni el estado de una orden finalizada junto con su pago', async () => {
  await assertFails(ticketPath(asTecnico(), 'pago-fin-2').update({ pagoCliente: pagoCopia(), cobroBs: '1' }));
  await assertFails(ticketPath(asTecnico(), 'pago-fin-2').update({ pagoCliente: pagoCopia(), estado: 'PENDIENTE' }));
});

await check('ADMIN puede corregir el pago de una orden finalizada (y USUARIO también: no es parte del cierre)', async () => {
  await assertSucceeds(ticketPath(asAdmin(), 'pago-fin').update({ pagoCliente: pagoCopia({ corregidoPor: 'admin', corregidoEn: 2000, pago: { ...pagoCopia().pago, referencia: '999888' } }) }));
  await assertSucceeds(ticketPath(asUsuario(), 'pago-fin').update({ pagoCliente: pagoCopia({ nota: 'Corregida' }) }));
});

await check('TECNICO puede consultar el cobro de un recableado, pero no responderlo', async () => {
  await assertSucceeds(camposGerardo(asTecnico()).update({ consultaCobro: { metros: 250, pedidaEn: 1000, pedidaPor: 'GERARDO' } }));
  await assertFails(camposGerardo(asTecnico()).update({ respuestaCobro: { metros: 250, exonerado: true, monto: null, en: 2000 } }));
});

await check('ADMIN y USUARIO responden la consulta de cobro', async () => {
  const respuesta = { metros: 250, exonerado: false, valor: 5000, monto: '5.000', moneda: 'BS', por: 'LUIS', en: 2000 };
  await assertSucceeds(camposGerardo(asAdmin()).update({ respuestaCobro: respuesta }));
  await assertSucceeds(camposGerardo(asUsuario()).update({ respuestaCobro: { ...respuesta, valor: 6000, monto: '6.000' } }));
});

// El tipo de visita solo lo cambia el técnico con la orden pendiente (lo manda al pre-finalizar): para los datos de la visita, la orden vuelve a pendiente.
const estadoDeCampos = (estado) => testEnv.withSecurityRulesDisabled(async (ctx) => camposGerardo(ctx.firestore()).update({ estado }));
await estadoDeCampos('PENDIENTE');

await check('TECNICO puede registrar un recableado (metros, conectores, señal 1490 y tipo de visita)', async () => {
  await assertSucceeds(camposGerardo(asTecnico()).update({
    tipoVisita: 'RECABLEADO', metrosCable: 35, conectorExterno: 'VERDE', conectorInterno: 'AZUL', potencia1490Dbm: -23.19
  }));
});

await check('TECNICO puede registrar las cantidades de conectores de una visita de conector', async () => {
  await assertSucceeds(camposGerardo(asTecnico()).update({
    tipoVisita: 'CONECTOR_INTERNO', conectorInterno: '', conectoresUsados: { verde: 2, azul: 1 }
  }));
});

await check('TECNICO NO puede escribir otros campos junto con las cantidades', async () => {
  await assertFails(camposGerardo(asTecnico()).update({ conectoresUsados: { verde: 1, azul: 0 }, tecnico: 'REINEL BRAVO' }));
});

await check('TECNICO puede registrar los datos de la instalación (serial, VLAN, posteadura, metraje, NAP, puerto y puertos disponibles)', async () => {
  await assertSucceeds(camposGerardo(asTecnico()).update({
    instalacion: { serial: 'HWTC1A2B3C4D', vlan: '100', posteadura: ['DM SN N01B01', 'DM SN N01B02'], metraje: 120, nap: 'M05F11', puerto: '3', puertosDisponibles: '6' },
    nap: 'M05F11 - Puerto 3',
  }));
});

await check('TECNICO puede registrar el metraje inicial y final de un recableado', async () => {
  await assertSucceeds(camposGerardo(asTecnico()).update({ tipoVisita: 'RECABLEADO', metrosCable: 35, metrajeInicial: 100, metrajeFinal: 135 }));
});

await check('TECNICO puede registrar el color del conector de una visita de conector', async () => {
  await assertSucceeds(camposGerardo(asTecnico()).update({ tipoVisita: 'CONECTOR_INTERNO', metrosCable: null, conectorExterno: '', conectorInterno: 'AZUL' }));
  await assertSucceeds(camposGerardo(asTecnico()).update({ tipoVisita: 'CONECTOR_EXTERNO', metrosCable: null, conectorExterno: 'VERDE', conectorInterno: '' }));
});

await check('TECNICO puede registrar un cambio de equipo con el serial del equipo nuevo', async () => {
  await assertSucceeds(camposGerardo(asTecnico()).update({ tipoVisita: 'CAMBIO_EQUIPO', serialEquipo: 'HWTC1A2B3C4D', tipoEquipoNuevo: 'MRTV' }));
  await assertSucceeds(camposGerardo(asTecnico()).update({ tipoVisita: 'DROP_ATENUADO', serialEquipo: '', tipoEquipoNuevo: '' }));
});

await check('TECNICO puede registrar una configuración de VLAN con el número de VLAN', async () => {
  await assertSucceeds(camposGerardo(asTecnico()).update({ tipoVisita: 'CONFIG_VLAN', vlanVisita: '100' }));
  await assertSucceeds(camposGerardo(asTecnico()).update({ tipoVisita: 'DROP_ATENUADO', vlanVisita: '' }));
});

await check('TECNICO NO cambia el tipo de visita de una orden ya pre-finalizada, pero puede reenviar el mismo', async () => {
  await estadoDeCampos('PRE-FINALIZADO');
  await assertFails(camposGerardo(asTecnico()).update({ tipoVisita: 'CAMBIO_EQUIPO' }));
  await assertSucceeds(camposGerardo(asTecnico()).update({ tipoVisita: 'DROP_ATENUADO' }));
});

await check('TECNICO puede marcar "en camino", "llegué" y cancelarlo en su orden', async () => {
  await assertSucceeds(camposGerardo(asTecnico()).update({ enCamino: { tecnico: 'GERARDO MOLERO', desde: 1 } }));
  await assertSucceeds(camposGerardo(asTecnico()).update({ enCamino: { tecnico: 'GERARDO MOLERO', desde: 1, llegoEn: 2 } }));
  await assertSucceeds(camposGerardo(asTecnico()).update({ enCamino: null }));
});

await check('TECNICO puede guardar las horas del ciclo (salida, llegada, pre-finalización) como números o null', async () => {
  await assertSucceeds(camposGerardo(asTecnico()).update({ salioEn: 1000, llegoEn: 2000 }));
  await assertSucceeds(camposGerardo(asTecnico()).update({ llegoEn: null }));
  await assertSucceeds(camposGerardo(asTecnico()).update({ salioEn: null, prefinalizadoEn: 3000 }));
});

await check('TECNICO NO puede guardar las horas como texto ni escribir las de asignación', async () => {
  await assertFails(camposGerardo(asTecnico()).update({ salioEn: '1000' }));
  await assertFails(camposGerardo(asTecnico()).update({ asignadoEn: 1000 }));
  await assertFails(camposGerardo(asTecnico()).update({ primerAsignadoEn: 1000 }));
});

await check('TECNICO NO puede marcar "en camino" a nombre de otro técnico', async () => {
  await assertFails(camposGerardo(asTecnico()).update({ enCamino: { tecnico: 'REINEL', desde: 1 } }));
});

await check('TECNICO NO puede marcar "en camino" en la orden de otro técnico', async () => {
  await assertFails(ticketPath(asTecnico(), 'ticket-de-reinel').update({ enCamino: { tecnico: 'GERARDO MOLERO', desde: 1 } }));
});

await check('TECNICO NO puede escribir el cobro ni la fecha de finalización', async () => {
  await assertFails(camposGerardo(asTecnico()).update({ cobroBs: '5.696' }));
  await assertFails(camposGerardo(asTecnico()).update({ finalizadoEn: 1 }));
});

// Escalar a infraestructura: el técnico deja su orden esperando (a su nombre y con motivo); resolverla es de la oficina.
const escalada = (extra = {}) => ({ activa: true, motivo: 'Falta un poste frente a la casa', por: 'gerardo', origen: 'TECNICO', en: 5000, tecnico: 'GERARDO MOLERO', ...extra });
const ordenInfra = (db) => ticketPath(db, 'gerardo-infra');

await check('TECNICO NO puede escribir infraestructura a nombre de otro técnico, como oficina, sin motivo o con campos de más', async () => {
  await assertFails(ordenInfra(asTecnico()).update({ infraestructura: escalada({ tecnico: 'REINEL BRAVO' }) }));
  await assertFails(ordenInfra(asTecnico()).update({ infraestructura: escalada({ origen: 'OFICINA' }) }));
  await assertFails(ordenInfra(asTecnico()).update({ infraestructura: escalada({ motivo: '' }) }));
  await assertFails(ordenInfra(asTecnico()).update({ infraestructura: escalada({ motivo: 'x'.repeat(301) }) }));
  await assertFails(ordenInfra(asTecnico()).update({ infraestructura: escalada({ resultado: 'CERRADA' }) }));
  await assertFails(ordenInfra(asTecnico()).update({ infraestructura: escalada({ activa: false }) }));
  await assertFails(ordenInfra(asTecnico()).update({ infraestructura: escalada({ en: '5000' }) }));
});

await check('TECNICO NO puede escalar una orden ya finalizada ni la de otro técnico', async () => {
  await assertFails(ticketPath(asTecnico(), 'gerardo-finalizado').update({ infraestructura: escalada() }));
  await assertFails(ticketPath(asTecnico(), 'ticket-de-reinel').update({ infraestructura: escalada({ tecnico: 'REINEL BRAVO' }) }));
});

// Por ahora solo la oficina escala: el técnico no puede, ni siquiera con un pedido bien armado. (Para reactivarlo, ver firestore.rules.)
await check('TECNICO NO puede escalar su orden a infraestructura (por ahora solo la oficina)', async () => {
  await assertFails(ordenInfra(asTecnico()).update({
    infraestructura: escalada(), enCamino: null, salioEn: null, llegoEn: null,
    historialEdiciones: [{ detalle: 'creada' }, { tipo: 'infraestructura', detalle: 'Escalada a infraestructura | Motivo: Falta un poste frente a la casa' }]
  }));
});

await check('TECNICO NO puede resolver ni volver a escalar una orden que ya espera a infraestructura', async () => {
  const activa = ticketPath(asTecnico(), 'gerardo-infra-activa');
  await assertFails(activa.update({ infraestructura: { ...escalada(), activa: false, resultado: 'DEVUELTA', resueltaPor: 'gerardo', resueltaEn: 6000 } }));
  await assertFails(activa.update({ infraestructura: escalada({ en: 7000 }) }));
});

await check('ADMIN y USUARIO escalan una orden a infraestructura', async () => {
  const delaOficina = escalada({ origen: 'OFICINA', por: 'ana', tecnico: 'GERARDO MOLERO' });
  await assertSucceeds(ordenInfra(asAdmin()).update({ infraestructura: delaOficina }));
  await assertSucceeds(ticketPath(asUsuario(), 'gerardo-campos').update({ infraestructura: delaOficina }));
});

await check('ADMIN y USUARIO resuelven la escalada: la devuelven al técnico o la cierran como TA', async () => {
  const resuelta = { ...escalada({ tecnico: 'GERARDO MOLERO' }), activa: false, resultado: 'DEVUELTA', resueltaPor: 'ana', resueltaEn: 6000, nota: 'Poste puesto' };
  await assertSucceeds(ticketPath(asAdmin(), 'gerardo-infra-activa').update({ infraestructura: resuelta }));
  await assertSucceeds(ticketPath(asUsuario(), 'gerardo-infra-activa').update({ infraestructura: { ...resuelta, resultado: 'CERRADA' }, estado: 'FINALIZADO', finalizadoEn: 7000 }));
});

// Dos personas finalizando la misma orden: una orden ya FINALIZADA no cambia su cierre (hora de finalización ni cobro).
const cerrada = (db) => ticketPath(db, 'gerardo-finalizado');
await check('una orden ya finalizada NO deja cambiar su hora de finalización ni su cobro (ADMIN ni USUARIO)', async () => {
  for (const db of [asAdmin(), asUsuario()]) {
    await assertFails(cerrada(db).update({ finalizadoEn: 2000 }));
    await assertFails(cerrada(db).update({ cobroBs: '9.999' }));
    await assertFails(cerrada(db).update({ cobroTipo: 'EXONERADO', cobroBs: null }));
    await assertFails(cerrada(db).update({ estado: 'FINALIZADO', finalizadoEn: 3000, cobroBs: '1' }));
  }
});

await check('una orden ya finalizada sí deja corregir lo demás (observación, datos del técnico)', async () => {
  await assertSucceeds(cerrada(asAdmin()).update({ observacion: 'corregida' }));
  await assertSucceeds(cerrada(asUsuario()).update({ finalizadoEn: 1000, cobroBs: '5.696', observacion: 'otra vez' }));
});

await check('finalizar una orden pendiente sigue funcionando (pasa a FINALIZADO con su hora y su cobro)', async () => {
  await assertSucceeds(ticketPath(asAdmin(), 'gerardo-infra').update({ estado: 'FINALIZADO', finalizadoEn: 5000, cobroBs: '5.696', cobroTipo: 'VISITA_TECNICA' }));
});

await check('...y la segunda persona que intenta finalizarla ya no puede cambiar el cierre', async () => {
  await assertFails(ticketPath(asUsuario(), 'gerardo-infra').update({ estado: 'FINALIZADO', finalizadoEn: 5001, cobroBs: '5.696', cobroTipo: 'VISITA_TECNICA' }));
});

// Avisos de "alguien está revisando esta orden"
const aviso = (db, id) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('bloqueosOrden').doc(id);
const avisoDe = (por, extra = {}) => ({ ticketId: 'gerardo-campos', por, nombre: 'Demo', desde: Date.now(), venceEn: Date.now() + 3 * 60000, ...extra });
await check('la oficina crea y renueva su aviso, a su nombre', async () => {
  await assertSucceeds(aviso(asAdmin(), 'gerardo-campos__admin').set(avisoDe('admin')));
  await assertSucceeds(aviso(asAdmin(), 'gerardo-campos__admin').set(avisoDe('admin', { venceEn: Date.now() + 4 * 60000 })));
  await assertSucceeds(aviso(asUsuario(), 'gerardo-campos__usuario').set(avisoDe('usuario')));
});
await check('no se puede avisar a nombre de otro, con otro id, con campos de más ni con un vencimiento de más de 10 minutos', async () => {
  await assertFails(aviso(asAdmin(), 'gerardo-campos__usuario').set(avisoDe('usuario')));
  await assertFails(aviso(asAdmin(), 'gerardo-campos__otro').set(avisoDe('admin')));
  await assertFails(aviso(asAdmin(), 'gerardo-campos__admin').set(avisoDe('admin', { extra: 1 })));
  await assertFails(aviso(asAdmin(), 'gerardo-campos__admin').set(avisoDe('admin', { venceEn: Date.now() + 11 * 60000 })));
  await assertFails(aviso(asAdmin(), 'gerardo-campos__admin').set(avisoDe('admin', { venceEn: 'mañana' })));
});
await check('el TECNICO no lee ni escribe avisos de revisión', async () => {
  await assertFails(aviso(asTecnico(), 'ticket-de-reinel__usuario').get());
  await assertFails(aviso(asTecnico(), 'gerardo-campos__tecnico').set(avisoDe('tecnico')));
});
await check('la oficina lee los avisos de las demás', async () => {
  await assertSucceeds(aviso(asAdmin(), 'ticket-de-reinel__usuario').get());
  await assertSucceeds(aviso(asUsuario(), 'ticket-de-reinel__usuario').get());
});
await check('cada quien borra el suyo; el vigente de otro no se borra, el vencido sí', async () => {
  await assertSucceeds(aviso(asAdmin(), 'gerardo-campos__admin').delete());
  await assertFails(aviso(asAdmin(), 'ticket-de-reinel__usuario').delete());
  await assertSucceeds(aviso(asAdmin(), 'ticket-de-gerardo__usuario').delete());
  await assertSucceeds(aviso(asUsuario(), 'gerardo-campos__usuario').delete());
});
await check('borrar un aviso que ya no existe no da error (si no, el navegador lo reintenta sin fin y cada intento cuesta una lectura); el TECNICO sigue sin poder', async () => {
  await assertSucceeds(aviso(asAdmin(), 'ya-no-existe__admin').delete());
  await assertSucceeds(aviso(asUsuario(), 'ya-no-existe__otro').delete());
  await assertFails(aviso(asTecnico(), 'ya-no-existe__tecnico').delete());
});

// Registro de VN y TA (se llena a mano)
const filaVnTa = (db, id) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('registroVnTa').doc(id);
const filaDe = (por, extra = {}) => ({ codigo: 'VAN01', trabajo: 'VN', tecnico: '', fecha: '2026-10-11', observacion: 'Puertos liberados', operador: 'Renny Cova', creadoPor: por, creadoEn: 1000, actualizadoEn: 1000, ...extra });
await check('la oficina crea filas del registro de VN y TA a su nombre', async () => {
  await assertSucceeds(filaVnTa(asAdmin(), 'VAN01-a').set(filaDe('admin')));
  await assertSucceeds(filaVnTa(asUsuario(), 'TA01-a').set(filaDe('usuario', { codigo: 'TA01', trabajo: 'TA', tecnico: 'Edgar', observacion: 'Apoyo en reparar NAP' })));
});
await check('no se puede registrar a nombre de otro, con un código que no corresponde, con campos de más ni con datos mal formados', async () => {
  await assertFails(filaVnTa(asAdmin(), 'x1').set(filaDe('usuario')));
  await assertFails(filaVnTa(asAdmin(), 'x2').set(filaDe('admin', { codigo: 'TA01' })));
  await assertFails(filaVnTa(asAdmin(), 'x3').set(filaDe('admin', { trabajo: 'TA' })));
  await assertFails(filaVnTa(asAdmin(), 'x4').set(filaDe('admin', { extra: 1 })));
  await assertFails(filaVnTa(asAdmin(), 'x5').set(filaDe('admin', { fecha: '11/10/2026' })));
  await assertFails(filaVnTa(asAdmin(), 'x6').set(filaDe('admin', { trabajo: 'OTRO' })));
  await assertFails(filaVnTa(asAdmin(), 'x7').set(filaDe('admin', { observacion: 'x'.repeat(501) })));
  await assertFails(filaVnTa(asAdmin(), 'x8').set(filaDe('admin', { operador: '' })));
});
await check('el TECNICO y las demás cuentas no leen ni escriben el registro de VN y TA', async () => {
  await assertFails(filaVnTa(asTecnico(), 'VAN01-a').get());
  await assertFails(filaVnTa(asTecnico(), 'x9').set(filaDe('tecnico')));
  await assertFails(filaVnTa(testEnv.authenticatedContext('almacen-uid').firestore(), 'VAN01-a').get());
});
await check('la oficina lee las filas y corrige técnico, fecha y observación, pero no el código, el tipo ni quién lo creó', async () => {
  await assertSucceeds(filaVnTa(asUsuario(), 'VAN01-a').get());
  await assertSucceeds(filaVnTa(asUsuario(), 'VAN01-a').set(filaDe('admin', { tecnico: 'Jose', observacion: 'corregida', actualizadoEn: 2000 })));
  await assertFails(filaVnTa(asUsuario(), 'VAN01-a').set(filaDe('admin', { codigo: 'VAN09' })));
  await assertFails(filaVnTa(asUsuario(), 'VAN01-a').set(filaDe('usuario')));
  await assertFails(filaVnTa(asUsuario(), 'VAN01-a').set(filaDe('admin', { creadoEn: 5 })));
});
await check('borrar una fila: el ADMIN siempre; el USUARIO solo la que él registró', async () => {
  await assertFails(filaVnTa(asUsuario(), 'VAN01-a').delete());
  await assertSucceeds(filaVnTa(asUsuario(), 'TA01-a').delete());
  await assertSucceeds(filaVnTa(asAdmin(), 'VAN01-a').delete());
});

await check('ADMIN y USUARIO pueden marcar la prioridad alta de una orden; el TECNICO no', async () => {
  await assertSucceeds(camposGerardo(asAdmin()).update({ prioridadAlta: true }));
  await assertSucceeds(camposGerardo(asUsuario()).update({ prioridadAlta: false }));
  await assertFails(camposGerardo(asTecnico()).update({ prioridadAlta: true }));
});

await check('TECNICO NO puede cambiar nombre/dirección del cliente', async () => {
  await assertFails(camposGerardo(asTecnico()).update({ nombre: 'OTRO' }));
  await assertFails(camposGerardo(asTecnico()).update({ direccion: 'OTRA' }));
});

await check('TECNICO NO puede borrar entradas del historial', async () => {
  await assertFails(camposGerardo(asTecnico()).update({ historialEdiciones: [{ detalle: 'inventada' }] }));
});

await check('TECNICO NO puede devolver una orden PRE-FINALIZADO a PENDIENTE', async () => {
  await assertFails(camposGerardo(asTecnico()).update({ estado: 'PENDIENTE' }));
});

await check('TECNICO NO puede reabrir una orden FINALIZADO', async () => {
  await assertFails(ticketPath(asTecnico(), 'gerardo-finalizado').update({ estado: 'PENDIENTE' }));
});

await check('TECNICO NO puede inventar un estado', async () => {
  await assertFails(ticketPath(asTecnico(), 'gerardo-finalizado').update({ estado: 'LO-QUE-SEA' }));
});

// --- Contadores del correlativo ---
const counterPath = (db) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('counters').doc('A_O_2026');

await check('USUARIO puede avanzar un contador', async () => {
  await assertSucceeds(counterPath(asUsuario()).update({ ultimo: 6, actualizadoEn: 1 }));
});

await check('TECNICO NO puede tocar los contadores', async () => {
  await assertFails(counterPath(asTecnico()).update({ ultimo: 999999, actualizadoEn: 1 }));
});

await check('Nadie puede hacer retroceder un contador', async () => {
  await assertFails(counterPath(asAdmin()).update({ ultimo: 1, actualizadoEn: 1 }));
});

// --- ALMACEN y PROMOTORA: solo leen, y solo lo que necesitan ---
const asAlmacen = () => testEnv.authenticatedContext('almacen-uid').firestore();
const asPromotora = () => testEnv.authenticatedContext('promotora-uid').firestore();
const asPromotoraOff = () => testEnv.authenticatedContext('promotora-off-uid').firestore();
const datos = (db) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data');
const ticketsInst = (db) => datos(db).collection('tickets').where('tipoTrabajo', '==', 'INSTALACIÓN');

await check('ALMACEN lee todas las órdenes (para contar el material)', async () => {
  await assertSucceeds(datos(asAlmacen()).collection('tickets').get());
});
await check('ALMACEN lee los reportes de cierre y los técnicos', async () => {
  await assertSucceeds(datos(asAlmacen()).collection('reports').get());
  await assertSucceeds(datos(asAlmacen()).collection('technicians').get());
});
await check('ALMACEN NO puede escribir órdenes, reportes ni técnicos', async () => {
  await assertFails(ticketPath(asAlmacen(), 'instalacion-1').update({ observacion: 'x' }));
  await assertFails(datos(asAlmacen()).collection('tickets').doc('nueva').set({ codigo: 'X', tipoTrabajo: 'AVERÍA' }));
  await assertFails(datos(asAlmacen()).collection('reports').doc('reporte-1').update({ total: 9 }));
  await assertFails(datos(asAlmacen()).collection('technicians').doc('GERARDO-MOLERO').update({ activo: false }));
  await assertFails(ticketPath(asAlmacen(), 'instalacion-1').delete());
});
await check('ALMACEN NO lee usuarios ni el historial de instalaciones', async () => {
  await assertFails(datos(asAlmacen()).collection('users').get());
  await assertFails(datos(asAlmacen()).collection('historialInstalaciones').get());
});

// --- INFRAESTRUCTURA: solo lee las instalaciones finalizadas y los reportes de cierre ---
const asInfra = () => testEnv.authenticatedContext('infra-uid').firestore();
const instalacionesInfra = (db) => datos(db).collection('tickets').where('tipoTrabajo', '==', 'INSTALACIÓN').where('estado', '==', 'FINALIZADO');
await check('INFRAESTRUCTURA lee las instalaciones finalizadas y los reportes de cierre', async () => {
  await assertSucceeds(instalacionesInfra(asInfra()).get());
  await assertSucceeds(ticketPath(asInfra(), 'instalacion-final').get());
  await assertSucceeds(datos(asInfra()).collection('reports').where('tipoReporte', '==', 'CIERRE').where('createdAt', '>=', 0).orderBy('createdAt', 'desc').get());
});
await check('INFRAESTRUCTURA NO lee averías ni instalaciones sin finalizar, ni todas las órdenes de golpe', async () => {
  await assertFails(ticketPath(asInfra(), 'averia-los').get());
  await assertFails(ticketPath(asInfra(), 'instalacion-1').get());
  await assertFails(datos(asInfra()).collection('tickets').get());
  await assertFails(ticketsInst(asInfra()).get());
});
await check('INFRAESTRUCTURA NO lee los reportes de cancelados ni técnicos, usuarios, historial ni Finanzas', async () => {
  await assertFails(datos(asInfra()).collection('reports').doc('reporte-cancelados').get());
  await assertFails(datos(asInfra()).collection('reports').get());
  await assertFails(datos(asInfra()).collection('technicians').get());
  await assertFails(datos(asInfra()).collection('users').get());
  await assertFails(datos(asInfra()).collection('historialInstalaciones').get());
  await assertFails(datos(asInfra()).collection('pagosTecnicos').get());
});
await check('INFRAESTRUCTURA NO puede escribir nada', async () => {
  await assertFails(ticketPath(asInfra(), 'instalacion-final').update({ observacion: 'x' }));
  await assertFails(datos(asInfra()).collection('tickets').doc('nueva').set({ codigo: 'X', tipoTrabajo: 'INSTALACIÓN' }));
  await assertFails(datos(asInfra()).collection('reports').doc('reporte-1').update({ total: 9 }));
  await assertFails(ticketPath(asInfra(), 'instalacion-final').delete());
});
await check('INFRAESTRUCTURA marca las instalaciones que ya anotó (solo el campo marcas, en un documento por mes)', async () => {
  const marca = (db, mes) => datos(db).collection('infraAnotadas').doc(mes);
  await assertSucceeds(marca(asInfra(), '2026-10').set({ marcas: { a1: { por: 'infra', en: 1000 } } }, { merge: true }));
  await assertSucceeds(marca(asInfra(), '2026-10').set({ marcas: { a2: { por: 'infra', en: 2000 } } }, { merge: true }));
  await assertSucceeds(marca(asInfra(), '2026-10').get());
  await assertSucceeds(marca(asAdmin(), '2026-10').get());
  await assertFails(marca(asInfra(), '2026-10').set({ marcas: {}, otro: 1 }, { merge: true }));
  await assertFails(marca(asInfra(), '2026-10').set({ marcas: 'x' }));
  await assertFails(marca(asInfra(), 'cualquiera').set({ marcas: {} }));
  await assertFails(marca(asInfra(), '2026-10').delete());
});
await check('Quien no es INFRAESTRUCTURA ni ADMIN no lee ni escribe las marcas de anotadas', async () => {
  const marca = (db) => datos(db).collection('infraAnotadas').doc('2026-10');
  await assertFails(marca(asUsuario()).get());
  await assertFails(marca(asUsuario()).set({ marcas: { a1: true } }, { merge: true }));
  await assertFails(marca(asTecnico()).get());
  await assertFails(marca(testEnv.authenticatedContext('infra-off-uid').firestore()).set({ marcas: {} }, { merge: true }));
});
await check('INFRAESTRUCTURA desactivado no lee nada', async () => {
  await assertFails(instalacionesInfra(testEnv.authenticatedContext('infra-off-uid').firestore()).get());
});

// --- INFRAESTRUCTURA con permiso de historial: lee todas las órdenes, todos los reportes y los técnicos (solo lectura) ---
const asInfraHistorial = () => testEnv.authenticatedContext('infra-historial-uid').firestore();
await check('INFRAESTRUCTURA con permiso de historial lee todas las órdenes, todos los reportes y los técnicos', async () => {
  await assertSucceeds(datos(asInfraHistorial()).collection('tickets').get());
  await assertSucceeds(ticketPath(asInfraHistorial(), 'averia-los').get());
  await assertSucceeds(ticketPath(asInfraHistorial(), 'instalacion-1').get());
  await assertSucceeds(datos(asInfraHistorial()).collection('reports').get());
  await assertSucceeds(datos(asInfraHistorial()).collection('reports').doc('reporte-cancelados').get());
  await assertSucceeds(datos(asInfraHistorial()).collection('reports').orderBy('createdAt', 'desc').limit(30).get());
  await assertSucceeds(datos(asInfraHistorial()).collection('technicians').get());
  await assertSucceeds(datos(asInfraHistorial()).collection('config').doc('tasaBcv').get());
});
await check('INFRAESTRUCTURA con permiso de historial sigue sin leer usuarios, historial de ventas ni Finanzas, y sigue sin escribir', async () => {
  await assertFails(datos(asInfraHistorial()).collection('users').get());
  await assertFails(datos(asInfraHistorial()).collection('historialInstalaciones').get());
  await assertFails(datos(asInfraHistorial()).collection('pagosTecnicos').get());
  await assertFails(ticketPath(asInfraHistorial(), 'instalacion-1').update({ observacion: 'x' }));
  await assertFails(datos(asInfraHistorial()).collection('tickets').doc('nueva').set({ codigo: 'X', tipoTrabajo: 'INSTALACIÓN' }));
  await assertFails(ticketPath(asInfraHistorial(), 'instalacion-1').delete());
  await assertFails(datos(asInfraHistorial()).collection('reports').doc('reporte-1').update({ total: 9 }));
  await assertFails(datos(asInfraHistorial()).collection('technicians').doc('GERARDO MOLERO').update({ activo: false }));
  await assertFails(datos(asInfraHistorial()).collection('users').doc('infra-historial-uid').update({ puedeVerHistorial: false }));
});
await check('El permiso de historial no sirve desactivado, sin ser INFRAESTRUCTURA ni sin marcarlo', async () => {
  await assertFails(datos(testEnv.authenticatedContext('infra-historial-off-uid').firestore()).collection('tickets').get());
  await assertFails(datos(testEnv.authenticatedContext('infra-historial-off-uid').firestore()).collection('reports').get());
  await assertFails(datos(testEnv.authenticatedContext('almacen-con-historial-uid').firestore()).collection('users').get());
  await assertFails(datos(testEnv.authenticatedContext('tecnico-con-historial-uid').firestore()).collection('tickets').get());
  await assertFails(datos(testEnv.authenticatedContext('tecnico-con-historial-uid').firestore()).collection('technicians').get());
  await assertFails(datos(asInfra()).collection('tickets').get());
  await assertFails(datos(asInfra()).collection('technicians').get());
});

const asPromotora2 = () => testEnv.authenticatedContext('promotora2-uid').firestore();
const asPromotoraSin = () => testEnv.authenticatedContext('promotora-sin-uid').firestore();
const susInstalaciones = (db, clave) => ticketsInst(db).where('promotoraClave', '==', clave);
const suHistorial = (db, clave) => datos(db).collection('historialInstalaciones').where('promotoraClave', '==', clave);

await check('PROMOTORA lee sus instalaciones (las de su promotora)', async () => {
  await assertSucceeds(susInstalaciones(asPromotora(), 'sariana').get());
  await assertSucceeds(ticketPath(asPromotora(), 'instalacion-1').get());
});
await check('PROMOTORA solo recibe las suyas en la consulta', async () => {
  const snap = await susInstalaciones(asPromotora(), 'sariana').get();
  if (snap.docs.map((d) => d.id).join() !== 'instalacion-1') throw new Error(`recibió ${snap.docs.map((d) => d.id)}`);
});
await check('PROMOTORA NO lee las instalaciones de otra promotora', async () => {
  await assertFails(ticketPath(asPromotora(), 'instalacion-2').get());
  await assertFails(ticketPath(asPromotora(), 'instalacion-5').get());
  await assertFails(susInstalaciones(asPromotora(), 'alexis anez').get());
  await assertFails(susInstalaciones(asPromotora(), 'maria').get());
});
await check('PROMOTORA NO lee las instalaciones sin promotora (órdenes viejas sin completar)', async () => {
  await assertFails(ticketPath(asPromotora(), 'instalacion-4').get());
  await assertFails(susInstalaciones(asPromotora(), '').get());
});
await check('PROMOTORA NO lee todas las instalaciones ni todas las órdenes', async () => {
  await assertFails(ticketsInst(asPromotora()).get());
  await assertFails(datos(asPromotora()).collection('tickets').get());
});
await check('PROMOTORA NO lee averías', async () => {
  await assertFails(ticketPath(asPromotora(), 'ticket-de-gerardo').get());
});
await check('PROMOTORA con varios nombres lee las de cada uno', async () => {
  await assertSucceeds(susInstalaciones(asPromotora2(), 'alexis anez').get());
  await assertSucceeds(susInstalaciones(asPromotora2(), 'alexis').get());
  await assertSucceeds(ticketPath(asPromotora2(), 'instalacion-3').get());
  await assertFails(susInstalaciones(asPromotora2(), 'sariana').get());
});
await check('PROMOTORA sin nombre asignado no lee nada', async () => {
  await assertFails(susInstalaciones(asPromotoraSin(), 'sariana').get());
  await assertFails(susInstalaciones(asPromotoraSin(), '').get());
  await assertFails(ticketPath(asPromotoraSin(), 'instalacion-1').get());
  await assertFails(suHistorial(asPromotoraSin(), 'sariana').get());
});
await check('PROMOTORA lee el historial de su promotora y no el de otra', async () => {
  await assertSucceeds(suHistorial(asPromotora(), 'sariana').get());
  await assertFails(suHistorial(asPromotora(), 'maria').get());
  await assertFails(datos(asPromotora()).collection('historialInstalaciones').get());
  await assertFails(datos(asPromotora()).collection('historialInstalaciones').doc('hist-otra').get());
});
const asVentas = () => testEnv.authenticatedContext('ventas-uid').firestore();
await check('PROMOTORA de ventas (ve todas) lee las instalaciones de todas las promotoras, sin nombre asignado', async () => {
  const snap = await ticketsInst(asVentas()).get();
  const ids = snap.docs.map((d) => d.id);
  for (const id of ['instalacion-1', 'instalacion-2', 'instalacion-3', 'instalacion-4']) if (!ids.includes(id)) throw new Error(`falta ${id}: recibió ${ids}`);
  await assertSucceeds(ticketPath(asVentas(), 'instalacion-2').get());
  await assertSucceeds(susInstalaciones(asVentas(), 'alexis anez').get());
});
const losDeVentas = (db) => datos(db).collection('tickets').where('tipoTrabajo', '==', 'AVERÍA').where('falla', '==', 'LOS');
await check('PROMOTORA de ventas lee también las averías LOS (y solo esas)', async () => {
  const snap = await losDeVentas(asVentas()).get();
  if (snap.docs.map((d) => d.id).join() !== 'averia-los') throw new Error(`recibió ${snap.docs.map((d) => d.id)}`);
  await assertSucceeds(ticketPath(asVentas(), 'averia-los').get());
  await assertFails(ticketPath(asVentas(), 'averia-otra').get());
  await assertFails(datos(asVentas()).collection('tickets').where('tipoTrabajo', '==', 'AVERÍA').get());
});
await check('Una PROMOTORA normal NO lee averías LOS', async () => {
  await assertFails(losDeVentas(asPromotora()).get());
  await assertFails(ticketPath(asPromotora(), 'averia-los').get());
});
await check('PROMOTORA de ventas lee todo el historial de instalaciones', async () => {
  await assertSucceeds(datos(asVentas()).collection('historialInstalaciones').get());
  await assertSucceeds(datos(asVentas()).collection('historialInstalaciones').doc('hist-otra').get());
});
await check('PROMOTORA de ventas SOLO ve instalaciones y LOS: ni otras averías ni todas las órdenes, reportes, técnicos ni usuarios', async () => {
  await assertFails(ticketPath(asVentas(), 'ticket-de-gerardo').get());
  await assertFails(datos(asVentas()).collection('tickets').get());
  await assertFails(datos(asVentas()).collection('reports').get());
  await assertFails(datos(asVentas()).collection('technicians').get());
  await assertFails(datos(asVentas()).collection('users').get());
});
await check('PROMOTORA de ventas NO puede escribir nada (solo lectura)', async () => {
  await assertFails(ticketPath(asVentas(), 'instalacion-1').update({ observacion: 'x' }));
  await assertFails(datos(asVentas()).collection('tickets').doc('nueva').set({ codigo: 'X', tipoTrabajo: 'INSTALACIÓN' }));
  await assertFails(datos(asVentas()).collection('historialInstalaciones').doc('hist-1').update({ estado: 'CANCELADO' }));
});
await check('El "ve todas" no se lo puede dar nadie a sí mismo ni cambiarse el rol', async () => {
  await assertFails(datos(asPromotora()).collection('users').doc('promotora-uid').update({ verTodasInstalaciones: true }));
  await assertFails(datos(asVentas()).collection('users').doc('ventas-uid').update({ role: 'ADMIN' }));
});
await check('PROMOTORA NO lee reportes, técnicos ni usuarios', async () => {
  await assertFails(datos(asPromotora()).collection('reports').get());
  await assertFails(datos(asPromotora()).collection('technicians').get());
  await assertFails(datos(asPromotora()).collection('users').get());
});
await check('PROMOTORA NO puede escribir nada', async () => {
  await assertFails(ticketPath(asPromotora(), 'instalacion-1').update({ observacion: 'x' }));
  await assertFails(datos(asPromotora()).collection('tickets').doc('nueva').set({ codigo: 'X', tipoTrabajo: 'INSTALACIÓN' }));
  await assertFails(datos(asPromotora()).collection('historialInstalaciones').doc('hist-1').update({ estado: 'CANCELADO' }));
  await assertFails(datos(asPromotora()).collection('historialInstalaciones').doc('nuevo').set({ codigo: 'X' }));
  await assertFails(datos(asPromotora()).collection('counters').doc('A_O_2026').update({ ultimo: 7, actualizadoEn: 1 }));
});
// --- PROMOTORA con permiso de crear ventas: solo instalaciones pendientes, sin técnico y a nombre de su promotor ---
const asCreadora = () => testEnv.authenticatedContext('creadora-uid').firestore();
const asVentasCrea = () => testEnv.authenticatedContext('ventas-crea-uid').firestore();
const ventaValida = (extra = {}) => ({
  fecha: '19/10/2026', fechaProgramada: '', codigo: 'IO', nombre: 'Ana Pérez', cedula: '12.345.678', tipoDocumento: 'V', direccion: 'Av. 5',
  telefono: '0414-1234567', nap: '', napCoordenadas: '', ubicacion: '', tipoTrabajo: 'INSTALACIÓN', falla: 'MRTV', tecnico: '', observacion: '',
  observacionInterna: false, estado: 'PENDIENTE', plantillaOriginal: 'texto', promotora: 'Sariana', promotoraClave: 'sariana', creado: 'sariana',
  creadoNombre: 'Sariana', createdAt: 1, historialEdiciones: [], isAsignado: false, ventaPromotora: true,
  planId: 'plan-100', planNombre: 'Plan 100 megas', costoInstalacion: 30, costoMoneda: 'USD', ...extra,
});
const ventaSin = (campo) => {
  const venta = ventaValida();
  delete venta[campo];
  return venta;
};
const nuevaVenta = (db, id = 'venta-nueva') => datos(db).collection('tickets').doc(id);

await check('PROMOTORA con permiso crea una venta a nombre de su promotor y la puede leer', async () => {
  await assertSucceeds(nuevaVenta(asCreadora()).set(ventaValida()));
  await assertSucceeds(susInstalaciones(asCreadora(), 'sariana').get());
});
await check('PROMOTORA con permiso NO crea ventas de otro promotor, ni a nombre de otro usuario', async () => {
  await assertFails(nuevaVenta(asCreadora(), 'v2').set(ventaValida({ promotora: 'Maria', promotoraClave: 'maria' })));
  await assertFails(nuevaVenta(asCreadora(), 'v3').set(ventaValida({ creado: 'otra' })));
  await assertFails(nuevaVenta(asCreadora(), 'v4').set(ventaValida({ promotoraClave: '' })));
});
await check('PROMOTORA con permiso solo crea instalaciones pendientes, sin técnico y sin campos de más', async () => {
  await assertFails(nuevaVenta(asCreadora(), 'v5').set(ventaValida({ tipoTrabajo: 'AVERÍA', falla: 'LOS' })));
  await assertFails(nuevaVenta(asCreadora(), 'v6').set(ventaValida({ estado: 'FINALIZADO' })));
  await assertFails(nuevaVenta(asCreadora(), 'v7').set(ventaValida({ tecnico: 'GERARDO MOLERO', ventaTecnico: 'GERARDO MOLERO', ventaTecnicoId: 'NO-EXISTE' })));
  await assertFails(nuevaVenta(asCreadora(), 'v8').set(ventaValida({ cobroBs: 100 })));
  await assertFails(nuevaVenta(asCreadora(), 'v9').set(ventaValida({ instalacion: { serial: 'X' } })));
  await assertFails(nuevaVenta(asCreadora(), 'v10').set(ventaValida({ codigo: 'IO15' })));
  await assertFails(nuevaVenta(asCreadora(), 'v11').set(ventaValida({ isAsignado: true })));
  // Toda venta de una promotora lleva su marca (con ella la oficina recibe el aviso de nueva venta).
  await assertFails(nuevaVenta(asCreadora(), 'v12').set(ventaValida({ ventaPromotora: false })));
});
await check('PROMOTORA con permiso crea la venta con una observación (interna), de hasta 500 letras y solo texto', async () => {
  await assertSucceeds(nuevaVenta(asCreadora(), 'vo1').set(ventaValida({ observacion: 'Prefiere la visita en la tarde', observacionInterna: true })));
  await assertSucceeds(nuevaVenta(asCreadora(), 'vo2').set(ventaValida({ observacion: 'x'.repeat(500), observacionInterna: true })));
  await assertFails(nuevaVenta(asCreadora(), 'vo3').set(ventaValida({ observacion: 'x'.repeat(501), observacionInterna: true })));
  await assertFails(nuevaVenta(asCreadora(), 'vo4').set(ventaValida({ observacion: 123 })));
  await assertFails(nuevaVenta(asCreadora(), 'vo5').set(ventaValida({ observacion: ['a'] })));
});
await check('PROMOTORA con permiso crea la venta con un plan del tabulador y el monto que ella escribe, en USD o BS', async () => {
  await assertSucceeds(nuevaVenta(asCreadora(), 'vc1').set(ventaValida()));
  await assertSucceeds(nuevaVenta(asCreadora(), 'vc2').set(ventaValida({ planId: 'plan-600', planNombre: 'Plan 600 megas', costoInstalacion: 1500.5, costoMoneda: 'BS' })));
  await assertSucceeds(nuevaVenta(asVentasCrea(), 'vc3').set(ventaValida({ creado: 'ventas' })));
  let n = 0;
  for (const extra of [{ costoInstalacion: 0.01 }, { costoInstalacion: 1 }, { costoInstalacion: 45.75, costoMoneda: 'BS' }, { costoInstalacion: 999999999, costoMoneda: 'BS' }]) {
    await assertSucceeds(nuevaVenta(asCreadora(), `vc-monto-${n++}`).set(ventaValida(extra)));
  }
});
await check('PROMOTORA con permiso NO crea la venta sin plan, sin monto o sin moneda', async () => {
  let n = 0;
  for (const campo of ['planId', 'planNombre', 'costoInstalacion', 'costoMoneda']) {
    await assertFails(nuevaVenta(asCreadora(), `vp-falta-${n++}`).set(ventaSin(campo)));
  }
});
await check('PROMOTORA con permiso NO crea la venta con un monto en cero, negativo, que no es número o pasado del tope', async () => {
  let n = 0;
  for (const costoInstalacion of [0, -10, '30', '', null, true, [30], { monto: 30 }, 999999999.5, 1000000000, NaN, Infinity]) {
    await assertFails(nuevaVenta(asCreadora(), `vp-monto-${n++}`).set(ventaValida({ costoInstalacion })));
  }
});
await check('PROMOTORA con permiso NO crea la venta con otra moneda ni con un nombre que no es el del plan', async () => {
  let n = 0;
  for (const extra of [{ costoMoneda: 'EUR' }, { costoMoneda: 'usd' }, { costoMoneda: '' }, { costoMoneda: null }, { costoMoneda: ['USD'] },
    { planNombre: 'Otro nombre' }, { planNombre: '' }, { planNombre: null },
    // El nombre de un plan con el id de otro tampoco vale.
    { planId: 'plan-600' }]) {
    await assertFails(nuevaVenta(asCreadora(), `vp-otro-${n++}`).set(ventaValida(extra)));
  }
});
await check('PROMOTORA con permiso NO crea la venta con un plan que no existe o con un planId raro', async () => {
  await assertFails(nuevaVenta(asCreadora(), 'vi1').set(ventaValida({ planId: 'no-existe' })));
  await assertFails(nuevaVenta(asCreadora(), 'vi2').set(ventaValida({ planId: '' })));
  await assertFails(nuevaVenta(asCreadora(), 'vi3').set(ventaValida({ planId: 5 })));
  await assertFails(nuevaVenta(asCreadora(), 'vi4').set(ventaValida({ planId: 'x'.repeat(101) })));
  await assertFails(nuevaVenta(asCreadora(), 'vi5').set(ventaValida({ planId: 'plan-100/otros/escondido', planNombre: 'Plan inventado' })));
  await assertFails(nuevaVenta(asCreadora(), 'vi6').set(ventaValida({ planId: '../planes/plan-100' })));
});
await check('PROMOTORA con permiso crea la venta con un plan viejo que todavía trae precio, con cualquier monto', async () => {
  await assertSucceeds(nuevaVenta(asCreadora(), 'vl1').set(ventaValida({ planId: 'plan-viejo', planNombre: 'Plan viejo', costoInstalacion: 55, costoMoneda: 'BS' })));
});
await check('PROMOTORA con permiso crea la venta sin nota del monto o con una de hasta 300 letras (junto a la observación y el técnico)', async () => {
  await assertSucceeds(nuevaVenta(asCreadora(), 'vn1').set(ventaValida({ costoNota: 'Paga la mitad al instalar' })));
  await assertSucceeds(nuevaVenta(asCreadora(), 'vn2').set(ventaValida({ costoNota: 'x'.repeat(300), observacion: 'x'.repeat(500), observacionInterna: true, tecnico: 'EDGAR MONTERO', ventaTecnico: 'EDGAR MONTERO', ventaTecnicoId: 'EDGAR MONTERO' })));
  await assertSucceeds(nuevaVenta(asVentasCrea(), 'vn3').set(ventaValida({ creado: 'ventas', costoNota: '' })));
});
await check('PROMOTORA con permiso NO crea la venta con una nota del monto de más de 300 letras o que no es texto', async () => {
  let n = 0;
  for (const costoNota of ['x'.repeat(301), 123, true, null, ['a'], { a: 1 }]) {
    await assertFails(nuevaVenta(asCreadora(), `vn-mala-${n++}`).set(ventaValida({ costoNota })));
  }
});
await check('PROMOTORA con permiso crea la venta con el técnico de la plantilla, marcada como venta suya', async () => {
  await assertSucceeds(nuevaVenta(asCreadora(), 'venta-con-tecnico').set(ventaValida({ tecnico: 'EDGAR MONTERO', ventaTecnico: 'EDGAR MONTERO', ventaTecnicoId: 'EDGAR MONTERO' })));
  // No depende de cómo se llame el documento del técnico (ids con guion de datos viejos o de pruebas).
  await assertSucceeds(nuevaVenta(asCreadora(), 'venta-con-tecnico-2').set(ventaValida({ tecnico: 'GERARDO MOLERO', ventaTecnico: 'GERARDO MOLERO', ventaTecnicoId: 'GERARDO-MOLERO' })));
});
await check('PROMOTORA con permiso NO asigna un técnico que no es el de la plantilla (inexistente, sin marca de venta o marca distinta)', async () => {
  await assertFails(nuevaVenta(asCreadora(), 'vt1').set(ventaValida({ tecnico: 'NADIE', ventaTecnico: 'NADIE', ventaTecnicoId: 'NADIE' })));
  await assertFails(nuevaVenta(asCreadora(), 'vt2').set(ventaValida({ tecnico: 'EDGAR MONTERO' })));
  await assertFails(nuevaVenta(asCreadora(), 'vt3').set(ventaValida({ tecnico: 'EDGAR MONTERO', ventaTecnico: 'REINEL BRAVO', ventaTecnicoId: 'EDGAR MONTERO' })));
  await assertFails(nuevaVenta(asCreadora(), 'vt4').set(ventaValida({ ventaTecnico: 'EDGAR MONTERO', ventaTecnicoId: 'EDGAR MONTERO' })));
  // El documento tiene que ser el de ese técnico: el id de otro con el nombre de este no vale.
  await assertFails(nuevaVenta(asCreadora(), 'vt5').set(ventaValida({ tecnico: 'EDGAR MONTERO', ventaTecnico: 'EDGAR MONTERO', ventaTecnicoId: 'REINEL-BRAVO' })));
});
await check('PROMOTORA con permiso lee los técnicos (para emparejar la plantilla); sin permiso no', async () => {
  await assertSucceeds(datos(asCreadora()).collection('technicians').get());
  await assertFails(datos(asPromotora()).collection('technicians').get());
  await assertFails(datos(asVentas()).collection('technicians').get());
});
await check('PROMOTORA con permiso NO edita ni borra órdenes, ni toca los contadores', async () => {
  await assertFails(ticketPath(asCreadora(), 'venta-nueva').update({ observacion: 'x' }));
  await assertFails(ticketPath(asCreadora(), 'venta-nueva').delete());
  await assertFails(datos(asCreadora()).collection('counters').doc('I_O_2026').set({ ultimo: 1, actualizadoEn: 1 }));
});
// --- Reconexión que carga la promotora: código "A.." sin número, sin técnico, sin monto, con plan y a nombre de su promotor ---
const reconexionValida = (extra = {}) => {
  const r = ventaValida({ tipoTrabajo: 'RECONEXIÓN', falla: 'RECONEXIÓN', codigo: 'AO' });
  delete r.costoInstalacion;
  delete r.costoMoneda;
  return { ...r, ...extra };
};
const ventasDeTipos = (db, clave) => datos(db).collection('tickets').where('tipoTrabajo', 'in', ['INSTALACIÓN', 'RECONEXIÓN']).where('promotoraClave', '==', clave);
await check('PROMOTORA con permiso crea una reconexión con plan y sin monto, y la puede leer', async () => {
  await assertSucceeds(nuevaVenta(asCreadora(), 'rx-1').set(reconexionValida()));
  await assertSucceeds(nuevaVenta(asVentasCrea(), 'rx-2').set(reconexionValida({ promotora: 'Maria', promotoraClave: 'maria', creado: 'ventas' })));
  await assertSucceeds(ventasDeTipos(asCreadora(), 'sariana').get());
  await assertSucceeds(datos(asVentas()).collection('tickets').where('tipoTrabajo', 'in', ['INSTALACIÓN', 'RECONEXIÓN']).get());
});
await check('PROMOTORA sin "ve todas" NO lee las reconexiones de otro promotor', async () => {
  await assertFails(ventasDeTipos(asCreadora(), 'maria').get());
});
await check('PROMOTORA NO crea una reconexión sin plan, con monto, con técnico, con número, con otra falla o de otro promotor', async () => {
  let n = 0;
  for (const mala of [
    (() => { const r = reconexionValida(); delete r.planId; return r; })(),
    (() => { const r = reconexionValida(); delete r.planNombre; return r; })(),
    reconexionValida({ planNombre: 'Otro nombre' }),
    reconexionValida({ planId: 'no-existe' }),
    reconexionValida({ costoInstalacion: 30, costoMoneda: 'USD' }),
    reconexionValida({ costoNota: 'algo' }),
    reconexionValida({ tecnico: 'EDGAR MONTERO', ventaTecnico: 'EDGAR MONTERO', ventaTecnicoId: 'EDGAR MONTERO' }),
    reconexionValida({ codigo: 'AO15' }),
    reconexionValida({ codigo: 'IO' }),
    reconexionValida({ falla: 'MRTV' }),
    reconexionValida({ promotora: 'Maria', promotoraClave: 'maria' }),
    reconexionValida({ promotoraClave: '' }),
    reconexionValida({ estado: 'FINALIZADO' }),
    // Una instalación no puede llevar el código de reconexión.
    ventaValida({ codigo: 'AO' }),
  ]) {
    const caso = n++;
    await assertFails(nuevaVenta(asCreadora(), `rx-mala-${caso}`).set(mala)).catch((err) => { throw new Error(`caso ${caso}: ${err.message}`); });
  }
});
await check('PROMOTORA sin permiso de crear ventas NO crea reconexiones', async () => {
  await assertFails(nuevaVenta(asPromotora(), 'rx-sin-permiso').set(reconexionValida()));
});
await check('PROMOTORA de ventas con permiso crea ventas de cualquier promotor', async () => {
  await assertSucceeds(nuevaVenta(asVentasCrea(), 'venta-de-maria').set(ventaValida({ promotora: 'Maria', promotoraClave: 'maria', creado: 'ventas' })));
  await assertFails(nuevaVenta(asVentasCrea(), 'venta-ajena').set(ventaValida({ promotora: 'Maria', promotoraClave: 'maria', creado: 'otra' })));
});
await check('PROMOTORA sin el permiso (aunque vea todas) NO crea ventas', async () => {
  await assertFails(nuevaVenta(asPromotora(), 'sin-permiso').set(ventaValida()));
  await assertFails(nuevaVenta(asVentas(), 'sin-permiso-2').set(ventaValida({ creado: '' })));
});
await check('El permiso de crear ventas no se lo puede dar nadie a sí mismo', async () => {
  await assertFails(datos(asPromotora()).collection('users').doc('promotora-uid').update({ puedeCrearVentas: true }));
});

// --- Tabulador de planes (solo el nombre): lo llevan el ADMIN y ventas (PROMOTORA que ve todas) ---
const asVentasPlanes = () => testEnv.authenticatedContext('ventas-planes-uid').firestore();
const asVentasOff = () => testEnv.authenticatedContext('ventas-off-uid').firestore();
const planDoc = (db, id) => datos(db).collection('planes').doc(id);
const planDe = (actualizadoPor, extra = {}) => ({ nombre: 'Plan 200 megas', actualizadoPor, actualizadoEn: 1, ...extra });

await check('Planes: ventas y el ADMIN crean, cambian y borran, a su nombre', async () => {
  for (const [db, usuario, id] of [[asVentasPlanes(), 'ventas-planes', 'nuevo-ventas'], [asAdmin(), 'admin', 'nuevo-admin']]) {
    await assertSucceeds(planDoc(db, id).set(planDe(usuario)));
    await assertSucceeds(planDoc(db, id).update({ nombre: 'Plan 300 megas', actualizadoEn: 2 }));
    await assertSucceeds(planDoc(db, id).set(planDe(usuario, { nombre: 'x'.repeat(80) })));
    await assertSucceeds(planDoc(db, id).delete());
  }
});
await check('Planes: una PROMOTORA que no ve todas, USUARIO, TECNICO y ventas deshabilitada no escriben ni borran', async () => {
  for (const [db, usuario] of [[asCreadora(), 'sariana'], [asUsuario(), 'usuario'], [asTecnico(), 'gerardo'], [asVentasOff(), 'ventas-off']]) {
    await assertFails(planDoc(db, 'ajeno').set(planDe(usuario)));
    await assertFails(planDoc(db, 'plan-100').update({ nombre: 'Cambiado', actualizadoPor: usuario }));
    await assertFails(planDoc(db, 'plan-100').delete());
  }
});
await check('Planes: los leen (uno y la lista) el ADMIN, USUARIO y cualquier PROMOTORA; TECNICO, ALMACEN y los deshabilitados no', async () => {
  for (const db of [asAdmin(), asUsuario(), asPromotora(), asVentasPlanes()]) {
    await assertSucceeds(planDoc(db, 'plan-100').get());
    await assertSucceeds(datos(db).collection('planes').get());
  }
  for (const db of [asTecnico(), asAlmacen(), asVentasOff(), asPromotoraOff()]) {
    await assertFails(planDoc(db, 'plan-100').get());
    await assertFails(datos(db).collection('planes').get());
  }
});
await check('Planes: nombre, campos (también el costo y la moneda de antes) o autor mal puestos se rechazan al crear y al cambiar', async () => {
  const malos = [
    { nombre: '' }, { nombre: 'x'.repeat(81) }, { nombre: 5 },
    { costo: 45 }, { moneda: 'USD' }, { costo: 45, moneda: 'USD' }, { costo: null },
    { extra: 1 }, { actualizadoPor: 'admin' }, { actualizadoPor: 5 }, { actualizadoEn: 'ayer' },
  ].map((extra) => planDe('ventas-planes', extra));
  for (const campo of ['nombre', 'actualizadoPor', 'actualizadoEn']) {
    const plan = planDe('ventas-planes');
    delete plan[campo];
    malos.push(plan);
  }
  let n = 0;
  for (const plan of malos) await assertFails(planDoc(asVentasPlanes(), `malo-${n++}`).set(plan));
  await assertSucceeds(planDoc(asVentasPlanes(), 'para-cambiar').set(planDe('ventas-planes')));
  for (const plan of malos) await assertFails(planDoc(asVentasPlanes(), 'para-cambiar').set(plan));
  // El cambio parcial de otro autor deja el nombre del anterior: se rechaza.
  await assertFails(planDoc(asAdmin(), 'para-cambiar').update({ nombre: 'Plan 60 megas' }));
});
await check('Planes: uno viejo con costo y moneda no admite un cambio parcial y sí reemplazarlo entero con la forma nueva', async () => {
  await assertFails(planDoc(asVentasPlanes(), 'plan-viejo').update({ nombre: 'Plan renovado', actualizadoPor: 'ventas-planes', actualizadoEn: 2 }));
  await assertSucceeds(planDoc(asVentasPlanes(), 'plan-viejo').set(planDe('ventas-planes', { nombre: 'Plan renovado', actualizadoEn: 2 })));
  await assertSucceeds(nuevaVenta(asCreadora(), 'vl2').set(ventaValida({ planId: 'plan-viejo', planNombre: 'Plan renovado' })));
});
await check('El plan, el monto y su nota de una instalación no los cambia ni la PROMOTORA que la vendió ni el TECNICO que la tiene', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ticketPath(ctx.firestore(), 'venta-con-plan').set(ventaValida({ tecnico: 'GERARDO MOLERO', ventaTecnico: 'GERARDO MOLERO', isAsignado: true }));
  });
  await assertSucceeds(ticketPath(asTecnico(), 'venta-con-plan').update({ observacionTecnico: 'ok' }));
  for (const cambio of [{ planId: 'plan-600' }, { planNombre: 'Plan inventado' }, { costoInstalacion: 1 }, { costoMoneda: 'BS' }, { costoNota: 'otra' }]) {
    await assertFails(ticketPath(asTecnico(), 'venta-con-plan').update(cambio));
    await assertFails(ticketPath(asCreadora(), 'venta-con-plan').update(cambio));
    await assertFails(ticketPath(asVentasCrea(), 'venta-con-plan').update(cambio));
  }
});

await check('Una PROMOTORA deshabilitada no lee nada', async () => {
  await assertFails(susInstalaciones(asPromotoraOff(), 'sariana').get());
  await assertFails(suHistorial(asPromotoraOff(), 'sariana').get());
});
await check('ADMIN y USUARIO con permiso de cierre escriben el historial; USUARIO sin permiso no', async () => {
  await assertSucceeds(datos(asAdmin()).collection('historialInstalaciones').doc('hist-2').set({ codigo: 'IO2', estado: 'CANCELADO', archivadoEn: Date.now() }));
  await assertFails(datos(asUsuario()).collection('historialInstalaciones').doc('hist-3').set({ codigo: 'IO3' }));
});
await check('Los roles de siempre siguen leyendo igual (TECNICO solo lo suyo)', async () => {
  await assertSucceeds(datos(asUsuario()).collection('tickets').get());
  await assertFails(datos(asTecnico()).collection('tickets').get());
  await assertFails(datos(asTecnico()).collection('reports').get());
});

// --- Registro de estaciones (src/hooks/useEstacion.js): cada quien reporta la suya; solo lfernandez las ve ---
const asLfEstaciones = () => testEnv.authenticatedContext('lfernandez-uid').firestore();
const estacion = (db, id) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('estaciones').doc(id);
const reporteDe = (uid, usuario, id, extra = {}) => ({
  estacionId: id, uid, usuario, nombre: 'Demo', rol: 'ADMIN', equipo: { sistema: 'Windows', navegador: 'Edge', movil: false, pantalla: '1366x768', instalada: false },
  build: 'b1', abiertaEn: 1, ultimaSenal: 2, visible: true, conectada: true,
  ventana: { desde: 1, hasta: 2, lecturas: 10, porColeccion: { tickets: 8, config: 2 }, escrituras: 1, escriturasPorColeccion: { estaciones: 1 }, rechazadas: 0, erroresEscucha: 0, errores: {}, suscripciones: 20, erroresApp: 0, automaticasIntentadas: 0, automaticasFallidas: 0 },
  total: { lecturas: 10, escrituras: 1, rechazadas: 0, erroresEscucha: 0, suscripciones: 20, erroresApp: 0, automaticasIntentadas: 0, automaticasFallidas: 0 },
  escuchadoresActivos: 20, ultimoError: '', cortacircuitos: false, automaticasPausadas: false, anomalia: '', reloj: firebase.firestore.FieldValue.serverTimestamp(), ...extra,
});
await check('cada sesión reporta su estación a su nombre (cualquier rol activo) y la vuelve a reportar', async () => {
  await assertSucceeds(estacion(asAdmin(), 'estacionadmin01').set(reporteDe('admin-uid', 'admin', 'estacionadmin01')));
  await assertSucceeds(estacion(asAdmin(), 'estacionadmin01').set(reporteDe('admin-uid', 'admin', 'estacionadmin01', { ultimaSenal: 3 })));
  await assertSucceeds(estacion(asUsuario(), 'estacionusuario1').set(reporteDe('usuario-uid', 'usuario', 'estacionusuario1')));
  await assertSucceeds(estacion(asTecnico(), 'estaciontecnico1').set(reporteDe('tecnico-uid', 'gerardo', 'estaciontecnico1', { rol: 'TECNICO' })));
});
await check('no se reporta a nombre de otro, con otro id, con campos de más, con datos inválidos ni con una hora del servidor falsa', async () => {
  await assertFails(estacion(asUsuario(), 'estacionfalsa01').set(reporteDe('admin-uid', 'admin', 'estacionfalsa01')));
  await assertFails(estacion(asUsuario(), 'estacionfalsa02').set(reporteDe('usuario-uid', 'admin', 'estacionfalsa02')));
  await assertFails(estacion(asUsuario(), 'estacionfalsa03').set(reporteDe('usuario-uid', 'usuario', 'otraestacion000')));
  await assertFails(estacion(asUsuario(), 'CON-MAYUSCULAS').set(reporteDe('usuario-uid', 'usuario', 'CON-MAYUSCULAS')));
  await assertFails(estacion(asUsuario(), 'estacionfalsa04').set(reporteDe('usuario-uid', 'usuario', 'estacionfalsa04', { extra: 1 })));
  await assertFails(estacion(asUsuario(), 'estacionfalsa05').set(reporteDe('usuario-uid', 'usuario', 'estacionfalsa05', { anomalia: 'x'.repeat(601) })));
  await assertFails(estacion(asUsuario(), 'estacionfalsa06').set(reporteDe('usuario-uid', 'usuario', 'estacionfalsa06', { equipo: { sistema: 'X', otra: 1 } })));
  await assertFails(estacion(asUsuario(), 'estacionfalsa07').set(reporteDe('usuario-uid', 'usuario', 'estacionfalsa07', { reloj: 12345 })));
  await assertFails(estacion(asUsuario(), 'estacionfalsa08').set(reporteDe('usuario-uid', 'usuario', 'estacionfalsa08', { ventana: { desde: 1, hasta: 2, lecturas: 1, porColeccion: {}, extra: 1 } })));
});
// --- Asignación automática: el reclamo de cada orden (asignacionesAutomaticas/{id}) solo se crea, y solo lo hace un ADMIN ---
const reclamo = (db, id) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('asignacionesAutomaticas').doc(id);
await check('asignación automática: el ADMIN reclama una orden una sola vez; nadie más, y no se puede cambiar', async () => {
  const datos = { tecnico: 'ABRAHAM', por: 'lfernandez', en: Date.now() };
  await assertSucceeds(reclamo(asAdmin(), 'ord-auto-1').set(datos));
  await assertFails(reclamo(asAdmin(), 'ord-auto-1').set({ ...datos, tecnico: 'EDGAR' }));
  await assertFails(reclamo(asAdmin(), 'ord-auto-1').update({ tecnico: 'EDGAR' }));
  await assertFails(reclamo(asAdmin(), 'ord-auto-2').set({ ...datos, extra: 1 }));
  await assertFails(reclamo(asAdmin(), 'ord-auto-2').set({ ...datos, tecnico: '' }));
  await assertFails(reclamo(asAdmin(), 'ord-auto-2').set({ ...datos, en: 'ahora' }));
  await assertFails(reclamo(asUsuario(), 'ord-auto-3').set(datos));
  await assertFails(reclamo(asTecnico(), 'ord-auto-3').set(datos));
  await assertSucceeds(reclamo(asAdmin(), 'ord-auto-1').get());
  await assertFails(reclamo(asUsuario(), 'ord-auto-1').get());
  await assertFails(reclamo(asUsuario(), 'ord-auto-1').delete());
  await assertSucceeds(reclamo(asAdmin(), 'ord-auto-1').delete());
  await assertSucceeds(reclamo(asAdmin(), 'ord-auto-1').set(datos));
});
await check('asignación automática: el interruptor lo cambia el ADMIN; el USUARIO solo mueve el puntero del turno', async () => {
  const turno = (db) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('config').doc('turnoInstalaciones');
  await assertSucceeds(turno(asAdmin()).set({ asignacionAutomatica: true, asignacionAutomaticaDesde: 1 }, { merge: true }));
  await assertFails(turno(asUsuario()).set({ asignacionAutomatica: false }, { merge: true }));
  await assertSucceeds(turno(asUsuario()).set({ turnoActualIndex: 2 }, { merge: true }));
});
await check('los administradores eurdaneta y jcastellano no ven ni borran las estaciones ni el uso de Firestore', async () => {
  for (const uid of ['eurdaneta-uid', 'jcastellano-uid']) {
    const db = testEnv.authenticatedContext(uid).firestore();
    await assertFails(estacion(db, 'estacionadmin01').get());
    await assertFails(db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('estaciones').get());
    await assertFails(estacion(db, 'estacionadmin01').delete());
    await assertFails(db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('estadoFirestore').doc('actual').get());
  }
});
await check('todo ADMIN y lfernandez ven (y pueden borrar) las estaciones: ni un USUARIO ni un técnico', async () => {
  await assertSucceeds(estacion(asLfEstaciones(), 'estacionadmin01').get());
  await assertSucceeds(asLfEstaciones().collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('estaciones').get());
  await assertSucceeds(estacion(asAdmin(), 'estacionadmin01').get());
  await assertSucceeds(asAdmin().collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('estaciones').get());
  await assertFails(estacion(asUsuario(), 'estacionusuario1').get());
  await assertFails(estacion(asTecnico(), 'estaciontecnico1').get());
  await assertFails(estacion(asUsuario(), 'estacionusuario1').delete());
  await assertSucceeds(estacion(asAdmin(), 'estacionusuario1').delete());
});

// --- Envío al inventario del otro sistema: telecomEnvios (el módulo es de todo ADMIN y de lfernandez) ---
const envios = (db) => datos(db).collection('telecomEnvios');
// --- Auditoría (functions/): la escriben solo las funciones del servidor; la lee el ADMIN ---
const auditoriaDe = (db) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('auditoria');
await check('auditoria: la lee un ADMIN; ni un USUARIO ni un técnico', async () => {
  await assertSucceeds(auditoriaDe(asAdmin()).get());
  await assertFails(auditoriaDe(asUsuario()).get());
  await assertFails(auditoriaDe(asTecnico()).get());
});
await check('auditoria: nadie la escribe desde la app, tampoco el ADMIN', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await auditoriaDe(ctx.firestore()).doc('linea').set({ en: 1 }); });
  await assertFails(auditoriaDe(asAdmin()).doc('nueva').set({ en: 1 }));
  await assertFails(auditoriaDe(asAdmin()).doc('linea').update({ en: 2 }));
  await assertFails(auditoriaDe(asAdmin()).doc('linea').delete());
});

const asCierra = () => testEnv.authenticatedContext('cierra-uid').firestore();
const asLf = () => testEnv.authenticatedContext('lfernandez-uid').firestore();
const asAlmacenInv = () => testEnv.authenticatedContext('almacen-uid').firestore();
const marcaOk = (id) => ({ ticketId: id, estado: 'PENDIENTE', intentos: 0 });
await check('ADMIN y USUARIO pueden dejar la marca mínima "pendiente" al aprobar una orden', async () => {
  await assertSucceeds(envios(asAdmin()).doc('orden-a').set(marcaOk('orden-a')));
  await assertSucceeds(envios(asUsuario()).doc('orden-b').set(marcaOk('orden-b')));
  await assertSucceeds(envios(asLf()).doc('orden-k').set(marcaOk('orden-k')));
});
await check('La marca no puede llevar datos de la orden, otro estado, otro id ni intentos distintos de cero', async () => {
  await assertFails(envios(asAdmin()).doc('orden-c').set({ ...marcaOk('orden-c'), accion: 'instalacion_nueva', serial: 'HWTC1A2B3C4D', apc: 9 }));
  await assertFails(envios(asAdmin()).doc('orden-d').set({ ...marcaOk('orden-d'), estado: 'ENVIADO' }));
  await assertFails(envios(asAdmin()).doc('orden-e').set({ ...marcaOk('orden-e'), intentos: 3 }));
  await assertFails(envios(asAdmin()).doc('orden-f').set(marcaOk('otra-orden')));
  await assertFails(envios(asAdmin()).doc('orden-g').set({ ticketId: 'orden-g', estado: 'PENDIENTE' }));
});
await check('Una marca ya creada no se puede reescribir para marcarla como enviada', async () => {
  await assertFails(envios(asAdmin()).doc('orden-a').update({ estado: 'ENVIADO' }));
  await assertFails(envios(asLf()).doc('alerta-1').update({ estado: 'ENVIADO' }));
  await assertFails(envios(asUsuario()).doc('orden-b').set(marcaOk('orden-b')));
});
await check('TECNICO, ALMACEN y PROMOTORA no crean marcas', async () => {
  await assertFails(envios(asTecnico()).doc('orden-h').set(marcaOk('orden-h')));
  await assertFails(envios(asAlmacenInv()).doc('orden-i').set(marcaOk('orden-i')));
  await assertFails(envios(asPromotora()).doc('orden-j').set(marcaOk('orden-j')));
});
await check('Todo ADMIN y lfernandez ven el módulo: ni quien cierra, ni un USUARIO, ni nadie más', async () => {
  await assertSucceeds(envios(asLf()).where('estado', 'in', ['SERIAL_NO_ENCONTRADO', 'SERIAL_YA_INSTALADO', 'SIN_SERIAL', 'ERROR']).get());
  await assertSucceeds(envios(asLf()).orderBy('actualizadoEn', 'desc').limit(30).get());
  await assertSucceeds(envios(asLf()).doc('alerta-1').get());
  await assertSucceeds(envios(asAdmin()).doc('alerta-1').get());
  await assertSucceeds(envios(asAdmin()).where('estado', 'in', ['ERROR']).get());
  await assertSucceeds(envios(asAdmin()).orderBy('actualizadoEn', 'desc').limit(30).get());
  await assertFails(envios(asCierra()).doc('alerta-1').get());
  await assertFails(envios(asUsuario()).doc('alerta-1').get());
  await assertFails(envios(asUsuario()).get());
  await assertFails(envios(asTecnico()).doc('alerta-1').get());
  await assertFails(envios(asAlmacenInv()).doc('alerta-1').get());
  await assertFails(envios(asPromotora()).doc('alerta-1').get());
});
await check('Un ADMIN y lfernandez descartan una alerta (queda como DESCARTADO, con quién y cuándo); nadie más puede', async () => {
  const descartar = { estado: 'DESCARTADO', actualizadoEn: 1700000000000, descartadoPor: 'lfernandez' };
  await assertFails(envios(asUsuario()).doc('alerta-2').update(descartar));
  await assertFails(envios(asCierra()).doc('alerta-2').update(descartar));
  await assertFails(envios(asTecnico()).doc('alerta-2').update(descartar));
  await assertSucceeds(envios(asLf()).doc('alerta-2').update(descartar));
  await assertSucceeds(envios(asAdmin()).doc('alerta-3').update({ ...descartar, descartadoPor: 'admin' }));
});
await check('Descartar solo cambia el estado: no se puede tocar otro dato, poner otro estado ni descartar lo enviado', async () => {
  await assertFails(envios(asLf()).doc('alerta-1').update({ estado: 'DESCARTADO', serial: 'OTRO' }));
  await assertFails(envios(asLf()).doc('alerta-1').update({ estado: 'ENVIADO' }));
  await assertFails(envios(asLf()).doc('alerta-1').update({ estado: 'PENDIENTE' }));
  await assertFails(envios(asLf()).doc('enviado-1').update({ estado: 'DESCARTADO', actualizadoEn: 1 }));
});
await check('Nadie borra un registro de envío (tampoco lfernandez): queda el historial', async () => {
  await assertFails(envios(asLf()).doc('alerta-1').delete());
  await assertFails(envios(asAdmin()).doc('alerta-1').delete());
});

await check('El nombre del técnico en el inventario solo lo elige lfernandez: ningún otro ADMIN, USUARIO ni técnico lo pone o lo cambia', async () => {
  await assertSucceeds(techPathGerardo(asLf()).update({ tecnicoInventario: 'GERARDO MOLERO' }));
  await assertSucceeds(techPathGerardo(asLf()).update({ tecnicoInventario: 'OTRO NOMBRE' }));
  await assertFails(techPathGerardo(asAdmin()).update({ tecnicoInventario: 'GERARDO' }));
  await assertFails(techPathGerardo(asAdmin()).update({ color: 'bg-red-500 text-white', tecnicoInventario: 'GERARDO' }));
  await assertFails(techPathGerardo(asUsuario()).update({ tecnicoInventario: 'OTRO' }));
  await assertFails(techPathGerardo(asCierra()).update({ tecnicoInventario: 'OTRO' }));
  await assertFails(techPathGerardo(asTecnico()).update({ tecnicoInventario: 'OTRO' }));
  await assertFails(techsCol(asAdmin()).doc('NUEVO-1').set({ name: 'NUEVO 1', color: 'bg-red-500 text-white', activo: true, tecnicoInventario: 'X' }));
  await assertSucceeds(techsCol(asLf()).doc('NUEVO-2').set({ name: 'NUEVO 2', color: 'bg-red-500 text-white', activo: true, tecnicoInventario: 'X' }));
  // Lo demás del técnico sigue siendo de cualquier ADMIN, con o sin el campo elegido.
  await assertSucceeds(techPathGerardo(asAdmin()).update({ color: 'bg-red-500 text-white' }));
  await assertSucceeds(techsCol(asAdmin()).doc('NUEVO-3').set({ name: 'NUEVO 3', color: 'bg-red-500 text-white', activo: true }));
});

// --- El cierre manual marca el día en config/cierreAutomatico (cierreManualFecha) para que el automático de ese día no corra ---
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  await ctx.firestore().collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('config').doc('cierreAutomatico').set({ activo: true, hora: '22:00', dias: [1, 2] });
});
const cierreCfg = (db) => datos(db).collection('config').doc('cierreAutomatico');
await check('Quien cierra marca el cierre manual del día (solo ese campo); la configuración sigue siendo de ADMIN', async () => {
  await assertSucceeds(cierreCfg(asCierra()).set({ cierreManualFecha: '2026-10-19' }, { merge: true }));
  await assertSucceeds(cierreCfg(asAdmin()).set({ cierreManualFecha: '2026-10-19' }, { merge: true }));
  await assertFails(cierreCfg(asCierra()).set({ activo: false }, { merge: true }));
  await assertFails(cierreCfg(asCierra()).set({ cierreManualFecha: '2026-10-19', hora: '01:00' }, { merge: true }));
  await assertFails(cierreCfg(asUsuario()).set({ cierreManualFecha: '2026-10-19' }, { merge: true }));
  await assertFails(cierreCfg(asTecnico()).set({ cierreManualFecha: '2026-10-19' }, { merge: true }));
  await assertSucceeds(cierreCfg(asAdmin()).set({ hora: '21:00' }, { merge: true }));
});

// --- Funciones que se encienden en Configuración (config/funciones): las lee todo usuario activo y solo las cambia el ADMIN ---
const funcionesCfg = (db) => datos(db).collection('config').doc('funciones');
await check('config/funciones: el ADMIN la enciende y la apaga; técnico, usuario y almacén la leen pero no la escriben', async () => {
  await assertSucceeds(funcionesCfg(asAdmin()).set({ rutasActivas: true, actualizadoPor: 'admin', actualizadoEn: 1 }, { merge: true }));
  await assertSucceeds(funcionesCfg(asAdmin()).set({ rutasActivas: false }, { merge: true }));
  await assertSucceeds(funcionesCfg(asTecnico()).get());
  await assertSucceeds(funcionesCfg(asUsuario()).get());
  await assertSucceeds(funcionesCfg(testEnv.authenticatedContext('almacen-uid').firestore()).get());
  await assertFails(funcionesCfg(asTecnico()).set({ rutasActivas: true }, { merge: true }));
  await assertFails(funcionesCfg(asUsuario()).set({ rutasActivas: true }, { merge: true }));
  await assertFails(funcionesCfg(testEnv.authenticatedContext('almacen-uid').firestore()).set({ rutasActivas: true }, { merge: true }));
});

// --- Totales del mes (estadisticasMensuales): los ve ventas y quien cierra; solo quien cierra suma, y nunca resta ---
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  await ctx.firestore().collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('estadisticasMensuales').doc('2026-10').set({ instalacionesFinalizadas: 5, losResueltas: 2 });
});
const mensual = (db, mes = '2026-10') => datos(db).collection('estadisticasMensuales').doc(mes);
await check('Totales del mes: los leen ventas, quien cierra y el admin; no los leen otras promotoras, técnicos ni almacén', async () => {
  await assertSucceeds(mensual(asVentas()).get());
  await assertSucceeds(mensual(asCierra()).get());
  await assertSucceeds(mensual(asAdmin()).get());
  await assertFails(mensual(asPromotora()).get());
  await assertFails(mensual(asTecnico()).get());
  await assertFails(mensual(asAlmacen()).get());
});
await check('Totales del mes: quien cierra puede sumar (crear el mes o subir los contadores)', async () => {
  await assertSucceeds(mensual(asCierra(), '2026-11').set({ instalacionesFinalizadas: 1 }, { merge: true }));
  await assertSucceeds(mensual(asCierra()).set({ instalacionesFinalizadas: 6, instalacionesCanceladas: 1 }, { merge: true }));
  await assertSucceeds(mensual(asAdmin()).set({ losResueltas: 3 }, { merge: true }));
});
await check('Totales del mes: no se puede restar, ni poner un valor que no sea entero, ni un campo ajeno, ni un mes mal escrito', async () => {
  await assertFails(mensual(asCierra()).set({ instalacionesFinalizadas: 2 }, { merge: true }));
  await assertFails(mensual(asCierra()).set({ instalacionesFinalizadas: '9' }, { merge: true }));
  await assertFails(mensual(asCierra()).set({ otraCosa: 1 }, { merge: true }));
  await assertFails(mensual(asCierra(), 'octubre').set({ instalacionesFinalizadas: 1 }));
  await assertFails(mensual(asCierra(), '2026-13').set({ instalacionesFinalizadas: 1 }));
});
await check('Totales del mes: ventas, las promotoras y los técnicos no escriben, y nadie borra', async () => {
  await assertFails(mensual(asVentas()).set({ instalacionesFinalizadas: 99 }, { merge: true }));
  await assertFails(mensual(asPromotora()).set({ instalacionesFinalizadas: 99 }, { merge: true }));
  await assertFails(mensual(asTecnico()).set({ instalacionesFinalizadas: 99 }, { merge: true }));
  await assertFails(mensual(asCierra()).delete());
  await assertFails(mensual(asAdmin()).delete());
});

// --- Registro de activación de técnicos: la oficina y cada técnico (el suyo) agregan; nadie edita ni borra ---
const logCol = (db) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('technicianLog');
const evento = (tecnico, rol, extra = {}) => ({ tecnicoId: tecnico, tecnico, activo: true, en: Date.now(), dia: '2026-10-19', por: 'x', rol, ...extra });
await check('Registro de técnicos: ADMIN y USUARIO agregan y leen', async () => {
  await assertSucceeds(logCol(asAdmin()).doc('l-admin').set(evento('GERARDO MOLERO', 'ADMIN')));
  await assertSucceeds(logCol(asUsuario()).doc('l-usuario').set(evento('REINEL BRAVO', 'USUARIO', { activo: false })));
  await assertSucceeds(logCol(asUsuario()).get());
  await assertSucceeds(logCol(asAdmin()).get());
});
await check('Registro de técnicos: el TECNICO agrega solo el suyo, y no lee', async () => {
  await assertSucceeds(logCol(asTecnico()).doc('l-tecnico').set(evento('GERARDO MOLERO', 'TECNICO')));
  await assertFails(logCol(asTecnico()).doc('l-ajeno').set(evento('REINEL BRAVO', 'TECNICO')));
  await assertFails(logCol(asTecnico()).get());
});
await check('Registro de técnicos: no se puede mentir en el rol, ni agregar campos ni dejar valores mal formados', async () => {
  await assertFails(logCol(asUsuario()).doc('l-1').set(evento('GERARDO MOLERO', 'ADMIN')));
  await assertFails(logCol(asUsuario()).doc('l-2').set(evento('GERARDO MOLERO', 'USUARIO', { otro: 1 })));
  await assertFails(logCol(asUsuario()).doc('l-3').set(evento('GERARDO MOLERO', 'USUARIO', { activo: 'si' })));
  await assertFails(logCol(asUsuario()).doc('l-4').set(evento('GERARDO MOLERO', 'USUARIO', { en: 'ayer' })));
  await assertFails(logCol(asUsuario()).doc('l-5').set(evento('', 'USUARIO')));
});
await check('Registro de técnicos: ALMACEN y PROMOTORA no leen ni escriben; nadie edita ni borra', async () => {
  await assertFails(logCol(testEnv.authenticatedContext('almacen-uid').firestore()).get());
  await assertFails(logCol(testEnv.authenticatedContext('promotora-uid').firestore()).get());
  await assertFails(logCol(testEnv.authenticatedContext('almacen-uid').firestore()).doc('l-6').set(evento('GERARDO MOLERO', 'ALMACEN')));
  await assertFails(logCol(asAdmin()).doc('l-admin').update({ activo: false }));
  await assertFails(logCol(asAdmin()).doc('l-admin').delete());
});

// --- FINANZAS: lee órdenes y reportes, no las toca, y lleva tarifas y pagos ---
const asFinanzas = () => testEnv.authenticatedContext('finanzas-uid').firestore();
const asFinanzasOff = () => testEnv.authenticatedContext('finanzas-off-uid').firestore();

// --- Tasas BCV del dólar de los últimos 7 días (config/tasasDolar): FINANZAS y ADMIN las guardan, solo así; todos los usuarios activos las leen ---
const tasasDolarCfg = (db) => datos(db).collection('config').doc('tasasDolar');
const diasTasas = { '2026-11-09': 897.54, '2026-11-10': 899.27 };
await check('config/tasasDolar: FINANZAS guarda las tasas de los días (solo ese documento, solo esos campos) y todos las leen', async () => {
  await assertSucceeds(tasasDolarCfg(asFinanzas()).set({ dias: diasTasas, actualizadoEn: 1, actualizadoPor: 'fina' }));
  await assertSucceeds(tasasDolarCfg(asFinanzas()).set({ dias: { ...diasTasas, '2026-11-11': 901.62 }, actualizadoEn: 2, actualizadoPor: 'fina' }));
  await assertSucceeds(tasasDolarCfg(asAdmin()).set({ dias: diasTasas, actualizadoEn: 3, actualizadoPor: 'admin' }));
  await assertSucceeds(tasasDolarCfg(asFinanzas()).get());
  await assertSucceeds(tasasDolarCfg(asTecnico()).get());
  await assertSucceeds(tasasDolarCfg(asUsuario()).get());
});
await check('config/tasasDolar: FINANZAS marca los días cargados a mano; `manuales` que no es un mapa o trae más de 10 días se rechaza', async () => {
  await assertSucceeds(tasasDolarCfg(asFinanzas()).set({ dias: diasTasas, manuales: { '2026-11-11': true }, actualizadoEn: 4, actualizadoPor: 'fina' }));
  await assertFails(tasasDolarCfg(asFinanzas()).set({ dias: diasTasas, manuales: 'x', actualizadoEn: 5, actualizadoPor: 'fina' }));
  await assertFails(tasasDolarCfg(asFinanzas()).set({ dias: diasTasas, manuales: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`2026-10-${String(i + 10).padStart(2, '0')}`, true])), actualizadoEn: 5, actualizadoPor: 'fina' }));
  await assertFails(tasasDolarCfg(asTecnico()).set({ dias: diasTasas, manuales: {}, actualizadoEn: 5, actualizadoPor: 'x' }));
});
await check('config/tasasDolar: lo que no es un mapa de días, con campos de más o con más de 10 días se rechaza; técnico, usuario, almacén y un FINANZAS desactivado no escriben', async () => {
  await assertFails(tasasDolarCfg(asFinanzas()).set({ dias: 'x', actualizadoEn: 1, actualizadoPor: 'fina' }));
  await assertFails(tasasDolarCfg(asFinanzas()).set({ dias: diasTasas, actualizadoEn: 1, actualizadoPor: 'fina', otro: 1 }));
  await assertFails(tasasDolarCfg(asFinanzas()).set({ dias: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`2026-10-${String(i + 10).padStart(2, '0')}`, 890])), actualizadoEn: 1, actualizadoPor: 'fina' }));
  await assertFails(tasasDolarCfg(asTecnico()).set({ dias: diasTasas, actualizadoEn: 1, actualizadoPor: 'x' }));
  await assertFails(tasasDolarCfg(asUsuario()).set({ dias: diasTasas, actualizadoEn: 1, actualizadoPor: 'x' }));
  await assertFails(tasasDolarCfg(testEnv.authenticatedContext('almacen-uid').firestore()).set({ dias: diasTasas, actualizadoEn: 1, actualizadoPor: 'x' }));
  await assertFails(tasasDolarCfg(asFinanzasOff()).set({ dias: diasTasas, actualizadoEn: 1, actualizadoPor: 'x' }));
  await assertFails(datos(asFinanzas()).collection('config').doc('tasaBcv').set({ tasa: 5 }));
});
const fin = (db, nombre) => datos(db).collection(nombre);
const tarifas = (extra = {}) => ({ INSTALACION: 20, AVERIA: 3.5, MUDANZA_INTERNA: 5, MUDANZA_EXTERNA: 8, VALIDACION_NAP: 2, TRABAJO_ADICIONAL: 6, RECABLEADO: 8, LOW_SIGNAL: 3, CAMBIO_EQUIPO: 10, por: 'fina', en: 1, ...extra });
const pagoDe = (extra = {}) => ({ tecnico: 'GERARDO MOLERO', desde: '2026-10-01', hasta: '2026-10-15', cantidades: { INSTALACION: 1, AVERIA: 1, MUDANZA_INTERNA: 0 }, tarifas: { INSTALACION: 20, AVERIA: 3.5, MUDANZA_INTERNA: 5 }, total: 23.5, cantidadOrdenes: 2, nota: '', por: 'fina', creadoEn: 1, anulado: false, ...extra });
const ordenPagada = (pagoId, extra = {}) => ({ pagoId, tecnico: 'GERARDO MOLERO', concepto: 'AVERIA', monto: 3.5, dia: '2026-10-14', codigo: 'AS1', ...extra });
// Un pago con sus órdenes en un solo lote, como lo guarda la app.
const guardarPago = (db, pagoId, pago, ordenes) => {
  const lote = db.batch();
  lote.set(fin(db, 'pagosTecnicos').doc(pagoId), pago);
  for (const [id, datosOrden] of ordenes) lote.set(fin(db, 'ordenesPagadas').doc(id), datosOrden);
  return lote.commit();
};

await check('FINANZAS lee las órdenes, los técnicos y los reportes', async () => {
  await assertSucceeds(fin(asFinanzas(), 'tickets').get());
  await assertSucceeds(fin(asFinanzas(), 'technicians').get());
  await assertSucceeds(fin(asFinanzas(), 'reports').get());
});
await check('FINANZAS NO puede escribir órdenes, reportes ni técnicos', async () => {
  await assertFails(ticketPath(asFinanzas(), 'instalacion-1').update({ observacion: 'x' }));
  await assertFails(fin(asFinanzas(), 'tickets').doc('nueva-fin').set({ codigo: 'X', tipoTrabajo: 'AVERÍA' }));
  await assertFails(ticketPath(asFinanzas(), 'instalacion-1').delete());
  await assertFails(fin(asFinanzas(), 'reports').doc('reporte-1').update({ total: 9 }));
  await assertFails(fin(asFinanzas(), 'technicians').doc('GERARDO-MOLERO').update({ activo: false }));
});
await check('FINANZAS NO lee usuarios ni el historial de instalaciones', async () => {
  await assertFails(fin(asFinanzas(), 'users').get());
  await assertFails(fin(asFinanzas(), 'historialInstalaciones').get());
});
await check('FINANZAS lee el registro de VN y TA, pero no crea filas ni contadores', async () => {
  const fila = { codigo: 'VAN01', trabajo: 'VN', tecnico: '', fecha: '2026-10-14', observacion: '', operador: 'Fina', creadoPor: 'fina', creadoEn: 1, actualizadoEn: 1 };
  await assertSucceeds(fin(asFinanzas(), 'registroVnTa').get());
  await assertFails(fin(asFinanzas(), 'registroVnTa').doc('fila-fin').set(fila));
  await assertFails(fin(asFinanzas(), 'counters').doc('VNTA_VAN_2026-10').set({ ultimo: 1, actualizadoEn: 1 }));
});
await check('Un FINANZAS deshabilitado no lee nada', async () => {
  await assertFails(fin(asFinanzasOff(), 'tickets').get());
  await assertFails(fin(asFinanzasOff(), 'tarifasPago').get());
});
await check('Las colecciones de Finanzas son solo de FINANZAS y el ADMIN: USUARIO, TECNICO, ALMACEN y PROMOTORA no las leen ni escriben', async () => {
  for (const contexto of [asUsuario(), asTecnico(), asAlmacen(), asPromotora()]) {
    for (const nombre of ['tarifasPago', 'pagosTecnicos', 'ordenesPagadas']) await assertFails(fin(contexto, nombre).get());
    await assertFails(fin(contexto, 'tarifasPago').doc('actual').set(tarifas()));
  }
});

await check('Tarifas: FINANZAS y ADMIN las fijan en el documento "actual"', async () => {
  await assertSucceeds(fin(asFinanzas(), 'tarifasPago').doc('actual').set(tarifas()));
  await assertSucceeds(fin(asFinanzas(), 'tarifasPago').doc('actual').get());
  await assertSucceeds(fin(asAdmin(), 'tarifasPago').doc('actual').set(tarifas({ por: 'admin', AVERIA: 4 })));
  // Un cliente que todavía no manda el recableado (la versión anterior de la app) sigue pudiendo guardar.
  const { RECABLEADO, LOW_SIGNAL, CAMBIO_EQUIPO, ...sinRecableado } = tarifas();
  await assertSucceeds(fin(asFinanzas(), 'tarifasPago').doc('actual').set(sinRecableado));
  await assertSucceeds(fin(asFinanzas(), 'tarifasPago').doc('actual').set(tarifas()));
});
await check('Tarifas: sin números negativos, sin campos de más, sin otro documento y siempre a su nombre', async () => {
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('actual').set(tarifas({ AVERIA: -1 })));
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('actual').set(tarifas({ AVERIA: 'cinco' })));
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('actual').set(tarifas({ RECABLEADO: -2 })));
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('actual').set(tarifas({ RECABLEADO: 'ocho' })));
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('actual').set(tarifas({ LOW_SIGNAL: -1 })));
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('actual').set(tarifas({ CAMBIO_EQUIPO: 'diez' })));
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('actual').set(tarifas({ extra: 1 })));
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('otro').set(tarifas()));
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('actual').set(tarifas({ por: 'otro' })));
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('actual').delete());
});

await check('Pagar: el pago y sus órdenes se guardan en un solo lote', async () => {
  await assertSucceeds(guardarPago(asFinanzas(), 'p-1', pagoDe(), [['orden-a', ordenPagada('p-1', { concepto: 'INSTALACION', monto: 20 })], ['orden-b', ordenPagada('p-1')]]));
});
await check('Pagar: una orden ya pagada no se paga dos veces (ni por otra persona)', async () => {
  await assertFails(guardarPago(asFinanzas(), 'p-2', pagoDe(), [['orden-a', ordenPagada('p-2')], ['orden-c', ordenPagada('p-2')]]));
  await assertFails(guardarPago(asAdmin(), 'p-3', pagoDe({ por: 'admin' }), [['orden-b', ordenPagada('p-3')]]));
});
await check('Pagar: una orden suelta, sin su pago en el lote, no se guarda', async () => {
  await assertFails(fin(asFinanzas(), 'ordenesPagadas').doc('orden-d').set(ordenPagada('p-inexistente')));
});
await check('Pagar: el pago va a nombre de quien lo hace y con datos válidos', async () => {
  await assertFails(guardarPago(asFinanzas(), 'p-4', pagoDe({ por: 'otro' }), [['orden-e', ordenPagada('p-4')]]));
  await assertFails(guardarPago(asFinanzas(), 'p-4', pagoDe({ total: 0 }), [['orden-e', ordenPagada('p-4')]]));
  await assertFails(guardarPago(asFinanzas(), 'p-4', pagoDe({ anulado: true }), [['orden-e', ordenPagada('p-4')]]));
  await assertFails(guardarPago(asFinanzas(), 'p-4', pagoDe({ extra: 1 }), [['orden-e', ordenPagada('p-4')]]));
  await assertFails(guardarPago(asFinanzas(), 'p-4', pagoDe(), [['orden-e', ordenPagada('p-4', { concepto: 'OTRO' })]]));
});
await check('Pagar: el pago guarda la tasa BCV de su momento (número positivo)', async () => {
  await assertSucceeds(guardarPago(asFinanzas(), 'p-tasa', pagoDe({ cantidadOrdenes: 1, total: 8, tasa: 569.6 }), [['orden-tasa', ordenPagada('p-tasa', { concepto: 'AVERIA', monto: 8 })]]));
  await assertFails(guardarPago(asFinanzas(), 'p-tasa-mala', pagoDe({ tasa: -1 }), [['orden-tasa-1', ordenPagada('p-tasa-mala')]]));
  await assertFails(guardarPago(asFinanzas(), 'p-tasa-texto', pagoDe({ tasa: '569' }), [['orden-tasa-2', ordenPagada('p-tasa-texto')]]));
});
await check('Pagar: low signal y cambio de equipo se guardan con su concepto', async () => {
  await assertSucceeds(guardarPago(asFinanzas(), 'p-ls', pagoDe({ cantidadOrdenes: 2, total: 13 }), [['orden-ls', ordenPagada('p-ls', { concepto: 'LOW_SIGNAL', monto: 3 })], ['orden-ce', ordenPagada('p-ls', { concepto: 'CAMBIO_EQUIPO', monto: 10 })]]));
});
await check('Pagar: una validación de NAP y un trabajo adicional se guardan con su concepto', async () => {
  await assertSucceeds(guardarPago(asFinanzas(), 'p-vnta', pagoDe({ cantidadOrdenes: 2, total: 8 }), [['vnta_fila-1', ordenPagada('p-vnta', { concepto: 'VALIDACION_NAP', monto: 2, codigo: 'VAN01' })], ['vnta_fila-2', ordenPagada('p-vnta', { concepto: 'TRABAJO_ADICIONAL', monto: 6, codigo: 'TA01' })]]));
  await assertFails(guardarPago(asFinanzas(), 'p-vnta-mal', pagoDe(), [['vnta_fila-3', ordenPagada('p-vnta-mal', { concepto: 'OTRO_CONCEPTO' })]]));
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('actual').set(tarifas({ VALIDACION_NAP: -1 })));
});
await check('Pagar: una mudanza interna y una externa se guardan con su concepto', async () => {
  await assertSucceeds(guardarPago(asFinanzas(), 'p-mud', pagoDe({ cantidadOrdenes: 2, total: 13 }), [['orden-mi', ordenPagada('p-mud', { concepto: 'MUDANZA_INTERNA', monto: 5 })], ['orden-me', ordenPagada('p-mud', { concepto: 'MUDANZA_EXTERNA', monto: 8 })]]));
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('actual').set(tarifas({ MUDANZA_EXTERNA: -1 })));
});
await check('Aviso de orden pagada que cambió: la oficina lo deja, Finanzas lo lee y lo resuelve a su nombre, y nadie lo borra', async () => {
  const aviso = { ticketId: 't1', clave: 't1', codigo: 'AN1', tecnico: 'JOSE', tipo: 'CANCELADA', antes: 'FINALIZADO', despues: 'CANCELADO', por: 'admin', en: 5, resuelto: false };
  await assertSucceeds(fin(asAdmin(), 'avisosOrdenPagada').doc('t1_5').set(aviso));
  await assertSucceeds(fin(asUsuario(), 'avisosOrdenPagada').doc('t1_6').set({ ...aviso, tipo: 'TIPO', antes: 'AVERÍA', despues: 'INSTALACIÓN', por: 'usuario' }));
  await assertFails(fin(asUsuario(), 'avisosOrdenPagada').doc('t1_11').set({ ...aviso, por: 'admin' }));
  await assertFails(fin(asAdmin(), 'avisosOrdenPagada').doc('t1_12').set({ ...aviso, por: '' }));
  await assertFails(fin(asTecnico(), 'avisosOrdenPagada').doc('t1_7').set(aviso));
  await assertFails(fin(asAdmin(), 'avisosOrdenPagada').doc('t1_8').set({ ...aviso, tipo: 'OTRO' }));
  await assertFails(fin(asAdmin(), 'avisosOrdenPagada').doc('t1_9').set({ ...aviso, resuelto: true }));
  await assertFails(fin(asAdmin(), 'avisosOrdenPagada').doc('t1_10').set({ ...aviso, extra: 1 }));
  await assertSucceeds(fin(asFinanzas(), 'avisosOrdenPagada').get());
  await assertFails(fin(asUsuario(), 'avisosOrdenPagada').get());
  await assertFails(fin(asTecnico(), 'avisosOrdenPagada').get());
  await assertFails(fin(asFinanzas(), 'avisosOrdenPagada').doc('t1_5').update({ resuelto: true, resueltoPor: 'otro', resueltoEn: 9 }));
  await assertFails(fin(asFinanzas(), 'avisosOrdenPagada').doc('t1_5').update({ resuelto: true, resueltoPor: 'fina', resueltoEn: 9, tipo: 'TIPO' }));
  await assertFails(fin(asUsuario(), 'avisosOrdenPagada').doc('t1_5').update({ resuelto: true, resueltoPor: 'usuario', resueltoEn: 9 }));
  await assertSucceeds(fin(asFinanzas(), 'avisosOrdenPagada').doc('t1_5').update({ resuelto: true, resueltoPor: 'fina', resueltoEn: 9 }));
  await assertFails(fin(asFinanzas(), 'avisosOrdenPagada').doc('t1_5').delete());
  await assertFails(fin(asAdmin(), 'avisosOrdenPagada').doc('t1_5').delete());
});
await check('Tipo de mudanza de un cierre: Finanzas lo elige a su nombre, solo interna o externa, y no se borra', async () => {
  await assertSucceeds(fin(asFinanzas(), 'tiposMudanza').doc('orden-vieja').set({ tipo: 'EXTERNA', por: 'fina', en: 1 }));
  await assertSucceeds(fin(asFinanzas(), 'tiposMudanza').doc('orden-vieja').set({ tipo: 'INTERNA', por: 'fina', en: 2 }));
  await assertSucceeds(fin(asFinanzas(), 'tiposMudanza').get());
  await assertFails(fin(asFinanzas(), 'tiposMudanza').doc('x').set({ tipo: 'OTRA', por: 'fina', en: 1 }));
  await assertFails(fin(asFinanzas(), 'tiposMudanza').doc('x').set({ tipo: 'INTERNA', por: 'otro', en: 1 }));
  await assertFails(fin(asFinanzas(), 'tiposMudanza').doc('x').set({ tipo: 'INTERNA', por: 'fina', en: 1, extra: 1 }));
  await assertFails(fin(asFinanzas(), 'tiposMudanza').doc('orden-vieja').delete());
  await assertFails(fin(asUsuario(), 'tiposMudanza').doc('y').set({ tipo: 'INTERNA', por: 'usuario', en: 1 }));
  await assertFails(fin(asUsuario(), 'tiposMudanza').get());
});
await check('Pagar: un recableado se guarda con su concepto', async () => {
  await assertSucceeds(guardarPago(asFinanzas(), 'p-rec', pagoDe({ cantidadOrdenes: 1, total: 8 }), [['orden-recableado', ordenPagada('p-rec', { concepto: 'RECABLEADO', monto: 8 })]]));
});
await check('Pagar: un pago grande (400 órdenes) cabe en un solo lote', async () => {
  const ordenes = Array.from({ length: 400 }, (_, i) => [`masiva-${i}`, ordenPagada('p-grande')]);
  await assertSucceeds(guardarPago(asFinanzas(), 'p-grande', pagoDe({ cantidadOrdenes: 400, total: 1400 }), ordenes));
});
await check('Anular: una orden de un pago vigente no se saca sola (se podría pagar dos veces); solo al anular el pago en el mismo lote', async () => {
  await assertFails(fin(asFinanzas(), 'ordenesPagadas').doc('orden-a').delete());
  await assertFails(fin(asAdmin(), 'ordenesPagadas').doc('orden-a').delete());
  // Anular otro pago no libera las órdenes de este: el pago de cada orden es el que tiene que quedar anulado.
  const db = asFinanzas();
  const lote = db.batch();
  lote.update(fin(db, 'pagosTecnicos').doc('p-tasa'), { anulado: true, anuladoPor: 'fina', anuladoEn: 5 });
  lote.delete(fin(db, 'ordenesPagadas').doc('orden-a'));
  await assertFails(lote.commit());
});
await check('Anular: queda el pago marcado y las órdenes vuelven a estar por pagar', async () => {
  const db = asFinanzas();
  const lote = db.batch();
  lote.update(fin(db, 'pagosTecnicos').doc('p-1'), { anulado: true, anuladoPor: 'fina', anuladoEn: 5 });
  lote.delete(fin(db, 'ordenesPagadas').doc('orden-a'));
  lote.delete(fin(db, 'ordenesPagadas').doc('orden-b'));
  await assertSucceeds(lote.commit());
  await assertSucceeds(guardarPago(asFinanzas(), 'p-5', pagoDe(), [['orden-a', ordenPagada('p-5', { concepto: 'INSTALACION', monto: 20 })]]));
});
await check('Anular: un pago grande (400 órdenes) se anula en un solo lote', async () => {
  const db = asFinanzas();
  const lote = db.batch();
  lote.update(fin(db, 'pagosTecnicos').doc('p-grande'), { anulado: true, anuladoPor: 'fina', anuladoEn: 7 });
  for (let i = 0; i < 400; i++) lote.delete(fin(db, 'ordenesPagadas').doc(`masiva-${i}`));
  await assertSucceeds(lote.commit());
});
await check('Anular: no se anula dos veces, no se cambia otro campo del pago ni se borra el pago', async () => {
  await assertFails(fin(asFinanzas(), 'pagosTecnicos').doc('p-1').update({ anulado: true, anuladoPor: 'fina', anuladoEn: 6 }));
  await assertFails(fin(asFinanzas(), 'pagosTecnicos').doc('p-5').update({ total: 1 }));
  await assertFails(fin(asFinanzas(), 'pagosTecnicos').doc('p-5').update({ anulado: true, anuladoPor: 'otro', anuladoEn: 6 }));
  await assertFails(fin(asFinanzas(), 'pagosTecnicos').doc('p-5').delete());
  await assertFails(fin(asFinanzas(), 'ordenesPagadas').doc('orden-a').update({ monto: 1 }));
});

// --- Pago con moneda, forma, referencia, adelantos y aviso al técnico ---
const pagoConDatos = (extra = {}) => pagoDe({ descuento: 20, neto: 3.5, adelantos: [{ id: 'adel-1', monto: 20 }], moneda: 'BS', forma: 'Pago móvil', banco: 'Banesco', referencia: '123', pagadoEn: 5, montoPagado: 3091.9, notificado: true, tasa: 883.4, ...extra });
await check('Pagar: el pago con moneda, forma, referencia, fecha, adelantos y aviso se guarda', async () => {
  await assertSucceeds(guardarPago(asFinanzas(), 'p-datos', pagoConDatos(), [['orden-datos-a', ordenPagada('p-datos', { concepto: 'INSTALACION', monto: 20 })], ['orden-datos-b', ordenPagada('p-datos')]]));
});
await check('Pagar: moneda inventada, descuento o neto mayores que el total, forma vacía o aviso que no es sí o no se rechazan', async () => {
  const intentos = [{ moneda: 'EUR' }, { descuento: 99 }, { neto: 99 }, { forma: '' }, { notificado: 'si' }, { pagadoEn: 'ayer' }, { referencia: 'x'.repeat(41) }, { banco: 'x'.repeat(41) }, { banco: 5 }, { montoPagado: -1 }, { extra: 1 }];
  for (const [i, extra] of intentos.entries()) await assertFails(guardarPago(asFinanzas(), `p-mal-${i}`, pagoConDatos(extra), [[`orden-mal-${i}`, ordenPagada(`p-mal-${i}`)]]));
});

// Adelantos a los técnicos
const adelantoDe = (extra = {}) => ({ tecnico: 'GERARDO MOLERO', monto: 50, aplicado: 0, forma: 'Zelle', banco: 'Chase', referencia: 'ZL-9', pagadoEn: 5, nota: '', por: 'fina', creadoEn: 6, anulado: false, notificado: true, ...extra });
await check('Adelanto: Finanzas lo registra a su nombre, en dólares, sin descontar nada todavía', async () => {
  await assertSucceeds(fin(asFinanzas(), 'adelantosTecnicos').doc('adel-1').set(adelantoDe()));
  await assertSucceeds(fin(asFinanzas(), 'adelantosTecnicos').doc('adel-2').set(adelantoDe({ forma: 'Efectivo', referencia: '' })));
  await assertSucceeds(fin(asFinanzas(), 'adelantosTecnicos').doc('adel-pm').set(adelantoDe({ forma: 'Pago móvil' })));
  await assertSucceeds(fin(asFinanzas(), 'adelantosTecnicos').doc('adel-tr').set(adelantoDe({ forma: 'Transferencia' })));
});
await check('Adelanto: sin monto, con una forma inventada, ya descontado, a nombre de otro, con campos de más o ya anulado no se guarda', async () => {
  const intentos = [{ monto: 0 }, { monto: -5 }, { monto: 'cinco' }, { forma: 'Bitcoin' }, { aplicado: 10 }, { por: 'otro' }, { extra: 1 }, { anulado: true }, { tecnico: '' }, { referencia: 'x'.repeat(41) }, { banco: 'x'.repeat(41) }, { banco: 7 }];
  for (const [i, extra] of intentos.entries()) await assertFails(fin(asFinanzas(), 'adelantosTecnicos').doc(`adel-mal-${i}`).set(adelantoDe(extra)));
  await assertFails(fin(asUsuario(), 'adelantosTecnicos').doc('adel-usuario').set(adelantoDe({ por: 'usuario' })));
});
// Lo que ya se descontó (`aplicado`) de un adelanto, un descuento o un bono solo cambia junto a un pago, en el mismo lote: al pagar, el pago nuevo del mismo técnico (con ese adelanto o ajuste en
// su lista); al anular, el pago que se anula. `pagoId` dice cuál.
const aplicarEnPago = (db, pagoId, coleccion, id, aplicado, { campos = {}, ...extraPago } = {}) => {
  const lista = coleccion === 'ajustesTecnicos' ? 'ajustes' : coleccion === 'descuentosTecnicos' ? 'descuentosManuales' : coleccion === 'pagosAdicionales' ? 'adicionales' : 'adelantos';
  const lote = db.batch();
  lote.set(fin(db, 'pagosTecnicos').doc(pagoId), pagoDe({ [lista]: [{ id, monto: aplicado }], ...extraPago }));
  lote.update(fin(db, coleccion).doc(id), { aplicado, pagoId, ...campos });
  return lote.commit();
};
const anularConPago = (db, pagoId, coleccion, id, aplicado) => {
  const lote = db.batch();
  lote.update(fin(db, 'pagosTecnicos').doc(pagoId), { anulado: true, anuladoPor: 'fina', anuladoEn: 9 });
  lote.update(fin(db, coleccion).doc(id), { aplicado, pagoId });
  return lote.commit();
};
await check('Adelanto: al pagar se descuenta (solo cambia aplicado, sin pasar del monto, con su pago en el mismo lote), al anular el pago se devuelve', async () => {
  await assertSucceeds(aplicarEnPago(asFinanzas(), 'p-ad1', 'adelantosTecnicos', 'adel-1', 20));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-ad-x1', 'adelantosTecnicos', 'adel-1', 60));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-ad-x2', 'adelantosTecnicos', 'adel-1', -1));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-ad-x3', 'adelantosTecnicos', 'adel-1', 30, { campos: { monto: 99 } }));
  // Sin el pago en el lote, con un pago que ya existía, con el pago de otro técnico o con un pago que no lo trae en su lista, no se descuenta nada.
  await assertFails(fin(asFinanzas(), 'adelantosTecnicos').doc('adel-1').update({ aplicado: 30 }));
  await assertFails(fin(asFinanzas(), 'adelantosTecnicos').doc('adel-1').update({ aplicado: 30, pagoId: 'p-ad1' }));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-ad-x4', 'adelantosTecnicos', 'adel-1', 30, { tecnico: 'REINEL BRAVO' }));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-ad-x5', 'adelantosTecnicos', 'adel-1', 30, { adelantos: [] }));
  // Devolverlo sin anular el pago, o borrarlo a secas, tampoco.
  await assertFails(fin(asFinanzas(), 'adelantosTecnicos').doc('adel-1').update({ aplicado: 0 }));
  await assertFails(fin(asFinanzas(), 'adelantosTecnicos').doc('adel-1').update({ aplicado: 0, pagoId: 'p-ad1' }));
  await assertSucceeds(anularConPago(asFinanzas(), 'p-ad1', 'adelantosTecnicos', 'adel-1', 0));
});
await check('Adelanto: un pago con 25 adelantos los descuenta y los devuelve en un solo lote', async () => {
  const db = asFinanzas();
  const ids = Array.from({ length: 25 }, (_, i) => `adel-multi-${i}`);
  for (const id of ids) await assertSucceeds(fin(db, 'adelantosTecnicos').doc(id).set(adelantoDe({ monto: 5 })));
  const lote = db.batch();
  lote.set(fin(db, 'pagosTecnicos').doc('p-multi'), pagoDe({ adelantos: ids.map((id) => ({ id, monto: 5 })) }));
  for (const id of ids) lote.update(fin(db, 'adelantosTecnicos').doc(id), { aplicado: 5, pagoId: 'p-multi' });
  await assertSucceeds(lote.commit());
  const anular = db.batch();
  anular.update(fin(db, 'pagosTecnicos').doc('p-multi'), { anulado: true, anuladoPor: 'fina', anuladoEn: 9 });
  for (const id of ids) anular.update(fin(db, 'adelantosTecnicos').doc(id), { aplicado: 0, pagoId: 'p-multi' });
  await assertSucceeds(anular.commit());
});
await check('Adelanto: se anula solo si no se descontó nada, a nombre de quien lo hace, y no se borra', async () => {
  await assertSucceeds(aplicarEnPago(asFinanzas(), 'p-ad2', 'adelantosTecnicos', 'adel-1', 10));
  await assertFails(fin(asFinanzas(), 'adelantosTecnicos').doc('adel-1').update({ anulado: true, anuladoPor: 'fina', anuladoEn: 9 }));
  await assertFails(fin(asFinanzas(), 'adelantosTecnicos').doc('adel-2').update({ anulado: true, anuladoPor: 'otro', anuladoEn: 9 }));
  await assertSucceeds(fin(asFinanzas(), 'adelantosTecnicos').doc('adel-2').update({ anulado: true, anuladoPor: 'fina', anuladoEn: 9 }));
  await assertFails(fin(asFinanzas(), 'adelantosTecnicos').doc('adel-2').update({ aplicado: 5 }));
  await assertFails(fin(asFinanzas(), 'adelantosTecnicos').doc('adel-1').delete());
});
await check('Cada técnico lee solo sus pagos y sus adelantos (para ver el aviso con la app abierta); no escribe ni lee los de otro', async () => {
  const propios = (db, nombre) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection(nombre).where('tecnico', '==', 'GERARDO MOLERO').get();
  await assertSucceeds(propios(asTecnico(), 'pagosTecnicos'));
  await assertSucceeds(propios(asTecnico(), 'adelantosTecnicos'));
  await assertFails(fin(asTecnico(), 'adelantosTecnicos').get());
  await assertFails(fin(asTecnico(), 'pagosTecnicos').get());
  await assertFails(fin(asTecnico(), 'adelantosTecnicos').doc('adel-3').set(adelantoDe({ por: 'tecnico' })));
  await assertFails(fin(asTecnico(), 'adelantosTecnicos').doc('adel-1').update({ aplicado: 0 }));
  await assertFails(fin(asOtroTecnico(), 'adelantosTecnicos').doc('adel-1').get());
});

// Pagos adicionales (un ítem del tabulador por su cantidad, en dólares): Finanzas y ADMIN los suman a un técnico; entran enteros en su próximo pago
const adicionalDe = (extra = {}) => ({ tecnico: 'GERARDO MOLERO', concepto: 'dom', nombre: 'Domingo trabajado', precio: 10, cantidad: 3, monto: 30, aplicado: 0, nota: '', por: 'fina', creadoEn: 6, anulado: false, notificado: true, ...extra });
await check('Pago adicional: Finanzas lo registra a su nombre (ítem, precio, cantidad y monto que cuadran, sin aplicar), con o sin nota; el ADMIN también', async () => {
  await assertSucceeds(fin(asFinanzas(), 'pagosAdicionales').doc('adic-1').set(adicionalDe()));
  await assertSucceeds(fin(asFinanzas(), 'pagosAdicionales').doc('adic-2').set(adicionalDe({ cantidad: 1, monto: 10, nota: 'Domingo 2 de noviembre', notificado: false })));
  await assertSucceeds(fin(asFinanzas(), 'pagosAdicionales').doc('adic-dec').set(adicionalDe({ precio: 15.5, cantidad: 3, monto: 46.5 })));
  await assertSucceeds(fin(asAdmin(), 'pagosAdicionales').doc('adic-admin').set(adicionalDe({ por: 'admin' })));
});
await check('Pago adicional: con el monto que no es precio por cantidad, sin ítem, con precio o cantidad malos, nota larga, ya aplicado, a nombre de otro, con campos de más o ya anulado no se guarda', async () => {
  const intentos = [{ monto: 31 }, { monto: 0 }, { monto: 100001, precio: 100000, cantidad: 2 }, { cantidad: 0, monto: 0 }, { cantidad: 100, monto: 1000 }, { cantidad: 1.5, monto: 15 }, { precio: 0, monto: 0 }, { precio: -10, monto: -30 }, { nombre: '' }, { nombre: 'x'.repeat(61) }, { concepto: '' }, { nota: 'x'.repeat(301) }, { aplicado: 10 }, { por: 'otro' }, { extra: 1 }, { anulado: true }, { tecnico: '' }, { notificado: 'si' }, { creadoEn: 'hoy' }];
  for (const [i, extra] of intentos.entries()) await assertFails(fin(asFinanzas(), 'pagosAdicionales').doc(`adic-mal-${i}`).set(adicionalDe(extra)));
  await assertFails(fin(asUsuario(), 'pagosAdicionales').doc('adic-usuario').set(adicionalDe({ por: 'usuario' })));
  await assertFails(fin(asTecnico(), 'pagosAdicionales').doc('adic-tecnico').set(adicionalDe({ por: 'tecnico' })));
});
await check('Pago adicional: al pagar entra (solo cambia aplicado, sin pasar del monto, con su pago en el mismo lote), al anular el pago se devuelve', async () => {
  await assertSucceeds(aplicarEnPago(asFinanzas(), 'p-pa1', 'pagosAdicionales', 'adic-1', 30));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-pa-x1', 'pagosAdicionales', 'adic-2', 11));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-pa-x2', 'pagosAdicionales', 'adic-2', -1));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-pa-x3', 'pagosAdicionales', 'adic-2', 5, { campos: { monto: 99 } }));
  // Sin el pago en el lote, con el pago de otro técnico, o con un pago que no lo trae en su lista de pagos adicionales, no entra nada.
  await assertFails(fin(asFinanzas(), 'pagosAdicionales').doc('adic-2').update({ aplicado: 5 }));
  await assertFails(fin(asFinanzas(), 'pagosAdicionales').doc('adic-2').update({ aplicado: 5, pagoId: 'p-pa1' }));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-pa-x4', 'pagosAdicionales', 'adic-2', 5, { tecnico: 'REINEL BRAVO' }));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-pa-x5', 'pagosAdicionales', 'adic-2', 5, { adicionales: [] }));
  // Devolverlo sin anular el pago tampoco.
  await assertFails(fin(asFinanzas(), 'pagosAdicionales').doc('adic-1').update({ aplicado: 0, pagoId: 'p-pa1' }));
  await assertSucceeds(anularConPago(asFinanzas(), 'p-pa1', 'pagosAdicionales', 'adic-1', 0));
});
await check('Pago adicional: se anula solo si no entró en ningún pago, a nombre de quien lo hace, y no se borra', async () => {
  await assertSucceeds(aplicarEnPago(asFinanzas(), 'p-pa2', 'pagosAdicionales', 'adic-1', 30));
  await assertFails(fin(asFinanzas(), 'pagosAdicionales').doc('adic-1').update({ anulado: true, anuladoPor: 'fina', anuladoEn: 9 }));
  await assertFails(fin(asFinanzas(), 'pagosAdicionales').doc('adic-2').update({ anulado: true, anuladoPor: 'otro', anuladoEn: 9 }));
  await assertSucceeds(fin(asFinanzas(), 'pagosAdicionales').doc('adic-2').update({ anulado: true, anuladoPor: 'fina', anuladoEn: 9 }));
  await assertFails(fin(asFinanzas(), 'pagosAdicionales').doc('adic-2').update({ aplicado: 5 }));
  await assertFails(fin(asFinanzas(), 'pagosAdicionales').doc('adic-1').delete());
});
await check('Pago adicional: cada técnico lee solo los suyos; no escribe ni lee los de otro', async () => {
  const propios = (db) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('pagosAdicionales').where('tecnico', '==', 'GERARDO MOLERO').get();
  await assertSucceeds(propios(asTecnico()));
  await assertFails(fin(asTecnico(), 'pagosAdicionales').get());
  await assertFails(fin(asOtroTecnico(), 'pagosAdicionales').doc('adic-1').get());
  await assertFails(fin(asTecnico(), 'pagosAdicionales').doc('adic-1').update({ aplicado: 0 }));
  await assertSucceeds(fin(asFinanzas(), 'pagosAdicionales').doc('adic-1').get());
});
// Pago adicional de INFRAESTRUCTURA (monto libre y motivo): solo con el permiso puedeAgregarPagos, con la forma fija y hasta 500 $; sin aviso, sin leer nada de Finanzas
const asInfraPagos = () => testEnv.authenticatedContext('infra-pagos-uid').firestore();
const adicionalInfraDe = (extra = {}) => ({ tecnico: 'GERARDO MOLERO', concepto: 'infraestructura', nombre: 'Infraestructura', precio: 12.5, cantidad: 1, monto: 12.5, aplicado: 0, nota: 'Cable extra en la NAP', por: 'infrapagos', creadoEn: 6, anulado: false, notificado: false, ...extra });
await check('Pago adicional de Infraestructura: con el permiso lo registra a su nombre (forma fija, monto hasta 500 y motivo); sin el permiso, desactivado o en otro rol no', async () => {
  await assertSucceeds(fin(asInfraPagos(), 'pagosAdicionales').doc('infra-1').set(adicionalInfraDe()));
  await assertSucceeds(fin(asInfraPagos(), 'pagosAdicionales').doc('infra-2').set(adicionalInfraDe({ precio: 500, monto: 500 })));
  await assertSucceeds(fin(asInfraPagos(), 'pagosAdicionales').doc('infra-3').set(adicionalInfraDe({ precio: 7, monto: 7 })));
  await assertFails(fin(asInfra(), 'pagosAdicionales').doc('infra-sin').set(adicionalInfraDe({ por: 'infra' })));
  await assertFails(fin(asInfraHistorial(), 'pagosAdicionales').doc('infra-hist').set(adicionalInfraDe({ por: 'infrahist' })));
  await assertFails(fin(testEnv.authenticatedContext('infra-pagos-off-uid').firestore(), 'pagosAdicionales').doc('infra-off').set(adicionalInfraDe({ por: 'infrapagos-off' })));
  await assertFails(fin(testEnv.authenticatedContext('almacen-con-pagos-uid').firestore(), 'pagosAdicionales').doc('alm-pagos').set(adicionalInfraDe({ por: 'almpagos' })));
});
await check('Pago adicional de Infraestructura: más de 500, sin motivo o con otro monto/precio/cantidad, con concepto o nombre propios, a nombre de otro, ya aplicado, anulado o con aviso, o con campos de más, no se guarda', async () => {
  const intentos = [{ precio: 500.01, monto: 500.01 }, { precio: 0, monto: 0 }, { precio: -5, monto: -5 }, { monto: 13 }, { cantidad: 2, monto: 25 }, { cantidad: 0, monto: 0 }, { nota: '' }, { nota: 'x'.repeat(301) }, { nota: 5 },
    { concepto: 'dom' }, { nombre: 'Domingo trabajado' }, { por: 'otro' }, { por: '' }, { aplicado: 5 }, { anulado: true }, { notificado: true }, { tecnico: '' }, { tecnico: 'x'.repeat(101) }, { creadoEn: 'ayer' }, { extra: 1 }, { pagoId: 'p1' }];
  for (const [i, extra] of intentos.entries()) await assertFails(fin(asInfraPagos(), 'pagosAdicionales').doc(`infra-mal-${i}`).set(adicionalInfraDe(extra)));
  const sinNota = adicionalInfraDe(); delete sinNota.nota;
  await assertFails(fin(asInfraPagos(), 'pagosAdicionales').doc('infra-sin-nota').set(sinNota));
});
await check('Pago adicional de Infraestructura: no lee, anula ni borra nada (ni lo suyo ni lo de Finanzas); lee los técnicos solo con el permiso; Finanzas ve y anula lo que registró', async () => {
  await assertFails(fin(asInfraPagos(), 'pagosAdicionales').doc('infra-1').get());
  await assertFails(fin(asInfraPagos(), 'pagosAdicionales').get());
  await assertFails(fin(asInfraPagos(), 'pagosAdicionales').doc('infra-1').update({ anulado: true, anuladoPor: 'infrapagos', anuladoEn: 9 }));
  await assertFails(fin(asInfraPagos(), 'pagosAdicionales').doc('infra-1').update({ monto: 1 }));
  await assertFails(fin(asInfraPagos(), 'pagosAdicionales').doc('infra-1').delete());
  await assertFails(fin(asInfraPagos(), 'pagosAdicionales').doc('adic-1').update({ anulado: true, anuladoPor: 'infrapagos', anuladoEn: 9 }));
  for (const c of ['pagosTecnicos', 'adelantosTecnicos', 'descuentosTecnicos', 'ajustesTecnicos']) await assertFails(fin(asInfraPagos(), c).get());
  await assertFails(fin(asInfraPagos(), 'adelantosTecnicos').doc('infra-adel').set({ tecnico: 'GERARDO MOLERO', monto: 5 }));
  await assertFails(datos(asInfraPagos()).collection('tarifasPago').doc('adicionales').set({ items: [{ id: 'dom', nombre: 'Domingo', precio: 10 }], por: 'infrapagos', en: 1 }));
  await assertFails(datos(asInfraPagos()).collection('users').doc('infra-pagos-uid').update({ puedeAgregarPagos: false }));
  await assertSucceeds(datos(asInfraPagos()).collection('technicians').get());
  await assertFails(datos(asInfra()).collection('technicians').get());
  await assertFails(datos(testEnv.authenticatedContext('infra-pagos-off-uid').firestore()).collection('technicians').get());
  await assertFails(datos(testEnv.authenticatedContext('almacen-con-pagos-uid').firestore()).collection('pagosAdicionales').get());
  await assertFails(datos(asInfraPagos()).collection('tickets').get());
  await assertSucceeds(fin(asFinanzas(), 'pagosAdicionales').doc('infra-1').get());
  await assertSucceeds(fin(asFinanzas(), 'pagosAdicionales').doc('infra-1').update({ anulado: true, anuladoPor: 'fina', anuladoEn: 9 }));
});
// Los ítems del tabulador: un solo documento, "adicionales", junto a las tarifas
const catalogoDe = (extra = {}) => ({ items: [{ id: 'dom', nombre: 'Domingo trabajado', precio: 10 }], por: 'fina', en: 1, ...extra });
await check('Ítems de pagos adicionales: Finanzas y ADMIN los guardan en tarifasPago/adicionales a su nombre; nadie más, ni con otro id ni con campos de más', async () => {
  await assertSucceeds(fin(asFinanzas(), 'tarifasPago').doc('adicionales').set(catalogoDe()));
  await assertSucceeds(fin(asFinanzas(), 'tarifasPago').doc('adicionales').set(catalogoDe({ items: [] })));
  await assertSucceeds(fin(asAdmin(), 'tarifasPago').doc('adicionales').set(catalogoDe({ por: 'admin' })));
  await assertSucceeds(fin(asFinanzas(), 'tarifasPago').doc('adicionales').get());
  const intentos = [{ por: 'otro' }, { en: 'hoy' }, { items: 'x' }, { items: Array.from({ length: 31 }, (_, i) => ({ id: `i${i}`, nombre: `Ítem ${i}`, precio: 1 })) }, { extra: 1 }];
  for (const extra of intentos) await assertFails(fin(asFinanzas(), 'tarifasPago').doc('adicionales').set(catalogoDe(extra)));
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('otro').set(catalogoDe()));
  await assertFails(fin(asUsuario(), 'tarifasPago').doc('adicionales').set(catalogoDe({ por: 'usuario' })));
  await assertFails(fin(asTecnico(), 'tarifasPago').doc('adicionales').set(catalogoDe({ por: 'tecnico' })));
  await assertFails(fin(asTecnico(), 'tarifasPago').doc('adicionales').get());
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('adicionales').delete());
});
// El pago a promotores: un solo documento, "promotores", con el precio por plan de una instalación y de una reconexión
const preciosPromotoresDe = (extra = {}) => ({ items: [{ planId: 'plan-100', nombre: 'Plan 100 megas', instalacion: 5, reconexion: 2.5 }], por: 'fina', en: 1, ...extra });
await check('Pago a promotores: Finanzas y ADMIN lo guardan en tarifasPago/promotores a su nombre y leen los planes; nadie más', async () => {
  await assertSucceeds(fin(asFinanzas(), 'tarifasPago').doc('promotores').set(preciosPromotoresDe()));
  await assertSucceeds(fin(asFinanzas(), 'tarifasPago').doc('promotores').set(preciosPromotoresDe({ items: [] })));
  await assertSucceeds(fin(asAdmin(), 'tarifasPago').doc('promotores').set(preciosPromotoresDe({ por: 'admin' })));
  await assertSucceeds(fin(asFinanzas(), 'tarifasPago').doc('promotores').get());
  await assertSucceeds(fin(asFinanzas(), 'planes').get());
  const intentos = [{ por: 'otro' }, { en: 'hoy' }, { items: 'x' }, { items: Array.from({ length: 51 }, (_, i) => ({ planId: `p${i}`, nombre: `Plan ${i}`, instalacion: 1 })) }, { extra: 1 }];
  for (const extra of intentos) await assertFails(fin(asFinanzas(), 'tarifasPago').doc('promotores').set(preciosPromotoresDe(extra)));
  await assertFails(fin(asUsuario(), 'tarifasPago').doc('promotores').set(preciosPromotoresDe({ por: 'usuario' })));
  await assertFails(fin(asTecnico(), 'tarifasPago').doc('promotores').get());
  await assertFails(fin(asFinanzas(), 'tarifasPago').doc('promotores').delete());
  await assertFails(datos(asCreadora()).collection('tarifasPago').doc('promotores').get());
  await assertFails(fin(asTecnico(), 'planes').get());
});

// Descuentos con motivo a los técnicos (Finanzas y ADMIN los crean; siempre con motivo; se restan del próximo pago como un adelanto)
const descuentoDe = (extra = {}) => ({ tecnico: 'GERARDO MOLERO', monto: 15, aplicado: 0, motivo: 'Equipo perdido', por: 'fina', creadoEn: 6, anulado: false, notificado: true, ...extra });
await check('Descuento: Finanzas lo registra a su nombre, en dólares, con motivo y sin descontar nada todavía; el ADMIN también', async () => {
  await assertSucceeds(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-1').set(descuentoDe()));
  await assertSucceeds(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-2').set(descuentoDe({ notificado: false })));
  await assertSucceeds(fin(asAdmin(), 'descuentosTecnicos').doc('desc-admin').set(descuentoDe({ por: 'admin', motivo: 'Multa por llegar tarde' })));
});
await check('Descuento programado: con "desde" (día de Caracas) y, en cuotas, la cuota, las cuotas y el total del plan', async () => {
  await assertSucceeds(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-prog-1').set(descuentoDe({ desde: '2026-11-05' })));
  await assertSucceeds(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-prog-2').set(descuentoDe({ monto: 20, desde: '2026-11-05', cuota: 1, cuotas: 4, totalPlan: 80 })));
  await assertSucceeds(fin(asAdmin(), 'descuentosTecnicos').doc('desc-prog-3').set(descuentoDe({ por: 'admin', monto: 20, desde: '2026-11-12', cuota: 2, cuotas: 4, totalPlan: 80, notificado: false })));
});
await check('Descuento programado: fecha mal escrita, cuotas sueltas o fuera de rango, cuota mayor que las cuotas o total menor que la cuota no se guardan', async () => {
  const malos = [
    { desde: '05/11/2026' }, { desde: 20261105 }, { desde: '2026-11-5' },
    { cuota: 1, cuotas: 4, totalPlan: 80 },
    { desde: '2026-11-05', cuotas: 4, totalPlan: 80 },
    { desde: '2026-11-05', cuota: 1, cuotas: 1, totalPlan: 15 },
    { desde: '2026-11-05', cuota: 1, cuotas: 13, totalPlan: 195 },
    { desde: '2026-11-05', cuota: 5, cuotas: 4, totalPlan: 80 },
    { desde: '2026-11-05', cuota: 0, cuotas: 4, totalPlan: 80 },
    { desde: '2026-11-05', cuota: 1, cuotas: 4, totalPlan: 10 },
    { desde: '2026-11-05', cuota: 1, cuotas: 4 },
    { desde: '2026-11-05', cuota: 1, cuotas: 4, totalPlan: 2000000 },
  ];
  for (const [i, extra] of malos.entries()) await assertFails(fin(asFinanzas(), 'descuentosTecnicos').doc(`desc-prog-mal-${i}`).set(descuentoDe(extra)));
  await assertFails(fin(asTecnico(), 'descuentosTecnicos').doc('desc-prog-tecnico').set(descuentoDe({ por: 'tecnico', desde: '2026-11-05' })));
});
await check('Descuento programado: se anula mientras no se descuente, como cualquier descuento', () => assertSucceeds(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-prog-1').update({ anulado: true, anuladoPor: 'fina', anuladoEn: 7 })));
await check('Descuento: sin motivo (vacío o de más de 300 letras), sin monto, ya descontado, a nombre de otro, con campos de más o ya anulado no se guarda', async () => {
  const intentos = [{ motivo: '' }, { motivo: 'x'.repeat(301) }, { motivo: 5 }, { monto: 0 }, { monto: -5 }, { monto: 100001 }, { monto: 'diez' }, { aplicado: 10 }, { por: 'otro' }, { extra: 1 }, { anulado: true }, { tecnico: '' }, { notificado: 'si' }, { creadoEn: 'hoy' }];
  for (const [i, extra] of intentos.entries()) await assertFails(fin(asFinanzas(), 'descuentosTecnicos').doc(`desc-mal-${i}`).set(descuentoDe(extra)));
  const sinMotivo = descuentoDe(); delete sinMotivo.motivo;
  await assertFails(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-sin-motivo').set(sinMotivo));
  await assertFails(fin(asUsuario(), 'descuentosTecnicos').doc('desc-usuario').set(descuentoDe({ por: 'usuario' })));
  await assertFails(fin(asTecnico(), 'descuentosTecnicos').doc('desc-tecnico').set(descuentoDe({ por: 'tecnico' })));
});
await check('Descuento: al pagar se descuenta (solo cambia aplicado, sin pasar del monto, con su pago en el mismo lote), al anular el pago se devuelve', async () => {
  await assertSucceeds(aplicarEnPago(asFinanzas(), 'p-de1', 'descuentosTecnicos', 'desc-1', 10));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-de-x1', 'descuentosTecnicos', 'desc-1', 20));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-de-x2', 'descuentosTecnicos', 'desc-1', -1));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-de-x3', 'descuentosTecnicos', 'desc-1', 12, { campos: { monto: 99 } }));
  // Sin el pago en el lote, con el pago de otro técnico, o con un pago que no lo trae en su lista de descuentos, no se descuenta nada.
  await assertFails(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-1').update({ aplicado: 12 }));
  await assertFails(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-1').update({ aplicado: 12, pagoId: 'p-de1' }));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-de-x4', 'descuentosTecnicos', 'desc-1', 12, { tecnico: 'REINEL BRAVO' }));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-de-x5', 'descuentosTecnicos', 'desc-1', 12, { descuentosManuales: [] }));
  // Devolverlo sin anular el pago tampoco.
  await assertFails(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-1').update({ aplicado: 0, pagoId: 'p-de1' }));
  await assertSucceeds(anularConPago(asFinanzas(), 'p-de1', 'descuentosTecnicos', 'desc-1', 0));
});
await check('Descuento: se anula solo si no se descontó nada, a nombre de quien lo hace (Finanzas o ADMIN), y no se borra', async () => {
  await assertSucceeds(aplicarEnPago(asFinanzas(), 'p-de2', 'descuentosTecnicos', 'desc-1', 5));
  await assertFails(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-1').update({ anulado: true, anuladoPor: 'fina', anuladoEn: 9 }));
  await assertFails(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-2').update({ anulado: true, anuladoPor: 'otro', anuladoEn: 9 }));
  await assertSucceeds(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-2').update({ anulado: true, anuladoPor: 'fina', anuladoEn: 9 }));
  await assertSucceeds(fin(asAdmin(), 'descuentosTecnicos').doc('desc-admin').update({ anulado: true, anuladoPor: 'admin', anuladoEn: 9 }));
  await assertFails(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-2').update({ aplicado: 5 }));
  await assertFails(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-1').update({ motivo: 'Otro motivo' }));
  await assertFails(fin(asFinanzas(), 'descuentosTecnicos').doc('desc-1').delete());
});
await check('Descuento: el técnico lee solo los suyos; no escribe ni lee los de otro', async () => {
  const propios = (db, nombre) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection(nombre).where('tecnico', '==', 'GERARDO MOLERO').get();
  await assertSucceeds(propios(asTecnico(), 'descuentosTecnicos'));
  await assertFails(fin(asTecnico(), 'descuentosTecnicos').get());
  await assertFails(fin(asTecnico(), 'descuentosTecnicos').doc('desc-1').update({ aplicado: 0 }));
  await assertFails(fin(asOtroTecnico(), 'descuentosTecnicos').doc('desc-1').get());
  await assertFails(fin(asUsuario(), 'descuentosTecnicos').doc('desc-1').get());
});

// Revisión de pagos (la barrera antes de Finanzas): solo el ADMIN escribe; Finanzas la lee
// `pendientePago` va con el estado (true solo si está aprobada), salvo que la prueba lo pida de otra forma.
const revisionDe = (extra = {}) => {
  const r = { estado: 'APROBADA', motivo: '', firma: 'abc123', dia: '2026-10-27', codigo: 'IO1', tecnico: 'GERARDO MOLERO', concepto: 'INSTALACION', tecnicoCorregido: '', conceptoCorregido: '', por: 'admin', en: 10, historial: [{ estado: 'APROBADA', por: 'admin', en: 10 }], ...extra };
  return { pendientePago: r.estado === 'APROBADA' && !r.pagoId, ...r };
};
await check('Revisión: el administrador aprueba a su nombre y Finanzas la lee', async () => {
  await assertSucceeds(fin(asAdmin(), 'revisionPagos').doc('rev-1').set(revisionDe()));
  await assertSucceeds(fin(asFinanzas(), 'revisionPagos').doc('rev-1').get());
  await assertSucceeds(fin(asFinanzas(), 'revisionPagos').get());
});
await check('Revisión: retener y excluir piden motivo; aprobar no', async () => {
  await assertFails(fin(asAdmin(), 'revisionPagos').doc('rev-2').set(revisionDe({ estado: 'RETENIDA', motivo: '' })));
  await assertFails(fin(asAdmin(), 'revisionPagos').doc('rev-3').set(revisionDe({ estado: 'EXCLUIDA', motivo: '' })));
  await assertSucceeds(fin(asAdmin(), 'revisionPagos').doc('rev-2').set(revisionDe({ estado: 'RETENIDA', motivo: 'Falta confirmar el cobro' })));
  await assertSucceeds(fin(asAdmin(), 'revisionPagos').doc('rev-3').set(revisionDe({ estado: 'EXCLUIDA', motivo: 'Orden de prueba' })));
  await assertSucceeds(fin(asAdmin(), 'revisionPagos').doc('rev-4').set(revisionDe({ estado: 'PENDIENTE', tecnicoCorregido: 'REINEL BRAVO', conceptoCorregido: 'MUDANZA_EXTERNA' })));
});
await check('Revisión: ni Finanzas, ni la oficina ni el técnico la escriben; el ADMIN no firma a nombre de otro ni inventa estados, conceptos o campos', async () => {
  await assertFails(fin(asFinanzas(), 'revisionPagos').doc('rev-x').set(revisionDe({ por: 'fina' })));
  await assertFails(fin(asUsuario(), 'revisionPagos').doc('rev-x').set(revisionDe({ por: 'usuario' })));
  await assertFails(fin(asTecnico(), 'revisionPagos').doc('rev-x').set(revisionDe()));
  await assertFails(fin(asAdmin(), 'revisionPagos').doc('rev-x').set(revisionDe({ por: 'otro' })));
  await assertFails(fin(asAdmin(), 'revisionPagos').doc('rev-x').set(revisionDe({ estado: 'PAGADA' })));
  await assertFails(fin(asAdmin(), 'revisionPagos').doc('rev-x').set(revisionDe({ conceptoCorregido: 'REGALO' })));
  await assertFails(fin(asAdmin(), 'revisionPagos').doc('rev-x').set(revisionDe({ extra: 1 })));
  await assertFails(fin(asAdmin(), 'revisionPagos').doc('rev-x').set(revisionDe({ dia: 'ayer' })));
  await assertFails(fin(asAdmin(), 'revisionPagos').doc('rev-x').set(revisionDe({ historial: 'nada' })));
});
await check('Revisión: la oficina y el técnico no la leen; el ADMIN puede deshacer borrándola y Finanzas no', async () => {
  await assertFails(fin(asUsuario(), 'revisionPagos').get());
  await assertFails(fin(asTecnico(), 'revisionPagos').get());
  await assertFails(fin(asFinanzas(), 'revisionPagos').doc('rev-1').delete());
  await assertSucceeds(fin(asAdmin(), 'revisionPagos').doc('rev-1').delete());
});

// Descuentos y bonos por una orden pasada de un técnico a otro (los crea el ADMIN al aprobar; Finanzas solo mueve `aplicado`)
const ajusteDe = (extra = {}) => ({ tecnico: 'GERARDO MOLERO', tipo: 'DESCUENTO', monto: 6, aplicado: 0, clave: 'o1', codigo: 'IO2', claveOrigen: 'o0', codigoOrigen: 'IO1', de: 'GERARDO MOLERO', a: 'REINEL BRAVO', por: 'admin', creadoEn: 20, notificado: true, ...extra });
const bonoDe = (extra = {}) => ajusteDe({ tecnico: 'REINEL BRAVO', tipo: 'BONO', ...extra });
await check('Ajustes: el administrador crea el descuento al técnico de antes y el bono al nuevo, a su nombre', async () => {
  await assertSucceeds(fin(asAdmin(), 'ajustesTecnicos').doc('desc_o1').set(ajusteDe()));
  await assertSucceeds(fin(asAdmin(), 'ajustesTecnicos').doc('bono_o1').set(bonoDe()));
  await assertSucceeds(fin(asFinanzas(), 'ajustesTecnicos').get());
});
await check('Ajustes: no se inventan: el descuento es de quien perdió la orden y el bono de quien la recibió, con monto positivo y sin nada aplicado', async () => {
  await assertFails(fin(asAdmin(), 'ajustesTecnicos').doc('x1').set(ajusteDe({ tecnico: 'REINEL BRAVO' })));
  await assertFails(fin(asAdmin(), 'ajustesTecnicos').doc('x2').set(bonoDe({ tecnico: 'GERARDO MOLERO' })));
  await assertFails(fin(asAdmin(), 'ajustesTecnicos').doc('x3').set(ajusteDe({ monto: 0 })));
  await assertFails(fin(asAdmin(), 'ajustesTecnicos').doc('x4').set(ajusteDe({ monto: -3 })));
  await assertFails(fin(asAdmin(), 'ajustesTecnicos').doc('x5').set(ajusteDe({ aplicado: 2 })));
  await assertFails(fin(asAdmin(), 'ajustesTecnicos').doc('x6').set(ajusteDe({ tipo: 'REGALO' })));
  await assertFails(fin(asAdmin(), 'ajustesTecnicos').doc('x7').set(ajusteDe({ a: 'GERARDO MOLERO' })));
  await assertFails(fin(asAdmin(), 'ajustesTecnicos').doc('x8').set(ajusteDe({ por: 'otro' })));
  await assertFails(fin(asAdmin(), 'ajustesTecnicos').doc('x9').set(ajusteDe({ extra: 1 })));
});
await check('Ajustes: Finanzas, la oficina y el técnico no los crean ni los borran', async () => {
  await assertFails(fin(asFinanzas(), 'ajustesTecnicos').doc('y1').set(ajusteDe({ por: 'fina' })));
  await assertFails(fin(asUsuario(), 'ajustesTecnicos').doc('y2').set(ajusteDe({ por: 'usuario' })));
  await assertFails(fin(asTecnico(), 'ajustesTecnicos').doc('y3').set(ajusteDe()));
  await assertFails(fin(asFinanzas(), 'ajustesTecnicos').doc('desc_o1').delete());
  await assertFails(fin(asTecnico(), 'ajustesTecnicos').doc('desc_o1').delete());
});
await check('Ajustes: el técnico lee solo los suyos; la oficina no los lee', async () => {
  await assertSucceeds(fin(asTecnico(), 'ajustesTecnicos').doc('desc_o1').get());
  await assertFails(fin(asTecnico(), 'ajustesTecnicos').doc('bono_o1').get());
  await assertFails(fin(asOtroTecnico(), 'ajustesTecnicos').doc('desc_o1').get());
  await assertFails(fin(asUsuario(), 'ajustesTecnicos').get());
});
await check('Ajustes: Finanzas solo mueve `aplicado` (sin pasar de monto, con su pago en el mismo lote) y el ADMIN no lo toca ni lo borra una vez aplicado', async () => {
  // El bono es de REINEL BRAVO: entra en un pago suyo.
  await assertSucceeds(aplicarEnPago(asFinanzas(), 'p-aj1', 'ajustesTecnicos', 'bono_o1', 6, { tecnico: 'REINEL BRAVO' }));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-aj-x1', 'ajustesTecnicos', 'desc_o1', 7));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-aj-x2', 'ajustesTecnicos', 'desc_o1', 3, { campos: { monto: 1 } }));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-aj-x3', 'ajustesTecnicos', 'desc_o1', -1));
  await assertFails(aplicarEnPago(asFinanzas(), 'p-aj-x4', 'ajustesTecnicos', 'desc_o1', 3, { tecnico: 'REINEL BRAVO' }));
  await assertFails(fin(asFinanzas(), 'ajustesTecnicos').doc('desc_o1').update({ aplicado: 3 }));
  await assertFails(fin(asAdmin(), 'ajustesTecnicos').doc('bono_o1').delete());
  // Quitar un descuento aplicado sin anular el pago no se puede; anulando el pago en el mismo lote, sí.
  await assertFails(fin(asFinanzas(), 'ajustesTecnicos').doc('bono_o1').update({ aplicado: 0 }));
  await assertFails(fin(asFinanzas(), 'ajustesTecnicos').doc('bono_o1').update({ aplicado: 0, pagoId: 'p-aj1' }));
  await assertSucceeds(anularConPago(asFinanzas(), 'p-aj1', 'ajustesTecnicos', 'bono_o1', 0));
});
await check('Ajustes: el ADMIN vuelve a guardar o borra los que no se han aplicado', async () => {
  await assertSucceeds(fin(asAdmin(), 'ajustesTecnicos').doc('bono_o1').set(bonoDe({ monto: 8 })));
  await assertSucceeds(fin(asAdmin(), 'ajustesTecnicos').doc('bono_o1').delete());
  await assertSucceeds(fin(asAdmin(), 'ajustesTecnicos').doc('desc_o1').delete());
});
await check('Revisión: el descuento es un número no negativo', async () => {
  await assertSucceeds(fin(asAdmin(), 'revisionPagos').doc('rev-d1').set(revisionDe({ estado: 'PENDIENTE', tecnicoCorregido: 'REINEL BRAVO', descuento: 6 })));
  await assertFails(fin(asAdmin(), 'revisionPagos').doc('rev-d2').set(revisionDe({ estado: 'PENDIENTE', tecnicoCorregido: 'REINEL BRAVO', descuento: -1 })));
  await assertFails(fin(asAdmin(), 'revisionPagos').doc('rev-d3').set(revisionDe({ estado: 'PENDIENTE', tecnicoCorregido: 'REINEL BRAVO', descuento: 'seis' })));
});
await check('Revisión: la decisión de la garantía lleva la orden original o el motivo de no descontar', async () => {
  await assertSucceeds(fin(asAdmin(), 'revisionPagos').doc('rev-g1').set(revisionDe({ estado: 'PENDIENTE', descuento: 6, descuentoDe: { id: 'o0', codigo: 'IO1', tecnico: 'GERARDO MOLERO' } })));
  await assertSucceeds(fin(asAdmin(), 'revisionPagos').doc('rev-g2').set(revisionDe({ estado: 'APROBADA', garantiaSinDescuento: 'Garantía de la empresa' })));
  await assertFails(fin(asAdmin(), 'revisionPagos').doc('rev-g3').set(revisionDe({ descuentoDe: { id: '', codigo: 'IO1', tecnico: 'X' } })));
  await assertFails(fin(asAdmin(), 'revisionPagos').doc('rev-g4').set(revisionDe({ descuentoDe: { id: 'o0', codigo: 'IO1', tecnico: 'X', extra: 1 } })));
  await assertFails(fin(asAdmin(), 'revisionPagos').doc('rev-g5').set(revisionDe({ garantiaSinDescuento: '' })));
  await assertFails(fin(asFinanzas(), 'revisionPagos').doc('rev-g6').set(revisionDe({ por: 'fina', descuento: 6 })));
});
await check('Pagos: se paga un bono solo (sin órdenes) y el neto puede pasar del total si hay bono', async () => {
  await assertSucceeds(fin(asFinanzas(), 'pagosTecnicos').doc('p-bono').set(pagoDe({ total: 0, cantidadOrdenes: 0, bonos: 6, neto: 6, cantidades: {}, tarifas: {}, ajustes: [{ id: 'bono_o1', monto: 6, tipo: 'BONO' }] })));
  await assertSucceeds(fin(asFinanzas(), 'pagosTecnicos').doc('p-bono2').set(pagoDe({ bonos: 6, neto: 29.5, ajustes: [{ id: 'bono_o1', monto: 6, tipo: 'BONO' }] })));
  await assertSucceeds(fin(asFinanzas(), 'pagosTecnicos').doc('p-desc').set(pagoDe({ descuento: 6, neto: 17.5, ajustes: [{ id: 'desc_o1', monto: 6, tipo: 'DESCUENTO' }] })));
});
await check('Pagos: sin órdenes ni bono no se paga, y el neto no pasa de total más bono', async () => {
  await assertFails(fin(asFinanzas(), 'pagosTecnicos').doc('p-x1').set(pagoDe({ total: 0, cantidadOrdenes: 0, neto: 0 })));
  await assertFails(fin(asFinanzas(), 'pagosTecnicos').doc('p-x2').set(pagoDe({ neto: 30 })));
  await assertFails(fin(asFinanzas(), 'pagosTecnicos').doc('p-x3').set(pagoDe({ bonos: 6, neto: 40 })));
  await assertFails(fin(asFinanzas(), 'pagosTecnicos').doc('p-x4').set(pagoDe({ bonos: -2 })));
});

// Finanzas marca las filas de VN y TA que paga; mientras están pagadas la oficina no las edita ni las borra
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  const col = ctx.firestore().collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('registroVnTa');
  await col.doc('pagable-1').set(filaDe('admin', { codigo: 'VAN07', tecnico: 'GERARDO MOLERO' }));
  await col.doc('pagable-2').set(filaDe('usuario', { codigo: 'TA07', trabajo: 'TA', tecnico: 'GERARDO MOLERO' }));
});
await check('FINANZAS marca la fila con el pago (solo pagoId y pagadoEn) y la desmarca al anular', async () => {
  await assertSucceeds(filaVnTa(asFinanzas(), 'pagable-1').update({ pagoId: 'p-vnta', pagadoEn: 10 }));
  await assertFails(filaVnTa(asFinanzas(), 'pagable-2').update({ pagoId: 'p-vnta', pagadoEn: 10, tecnico: 'OTRO' }));
  await assertFails(filaVnTa(asFinanzas(), 'pagable-2').update({ fecha: '2026-10-12' }));
  await assertFails(filaVnTa(asFinanzas(), 'pagable-2').update({ pagoId: 5, pagadoEn: 10 }));
  await assertFails(filaVnTa(asFinanzas(), 'pagable-2').delete());
});
await check('la oficina no edita ni borra una fila pagada, ni se marca sola como pagada', async () => {
  await assertFails(filaVnTa(asAdmin(), 'pagable-1').update({ tecnico: 'OTRO', fecha: '2026-10-11', observacion: 'x', actualizadoEn: 2 }));
  await assertFails(filaVnTa(asAdmin(), 'pagable-1').delete());
  await assertFails(filaVnTa(asUsuario(), 'pagable-2').update({ pagoId: 'inventado', pagadoEn: 1 }));
  await assertFails(filaVnTa(asUsuario(), 'nueva-pagada').set(filaDe('usuario', { codigo: 'VAN08', pagoId: 'p', pagadoEn: 1 })));
});
await check('al anular el pago la fila vuelve a ser de la oficina', async () => {
  await assertSucceeds(filaVnTa(asFinanzas(), 'pagable-1').update({ pagoId: '', pagadoEn: 0 }));
  await assertSucceeds(filaVnTa(asAdmin(), 'pagable-1').update({ tecnico: 'OTRO', observacion: 'corregida', actualizadoEn: 3, fecha: '2026-10-11', codigo: 'VAN07', trabajo: 'VN', operador: 'Renny Cova', creadoPor: 'admin', creadoEn: 1000 }));
  await assertSucceeds(filaVnTa(asAdmin(), 'pagable-1').delete());
});

// --- Sesión: hay que haber escrito la clave en las últimas 24 horas (7 días si es TECNICO), más 10 minutos de margen ---
const horasAtras = (h, min = 0) => Math.floor(Date.now() / 1000) - h * 3600 - min * 60;
const diasAtras = (d, min = 0) => horasAtras(d * 24, min);
const conInicioDeSesion = (uid, authTime) => testEnv.authenticatedContext(uid, { auth_time: authTime }).firestore();
const perfilPropio = (db, uid) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('users').doc(uid);

await check('sesión: con el inicio de sesión de hace 23 horas todo sigue funcionando (oficina y técnico)', async () => {
  for (const uid of ['usuario-uid', 'tecnico-uid']) {
    await assertSucceeds(perfilPropio(conInicioDeSesion(uid, horasAtras(23)), uid).get());
    await assertSucceeds(formasPagoPath(conInicioDeSesion(uid, horasAtras(23))).get());
  }
});
await check('sesión: dentro del margen (24 h y 5 min) aún se permite, para que la app cierre la sesión primero', async () => {
  await assertSucceeds(formasPagoPath(conInicioDeSesion('usuario-uid', horasAtras(24, 5))).get());
});
await check('sesión: pasadas 24 h y 10 min se rechaza todo a la oficina, también el perfil propio y las lecturas', async () => {
  await assertFails(perfilPropio(conInicioDeSesion('usuario-uid', horasAtras(24, 15)), 'usuario-uid').get());
  await assertFails(formasPagoPath(conInicioDeSesion('usuario-uid', horasAtras(25))).get());
  await assertFails(ticketPath(conInicioDeSesion('admin-uid', horasAtras(48)), 'ticket-de-reinel').get());
});
await check('sesión: una sesión vencida no puede escribir (ni siquiera el ADMIN)', async () => {
  await assertFails(conInicioDeSesion('admin-uid', horasAtras(30)).collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('config').doc('prueba-sesion').set({ x: 1 }));
});
await check('sesión técnico: con 3 y con 6 días desde el inicio de sesión sigue funcionando (lo suyo y su token de push)', async () => {
  for (const dias of [3, 6]) {
    const db = conInicioDeSesion('tecnico-uid', diasAtras(dias));
    await assertSucceeds(perfilPropio(db, 'tecnico-uid').get());
    await assertSucceeds(formasPagoPath(db).get());
    await assertSucceeds(perfilPropio(db, 'tecnico-uid').update({ fcmTokens: ['token-de-prueba'] }));
  }
});
await check('fcmTokens: hasta 10 tokens pasa, más de 10 se rechaza', async () => {
  const db = conInicioDeSesion('tecnico-uid', horasAtras(1));
  const diezTokens = Array.from({ length: 10 }, (_, i) => `token-${i}`);
  await assertSucceeds(perfilPropio(db, 'tecnico-uid').update({ fcmTokens: diezTokens }));
  const onceTokens = Array.from({ length: 11 }, (_, i) => `token-${i}`);
  await assertFails(perfilPropio(db, 'tecnico-uid').update({ fcmTokens: onceTokens }));
  // Un perfil que ya tenía de más (de antes del tope) puede quitar uno (cerrar sesión) o recortar y dejar el nuevo, pero no crecer.
  await testEnv.withSecurityRulesDisabled(async (ctx) => perfilPropio(ctx.firestore(), 'tecnico-uid').update({ fcmTokens: Array.from({ length: 14 }, (_, i) => `viejo-${i}`) }));
  await assertFails(perfilPropio(db, 'tecnico-uid').update({ fcmTokens: Array.from({ length: 15 }, (_, i) => `viejo-${i}`) }));
  await assertSucceeds(perfilPropio(db, 'tecnico-uid').update({ fcmTokens: Array.from({ length: 13 }, (_, i) => `viejo-${i}`) }));
  await assertSucceeds(perfilPropio(db, 'tecnico-uid').update({ fcmTokens: tokensConEste(Array.from({ length: 13 }, (_, i) => `viejo-${i}`), 'nuevo') }));
});
await check('sesión técnico: con más de 24 h (27 h y 6 días) todavía lee sus órdenes y su técnico (las reglas no se pasan de las 1.000 expresiones)', async () => {
  for (const horas of [27, 24 * 6]) {
    const db = conInicioDeSesion('tecnico-uid', horasAtras(horas));
    const datos = db.collection('artifacts').doc(APP_ID).collection('public').doc('data');
    await assertSucceeds(datos.collection('tickets').where('tecnico', '==', 'GERARDO MOLERO').get());
    await assertSucceeds(datos.collection('technicians').where('name', '==', 'GERARDO MOLERO').get());
  }
});
await check('sesión técnico: pasados 7 días y 10 min se rechaza todo, también lo suyo', async () => {
  const db = conInicioDeSesion('tecnico-uid', diasAtras(7, 15));
  await assertFails(perfilPropio(db, 'tecnico-uid').get());
  await assertFails(formasPagoPath(db).get());
  await assertFails(perfilPropio(db, 'tecnico-uid').update({ fcmTokens: ['otro-token'] }));
});
await check('sesión: solo el técnico tiene los 7 días; con 3 días de sesión la oficina ya no entra', async () => {
  for (const uid of ['admin-uid', 'usuario-uid', 'almacen-uid']) {
    await assertFails(formasPagoPath(conInicioDeSesion(uid, diasAtras(3))).get());
    await assertFails(perfilPropio(conInicioDeSesion(uid, diasAtras(3)), uid).get());
  }
});
await check('sesión: los 7 días del técnico no le dan acceso al perfil de otro', async () => {
  await assertFails(perfilPropio(conInicioDeSesion('tecnico-uid', diasAtras(3)), 'admin-uid').get());
});
await check('sesión: un token sin hora de inicio de sesión se rechaza', async () => {
  await assertFails(testEnv.authenticatedContext('tecnico-uid', { auth_time: undefined }).firestore().collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('config').doc('formasPago').get());
});
await check('sesión: al volver a iniciar sesión (hora nueva) vuelve a funcionar', async () => {
  await assertSucceeds(formasPagoPath(conInicioDeSesion('usuario-uid', horasAtras(0))).get());
});

// --- Sesión cerrada por el administrador (`sesionCerradaEn`, en milisegundos): las reglas rechazan lo que venga de un inicio de sesión anterior a esa hora ---
// El cierre fue hace una hora, en el milisegundo 999 de su segundo: las horas se comparan en segundos enteros, como cierreForzado (utils/sesion).
const CIERRE_S = horasAtras(1);
const CIERRE_MS = CIERRE_S * 1000 + 999;
const antesDelCierre = CIERRE_S - 1;
const CUENTAS_CERRADAS = {
  'cerrada-admin-uid': { role: 'ADMIN', disabled: false, username: 'lfernandez' },
  'cerrada-usuario-uid': { role: 'USUARIO', disabled: false, username: 'cerrada-usuario', puedeCerrar: true },
  'cerrada-tecnico-uid': { role: 'TECNICO', disabled: false, username: 'cerrada-tecnico', tecnicoAsociado: 'GERARDO MOLERO' },
  'cerrada-lectura-uid': { role: 'ADMIN_LECTURA', disabled: false, username: 'cerrada-lectura' },
};
const sembrarCerradas = (extra = { sesionCerradaEn: CIERRE_MS }) => testEnv.withSecurityRulesDisabled(async (ctx) => {
  for (const [uid, perfil] of Object.entries(CUENTAS_CERRADAS)) await perfilPropio(ctx.firestore(), uid).set({ ...perfil, ...extra });
});
const conLaSesion = (uid, authTime) => conInicioDeSesion(uid, authTime);
const configPrueba = (db) => db.collection('artifacts').doc(APP_ID).collection('public').doc('data').collection('config').doc('prueba-cierre');
await sembrarCerradas();

await check('sesión cerrada: una sesión anterior al cierre no lee ni escribe nada (oficina, técnico y solo lectura)', async () => {
  const admin = conLaSesion('cerrada-admin-uid', antesDelCierre);
  await assertFails(ticketPath(admin, 'ticket-de-gerardo').get());
  await assertFails(formasPagoPath(admin).get());
  await assertFails(configPrueba(admin).set({ x: 1 }));
  await assertFails(perfilPropio(admin, 'tecnico-uid').get());
  await assertFails(perfilPropio(admin, 'tecnico-uid').update({ nombre: 'x' }));
  const usuario = conLaSesion('cerrada-usuario-uid', antesDelCierre);
  await assertFails(ticketPath(usuario, 'ticket-de-gerardo').get());
  await assertFails(ticketPath(usuario, 'ticket-de-gerardo').update({ observacion: 'x' }));
  await assertFails(formasPagoPath(usuario).get());
  const tecnico = conLaSesion('cerrada-tecnico-uid', antesDelCierre);
  await assertFails(ticketPath(tecnico, 'ticket-de-gerardo').get());
  await assertFails(ticketPath(tecnico, 'ticket-de-gerardo').update({ observacionTecnico: 'x' }));
  await assertFails(formasPagoPath(tecnico).get());
  await assertFails(configPrueba(conLaSesion('cerrada-lectura-uid', antesDelCierre)).get());
  await assertFails(ticketPath(conLaSesion('cerrada-lectura-uid', antesDelCierre), 'ticket-de-gerardo').get());
});

await check('sesión cerrada: un técnico con la sesión de 3 días (dentro de sus 7) tampoco entra si se la cerraron después', async () => {
  const db = conLaSesion('cerrada-tecnico-uid', diasAtras(3));
  await assertFails(formasPagoPath(db).get());
  await assertFails(ticketPath(db, 'ticket-de-gerardo').get());
});

await check('sesión cerrada: sigue leyendo SU perfil (get), que es donde la app ve el cierre y sale con su aviso; no el de otro', async () => {
  for (const uid of Object.keys(CUENTAS_CERRADAS)) {
    const leido = await assertSucceeds(perfilPropio(conLaSesion(uid, antesDelCierre), uid).get());
    if (leido.data().sesionCerradaEn !== CIERRE_MS) throw new Error(`${uid}: no llegó sesionCerradaEn`);
  }
  await assertFails(perfilPropio(conLaSesion('cerrada-tecnico-uid', antesDelCierre), 'tecnico-uid').get());
  // Pero la sesión vencida sigue como antes: ni su perfil.
  await assertFails(perfilPropio(conLaSesion('cerrada-usuario-uid', horasAtras(25)), 'cerrada-usuario-uid').get());
});

await check('sesión cerrada: la escucha en vivo de SU perfil recibe el cierre (no un permission-denied)', async () => {
  await sembrarCerradas({});
  for (const uid of Object.keys(CUENTAS_CERRADAS)) {
    const db = conLaSesion(uid, antesDelCierre);
    let dejar;
    let espera;
    const llegoElCierre = new Promise((resolve, reject) => {
      espera = setTimeout(() => reject(new Error(`${uid}: la escucha no recibió el cierre`)), 10000);
      let primera = true;
      dejar = perfilPropio(db, uid).onSnapshot((snap) => {
        if (primera) {
          primera = false;
          testEnv.withSecurityRulesDisabled(async (ctx) => perfilPropio(ctx.firestore(), uid).update({ sesionCerradaEn: CIERRE_MS })).catch(reject);
          return;
        }
        if (snap.data()?.sesionCerradaEn === CIERRE_MS) resolve();
      }, reject);
    });
    try { await llegoElCierre; } finally { clearTimeout(espera); dejar?.(); }
  }
});

await check('sesión cerrada: al volver a entrar (también en el mismo segundo del cierre) todo funciona', async () => {
  await sembrarCerradas();
  for (const inicio of [CIERRE_S, CIERRE_S + 1, horasAtras(0)]) {
    await assertSucceeds(ticketPath(conLaSesion('cerrada-admin-uid', inicio), 'ticket-de-gerardo').get());
    await assertSucceeds(configPrueba(conLaSesion('cerrada-admin-uid', inicio)).set({ x: 1 }));
    await assertSucceeds(formasPagoPath(conLaSesion('cerrada-usuario-uid', inicio)).get());
    await assertSucceeds(ticketPath(conLaSesion('cerrada-tecnico-uid', inicio), 'ticket-de-gerardo').get());
    await assertSucceeds(formasPagoPath(conLaSesion('cerrada-lectura-uid', inicio)).get());
    await assertSucceeds(perfilPropio(conLaSesion('cerrada-tecnico-uid', inicio), 'cerrada-tecnico-uid').update({ fcmTokens: ['token-nuevo'] }));
  }
});

await check('sesión cerrada: un perfil sin el campo (o con 0) sigue como antes con esa misma sesión', async () => {
  for (const extra of [{}, { sesionCerradaEn: 0 }]) {
    await sembrarCerradas(extra);
    await assertSucceeds(ticketPath(conLaSesion('cerrada-admin-uid', antesDelCierre), 'ticket-de-gerardo').get());
    await assertSucceeds(formasPagoPath(conLaSesion('cerrada-usuario-uid', antesDelCierre)).get());
    await assertSucceeds(ticketPath(conLaSesion('cerrada-tecnico-uid', diasAtras(3)), 'ticket-de-gerardo').get());
    await assertSucceeds(perfilPropio(conLaSesion('cerrada-tecnico-uid', antesDelCierre), 'cerrada-tecnico-uid').update({ fcmTokens: ['token'] }));
  }
});

await check('sesión cerrada: la sesión cerrada no guarda su token de avisos', async () => {
  await sembrarCerradas();
  for (const uid of Object.keys(CUENTAS_CERRADAS)) {
    // El ADMIN pasa por su regla de administrador, que también revisa el cierre.
    await assertFails(perfilPropio(conLaSesion(uid, antesDelCierre), uid).update({ fcmTokens: ['token-de-otro'] }));
  }
});

await check('sesión cerrada: nadie quita ni cambia su propio sesionCerradaEn (con la sesión cerrada o con una nueva); el ADMIN y el Worker sí', async () => {
  await sembrarCerradas();
  const borrarCampo = () => firebase.firestore.FieldValue.delete();
  for (const uid of ['cerrada-usuario-uid', 'cerrada-tecnico-uid', 'cerrada-lectura-uid']) {
    for (const inicio of [antesDelCierre, horasAtras(0)]) {
      const perfil = perfilPropio(conLaSesion(uid, inicio), uid);
      await assertFails(perfil.update({ sesionCerradaEn: borrarCampo() }));
      await assertFails(perfil.update({ sesionCerradaEn: 0 }));
      await assertFails(perfil.update({ sesionCerradaEn: borrarCampo(), fcmTokens: ['t'] }));
      await assertFails(perfil.set(CUENTAS_CERRADAS[uid]));
      await assertFails(perfil.delete());
    }
  }
  const propio = perfilPropio(conLaSesion('cerrada-admin-uid', antesDelCierre), 'cerrada-admin-uid');
  await assertFails(propio.update({ sesionCerradaEn: borrarCampo() }));
  await assertFails(propio.set(CUENTAS_CERRADAS['cerrada-admin-uid']));
  await assertFails(propio.delete());
  await assertSucceeds(perfilPropio(asAdmin(), 'cerrada-tecnico-uid').update({ sesionCerradaEn: Date.now() }));
});

// --- Actividad de los técnicos (actividadTecnicos): la escribe solo el propio TECNICO con la hora del servidor; la lee y la borra solo el ADMIN ---
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  await datos(ctx.firestore()).collection('users').doc('tecnico-off-uid').set({ role: 'TECNICO', tecnicoAsociado: 'GERARDO MOLERO', disabled: true, username: 'gerardo-off' });
});
const actividad = (db, id = 'GERARDO MOLERO') => datos(db).collection('actividadTecnicos').doc(id);
const horaDelServidor = () => firebase.firestore.FieldValue.serverTimestamp();
const actividadDe = (extra = {}) => ({ tecnico: 'GERARDO MOLERO', en: horaDelServidor(), uid: 'tecnico-uid', ...extra });
const sinActividad = () => testEnv.withSecurityRulesDisabled(async (ctx) => actividad(ctx.firestore()).delete());
const sinCampo = (datosDoc, campo) => Object.fromEntries(Object.entries(datosDoc).filter(([k]) => k !== campo));
// Cada caso tiene un solo dato mal.
const actividadesMalas = () => [
  actividadDe({ uid: 'otro-tecnico-uid' }), actividadDe({ extra: 1 }), actividadDe({ tecnico: 'REINEL BRAVO' }), actividadDe({ en: String(Date.now()) }),
  sinCampo(actividadDe(), 'tecnico'), sinCampo(actividadDe(), 'en'), sinCampo(actividadDe(), 'uid')
];

await check('actividad: el TECNICO crea y actualiza la suya con la hora del servidor', async () => {
  await sinActividad();
  await assertSucceeds(actividad(asTecnico()).set(actividadDe()));
  await assertSucceeds(actividad(asTecnico()).set(actividadDe()));
  await assertSucceeds(actividad(asTecnico()).update({ en: horaDelServidor() }));
});

await check('actividad: una hora elegida por el teléfono (número o fecha: de ahora, adelantada o atrasada) se rechaza al crear y al actualizar, y también dejar la anterior', async () => {
  const elegidas = () => [Date.now(), new Date(), new Date(Date.now() + 600000), new Date(Date.now() - 600000)];
  await sinActividad();
  for (const en of elegidas()) await assertFails(actividad(asTecnico()).set(actividadDe({ en })));
  await assertSucceeds(actividad(asTecnico()).set(actividadDe()));
  for (const en of elegidas()) await assertFails(actividad(asTecnico()).set(actividadDe({ en })));
  await assertFails(actividad(asTecnico()).update({ uid: 'tecnico-uid', tecnico: 'GERARDO MOLERO' }));
});

await check('actividad: otro uid, un campo de más o de menos, o un nombre distinto al del documento se rechazan al crear y al actualizar', async () => {
  await sinActividad();
  for (const caso of actividadesMalas()) await assertFails(actividad(asTecnico()).set(caso));
  await assertSucceeds(actividad(asTecnico()).set(actividadDe()));
  for (const caso of actividadesMalas()) await assertFails(actividad(asTecnico()).set(caso));
});

await check('actividad: el TECNICO no escribe en el documento de otro técnico, ni otro técnico en el suyo', async () => {
  await sinActividad();
  await assertFails(actividad(asTecnico(), 'REINEL BRAVO').set(actividadDe({ tecnico: 'REINEL BRAVO' })));
  await assertFails(actividad(asTecnico(), 'REINEL BRAVO').set(actividadDe()));
  await assertFails(actividad(asOtroTecnico()).set(actividadDe({ uid: 'otro-tecnico-uid' })));
});

await check('actividad: no la crean USUARIO, ADMIN, un TECNICO desactivado ni una sesión de técnico vencida', async () => {
  await sinActividad();
  await assertFails(actividad(asUsuario()).set(actividadDe({ uid: 'usuario-uid' })));
  await assertFails(actividad(asAdmin()).set(actividadDe({ uid: 'admin-uid' })));
  await assertFails(actividad(testEnv.authenticatedContext('tecnico-off-uid').firestore()).set(actividadDe({ uid: 'tecnico-off-uid' })));
  await assertFails(actividad(conInicioDeSesion('tecnico-uid', diasAtras(7, 15))).set(actividadDe()));
});

await check('actividad: solo el ADMIN la lee (una y la lista); TECNICO y USUARIO no', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => actividad(ctx.firestore()).set(actividadDe()));
  await assertSucceeds(actividad(asAdmin()).get());
  await assertSucceeds(datos(asAdmin()).collection('actividadTecnicos').get());
  for (const db of [asTecnico(), asUsuario()]) {
    await assertFails(actividad(db).get());
    await assertFails(datos(db).collection('actividadTecnicos').get());
  }
});

await check('actividad: solo el ADMIN la borra', async () => {
  await assertFails(actividad(asTecnico()).delete());
  await assertFails(actividad(asUsuario()).delete());
  await assertSucceeds(actividad(asAdmin()).delete());
});

await check('sesión técnico: con 6 días registra su actividad y alterna su técnico con su asiento en un mismo lote, como la app (sin pasar las 1.000 expresiones)', async () => {
  await sinActividad();
  const db = conInicioDeSesion('tecnico-uid', diasAtras(6));
  await assertSucceeds(actividad(db).set(actividadDe()));
  await assertSucceeds(actividad(db).set(actividadDe()));
  const lote = db.batch();
  lote.update(techPathGerardo(db), alternar('gerardo', 'TECNICO', { activo: false }));
  lote.set(logCol(db).doc(), evento('GERARDO MOLERO', 'TECNICO', { activo: false, por: 'gerardo' }));
  await assertSucceeds(lote.commit());
});

await check('Registro de técnicos: desde la app nadie anota un movimiento como SISTEMA', async () => {
  for (const db of [asAdmin(), asUsuario(), asTecnico()]) await assertFails(logCol(db).doc().set(evento('GERARDO MOLERO', 'SISTEMA')));
});

// --- Apagado automático por inactividad (config/inactividadTecnicos): lo guarda solo el ADMIN, a su nombre y validado ---
const inactividadCfg = (db) => datos(db).collection('config').doc('inactividadTecnicos');
const inactividadDe = (extra = {}) => ({ activa: true, minutos: 120, activadaEn: 1000, actualizadoPor: 'admin', actualizadoEn: 1000, ...extra });
const configsMalas = () => [
  ...[
    { minutos: 29 }, { minutos: 1441 }, { minutos: '120' }, { minutos: 120.5 }, { otro: 1 }, { actualizadoPor: 'usuario' }, { actualizadoPor: '' },
    { activa: 'si' }, { activadaEn: 'ayer' }, { actualizadoEn: 'hoy' }
  ].map((extra) => inactividadDe(extra)),
  ...Object.keys(inactividadDe()).map((campo) => sinCampo(inactividadDe(), campo))
];

await check('config/inactividadTecnicos: el ADMIN la crea y la cambia (de 30 a 1440 minutos)', async () => {
  await assertSucceeds(inactividadCfg(asAdmin()).set(inactividadDe()));
  await assertSucceeds(inactividadCfg(asAdmin()).set(inactividadDe({ minutos: 30 })));
  await assertSucceeds(inactividadCfg(asAdmin()).set(inactividadDe({ minutos: 1440 })));
  await assertSucceeds(inactividadCfg(asAdmin()).update({ activa: false }));
});

await check('config/inactividadTecnicos: minutos fuera de rango o mal escritos, campos de más o de menos y el usuario de otro se rechazan al cambiar y al crear', async () => {
  await assertSucceeds(inactividadCfg(asAdmin()).set(inactividadDe()));
  for (const caso of configsMalas()) await assertFails(inactividadCfg(asAdmin()).set(caso));
  await assertFails(inactividadCfg(asAdmin()).set({ minutos: 5 }, { merge: true }));
  await testEnv.withSecurityRulesDisabled(async (ctx) => inactividadCfg(ctx.firestore()).delete());
  for (const caso of configsMalas()) await assertFails(inactividadCfg(asAdmin()).set(caso));
});

await check('config/inactividadTecnicos: USUARIO y TECNICO no la escriben, el TECNICO la lee y nadie la borra', async () => {
  await assertFails(inactividadCfg(asUsuario()).set(inactividadDe({ actualizadoPor: 'usuario' })));
  await assertSucceeds(inactividadCfg(asAdmin()).set(inactividadDe()));
  await assertFails(inactividadCfg(asUsuario()).update({ activa: false }));
  await assertFails(inactividadCfg(asTecnico()).set(inactividadDe({ actualizadoPor: 'gerardo' })));
  await assertSucceeds(inactividadCfg(asTecnico()).get());
  await assertFails(inactividadCfg(asAdmin()).delete());
  await assertFails(inactividadCfg(asTecnico()).delete());
});

// El horario laboral: cuatro campos opcionales que van juntos (0 = domingo; las horas, en minutos desde la medianoche).
const horario = { soloFueraDeHorario: true, horarioDias: [1, 2, 3, 4, 5, 6], horarioDesde: 480, horarioHasta: 1080 };
const conHorario = (extra = {}) => inactividadDe({ ...horario, ...extra });
const borrarInactividad = () => testEnv.withSecurityRulesDisabled(async (ctx) => inactividadCfg(ctx.firestore()).delete());
// Cada documento malo se rechaza al cambiar uno bueno y también al crearlo. El primero bueno comprueba que lo que falla es el cambio del caso.
const rechazaSiempre = async (casos) => {
  await assertSucceeds(inactividadCfg(asAdmin()).set(conHorario()));
  for (const [i, caso] of casos.entries()) {
    await assertFails(inactividadCfg(asAdmin()).set(caso)).catch((e) => { throw new Error(`al cambiar, caso ${i} ${JSON.stringify(caso)}: ${e.message}`); });
  }
  await borrarInactividad();
  for (const [i, caso] of casos.entries()) {
    await assertFails(inactividadCfg(asAdmin()).set(caso)).catch((e) => { throw new Error(`al crear, caso ${i} ${JSON.stringify(caso)}: ${e.message}`); });
  }
};

await check('config/inactividadTecnicos: con el horario laboral (nueve campos) el ADMIN la crea y la cambia, también en los límites', async () => {
  await borrarInactividad();
  await assertSucceeds(inactividadCfg(asAdmin()).set(conHorario()));
  for (const extra of [
    { soloFueraDeHorario: false }, { horarioDias: [0] }, { horarioDias: [6] }, { horarioDias: [0, 1, 2, 3, 4, 5, 6] }, { horarioDias: [1, 2, 3, 4, 5, 6, 0] },
    { horarioDesde: 0, horarioHasta: 1440 }, { horarioDesde: 0, horarioHasta: 1 }, { horarioDesde: 1439, horarioHasta: 1440 },
  ]) {
    await assertSucceeds(inactividadCfg(asAdmin()).set(conHorario(extra)));
  }
  await assertSucceeds(inactividadCfg(asAdmin()).set(conHorario()));
  await assertSucceeds(inactividadCfg(asAdmin()).update({ horarioHasta: 1020 }));
  await borrarInactividad();
  await assertSucceeds(inactividadCfg(asAdmin()).set(conHorario({ activa: false })));
});

await check('config/inactividadTecnicos: una app en caché (cinco campos) la sigue guardando, con o sin horario ya guardado', async () => {
  await borrarInactividad();
  await assertSucceeds(inactividadCfg(asAdmin()).set(inactividadDe()));
  await assertSucceeds(inactividadCfg(asAdmin()).set(conHorario()));
  await assertSucceeds(inactividadCfg(asAdmin()).update({ activa: false }));
  await assertSucceeds(inactividadCfg(asAdmin()).set(inactividadDe({ minutos: 60 }), { merge: true }));
  await assertSucceeds(inactividadCfg(asAdmin()).set(inactividadDe()));
});

await check('config/inactividadTecnicos: horario con tipos equivocados u horas fuera de rango o al revés se rechaza', async () => {
  await rechazaSiempre([
    { soloFueraDeHorario: 'si' }, { soloFueraDeHorario: 1 }, { soloFueraDeHorario: null },
    { horarioDesde: '480' }, { horarioDesde: 480.5 }, { horarioDesde: null }, { horarioDesde: -1 }, { horarioDesde: 1440, horarioHasta: 1441 },
    { horarioHasta: '1080' }, { horarioHasta: 1080.5 }, { horarioHasta: null }, { horarioHasta: 1441 }, { horarioDesde: 0, horarioHasta: 0 },
    { horarioDesde: 480, horarioHasta: 480 }, { horarioDesde: 1080, horarioHasta: 480 }, { horarioDesde: 1440, horarioHasta: 1440 },
  ].map((extra) => conHorario(extra)));
});

await check('config/inactividadTecnicos: lista de días vacía, de más de 7, que no es lista o con un día que no es un entero de 0 a 6 se rechaza', async () => {
  await rechazaSiempre([
    [], [0, 1, 2, 3, 4, 5, 6, 0], '123', 1, null, { 0: 1 },
    // -0 viaja como número con decimales: vale 0, pero no es un entero.
    [7], [-1], ['1'], [1.5], [-0], [null], [true], [{ dia: 1 }],
    // Un día malo en cualquiera de los siete lugares.
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => [0, 1, 2, 3, 4, 5, 6].map((d) => (d === i ? 7 : d))),
  ].map((horarioDias) => conHorario({ horarioDias })));
});

await check('config/inactividadTecnicos: el horario a medias y un campo desconocido se rechazan', async () => {
  const campos = Object.keys(horario);
  await rechazaSiempre([
    ...campos.map((campo) => inactividadDe({ [campo]: horario[campo] })),
    ...campos.map((campo) => sinCampo(conHorario(), campo)),
    conHorario({ otro: 1 }),
    inactividadDe({ horarioZona: 'America/Caracas' }),
    ...Object.keys(inactividadDe()).map((campo) => sinCampo(conHorario(), campo)),
  ]);
  await assertSucceeds(inactividadCfg(asAdmin()).set(inactividadDe()));
  await assertFails(inactividadCfg(asAdmin()).update({ soloFueraDeHorario: true }));
  await assertSucceeds(inactividadCfg(asAdmin()).set(conHorario()));
  await assertFails(inactividadCfg(asAdmin()).update({ horarioDias: [] }));
  await assertFails(inactividadCfg(asAdmin()).update({ horarioDesde: 1080 }));
});

await check('config/inactividadTecnicos: con horario siguen sin poder escribirla USUARIO, TECNICO ni el ADMIN a nombre de otro', async () => {
  await assertSucceeds(inactividadCfg(asAdmin()).set(conHorario()));
  await assertFails(inactividadCfg(asUsuario()).set(conHorario({ actualizadoPor: 'usuario' })));
  await assertFails(inactividadCfg(asTecnico()).set(conHorario({ actualizadoPor: 'gerardo' })));
  await assertFails(inactividadCfg(asTecnico()).update({ soloFueraDeHorario: false }));
  await assertFails(inactividadCfg(asAdmin()).set(conHorario({ actualizadoPor: 'usuario' })));
});

// --- La nota del monto de la instalación copiada en el cobro (cobrosClientes.costoNota) ---
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  await datos(ctx.firestore()).collection('users').doc('admon-nota-uid').set({ role: 'ADMINISTRACION', disabled: false, username: 'admon-nota' });
});
const asAdmonNota = () => testEnv.authenticatedContext('admon-nota-uid').firestore();
const cobroNota = (db, id) => datos(db).collection('cobrosClientes').doc(id);
const emitido = { que: 'Emitido', por: 'usuario', en: 1 };
const cobroDe = (id, extra = {}) => ({
  ticketId: id, codigo: 'IO20', nombre: 'Ana Pérez', cedula: '12.345.678', telefono: '0414-1234567', tecnico: 'GERARDO MOLERO', tipoTrabajo: 'INSTALACIÓN', tipoVisita: '', falla: 'MRTV',
  esInstalacion: true, monto: 30, moneda: 'USD', estado: 'PENDIENTE', montoCambio: null, anulado: false, creadoEn: 1, creadoPor: 'usuario', cargadoPor: '', cargadoEn: 0, actualizadoEn: 1,
  historial: [emitido], ...extra,
});
// Un cambio con su entrada: `n` es el largo que queda en el historial.
const conEntrada = (cambios, n = 2) => ({ ...cambios, actualizadoEn: n, historial: [emitido, ...Array.from({ length: n - 1 }, (_, i) => ({ que: 'Cambio', por: 'oficina', en: i + 2 }))] });
const sinNota = () => firebase.firestore.FieldValue.delete();

await check('Cobro: la oficina lo emite sin nota del monto o con una de hasta 300 letras; más larga o que no es texto, no', async () => {
  await assertSucceeds(cobroNota(asUsuario(), 'nota-sin').set(cobroDe('nota-sin')));
  await assertSucceeds(cobroNota(asUsuario(), 'nota-con').set(cobroDe('nota-con', { costoNota: 'Paga la mitad al instalar' })));
  await assertSucceeds(cobroNota(asUsuario(), 'nota-tope').set(cobroDe('nota-tope', { costoNota: 'x'.repeat(300) })));
  let n = 0;
  for (const costoNota of ['x'.repeat(301), 123, true, null, ['a'], { a: 1 }]) {
    const id = `nota-mala-${n++}`;
    await assertFails(cobroNota(asUsuario(), id).set(cobroDe(id, { costoNota })));
  }
});
await check('Cobro: la oficina (USUARIO, ADMIN o quien cierra) pone, cambia y quita la nota al seguir a la orden, con su entrada en el historial', async () => {
  await assertSucceeds(cobroNota(asUsuario(), 'nota-sin').update(conEntrada({ costoNota: 'Nota nueva' })));
  await assertSucceeds(cobroNota(asAdmin(), 'nota-sin').update(conEntrada({ costoNota: 'x'.repeat(300), monto: 35 }, 3)));
  await assertSucceeds(cobroNota(asCierra(), 'nota-sin').update(conEntrada({ costoNota: sinNota() }, 4)));
});
await check('Cobro: al cambiarlo, la oficina NO deja una nota de más de 300 letras o que no es texto, ni la cambia sin entrada en el historial', async () => {
  for (const costoNota of ['x'.repeat(301), 123, null, ['a']]) {
    await assertFails(cobroNota(asUsuario(), 'nota-con').update(conEntrada({ costoNota })));
  }
  await assertFails(cobroNota(asUsuario(), 'nota-con').update({ costoNota: 'Sin historial' }));
});
await check('Cobro: Administración NO pone, cambia ni quita la nota, y el técnico de la orden tampoco', async () => {
  await assertFails(cobroNota(asAdmonNota(), 'nota-con').update(conEntrada({ costoNota: 'Cambiada' })));
  await assertFails(cobroNota(asAdmonNota(), 'nota-con').update(conEntrada({ costoNota: sinNota() })));
  await assertFails(cobroNota(asAdmonNota(), 'nota-con').update(conEntrada({ estado: 'CARGADO', cargadoPor: 'admon-nota', cargadoEn: 2, costoNota: 'Cambiada' })));
  await assertFails(cobroNota(asAdmonNota(), 'nota-sin').update(conEntrada({ costoNota: 'Agregada' }, 5)));
  await assertFails(cobroNota(asTecnico(), 'nota-con').update({ costoNota: 'Del técnico' }));
});
await check('Cobro: Administración carga y devuelve a pendiente un cobro que ya trae la nota', async () => {
  await assertSucceeds(cobroNota(asAdmonNota(), 'nota-con').update(conEntrada({ estado: 'CARGADO', cargadoPor: 'admon-nota', cargadoEn: 2 })));
  await assertSucceeds(cobroNota(asAdmonNota(), 'nota-con').update(conEntrada({ estado: 'PENDIENTE', cargadoPor: '', cargadoEn: 0 }, 3)));
  await assertSucceeds(cobroNota(asAdmonNota(), 'nota-tope').update(conEntrada({ estado: 'CARGADO', cargadoPor: 'admon-nota', cargadoEn: 2 })));
});

// --- Administrador de solo lectura: lee lo del administrador y no escribe nada ---
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  const base = ctx.firestore().collection('artifacts').doc(APP_ID).collection('public').doc('data');
  // puedeCerrar puede quedar de un rol anterior: tampoco así escribe.
  await base.collection('users').doc('lectura-uid').set({ role: 'ADMIN_LECTURA', disabled: false, username: 'lectura', puedeCerrar: true });
  await base.collection('users').doc('lectura-off-uid').set({ role: 'ADMIN_LECTURA', disabled: true, username: 'lectura-off' });
});
const datosDe = (uid) => testEnv.authenticatedContext(uid).firestore().collection('artifacts').doc(APP_ID).collection('public').doc('data');
const COLECCIONES_LECTURA = ['users', 'technicians', 'technicianLog', 'actividadTecnicos', 'tickets', 'planes', 'bloqueosOrden', 'registroVnTa', 'reports', 'infraAnotadas', 'historialInstalaciones', 'estadisticasMensuales', 'telecomEnvios', 'tarifasPago', 'avisosOrdenPagada', 'tiposMudanza', 'pagosTecnicos', 'revisionPagos', 'ajustesTecnicos', 'adelantosTecnicos', 'pagosAdicionales', 'descuentosTecnicos', 'ordenesPagadas', 'counters', 'cobrosClientes', 'pagosOrdenes', 'cajaRecibos', 'referenciasPago', 'solicitudesUbicacion', 'ubicaciones', 'ultimaUbicacion', 'config'];
await check('Solo lectura: lee todas las colecciones del administrador (listas y por id)', async () => {
  for (const c of COLECCIONES_LECTURA) {
    await assertSucceeds(datosDe('lectura-uid').collection(c).get());
    await assertSucceeds(datosDe('lectura-uid').collection(c).doc('cualquiera').get());
  }
});
await check('Solo lectura: no lee las estaciones ni el uso de Firestore; deshabilitado no lee nada', async () => {
  await assertFails(datosDe('lectura-uid').collection('estaciones').get());
  await assertFails(datosDe('lectura-uid').collection('auditoria').get());
  await assertFails(datosDe('lectura-uid').collection('estadoFirestore').get());
  await assertFails(datosDe('lectura-off-uid').collection('tickets').get());
});
await check('Solo lectura: no crea, no cambia ni borra en ninguna colección, aunque conserve puedeCerrar', async () => {
  for (const c of COLECCIONES_LECTURA) await assertFails(datosDe('lectura-uid').collection(c).doc('nuevo-lectura').set({ x: 1 }));
  for (const [c, id] of [['tickets', 'ticket-de-gerardo'], ['reports', 'reporte-1'], ['technicians', 'GERARDO-MOLERO'], ['planes', 'plan-100'], ['config', 'turnoInstalaciones'], ['telecomEnvios', 'alerta-1'], ['users', 'tecnico-uid']]) {
    await assertFails(datosDe('lectura-uid').collection(c).doc(id).update({ x: 1 }));
    await assertFails(datosDe('lectura-uid').collection(c).doc(id).delete());
  }
  await assertFails(datosDe('lectura-uid').collection('reports').doc('reporte-lectura').set({ total: 1, tipoReporte: 'CIERRE', createdAt: 3 }));
});
await check('Solo lectura: no se cambia el rol a sí mismo', async () => {
  await assertFails(datosDe('lectura-uid').collection('users').doc('lectura-uid').update({ role: 'ADMIN' }));
});

await testEnv.cleanup();

if (failures > 0) {
  console.log(`\n${failures} prueba(s) fallaron.`);
  process.exit(1);
} else {
  console.log('\nTodas las pruebas de reglas pasaron.');
}
