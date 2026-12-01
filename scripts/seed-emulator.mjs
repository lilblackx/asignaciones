// Crea usuarios y datos de prueba en los emuladores locales (Auth + Firestore).
// NUNCA toca el proyecto real: firebase-admin, al ver estas env vars, escribe
// solo contra los emuladores. Requiere que `npm run emulators` ya esté corriendo.
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';

import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const PROJECT_ID = 'seguimientons-f2026';
const APP_ID = 'default-app-id';
const AUTH_EMAIL_DOMAIN = 'usuarios.seguimientons-f2026.internal';

const app = initializeApp({ projectId: PROJECT_ID });
const auth = getAuth(app);
const db = getFirestore(app);
const base = db.collection('artifacts').doc(APP_ID).collection('public').doc('data');

const usernameToEmail = (u) => `${u}@${AUTH_EMAIL_DOMAIN}`;

async function upsertUser({ username, password, nombre, role, tecnicoAsociado, puedeCerrar, puedeCrearVentas, promotoraNombres = [] }) {
  const email = usernameToEmail(username);
  let uid;
  try {
    const existing = await auth.getUserByEmail(email);
    uid = existing.uid;
    await auth.updateUser(uid, { password });
  } catch {
    const created = await auth.createUser({ email, password, emailVerified: true });
    uid = created.uid;
  }
  await base.collection('users').doc(uid).set({
    username, nombre, role,
    tecnicoAsociado: role === 'TECNICO' ? (tecnicoAsociado || '').trim() : null,
    promotoraNombres: role === 'PROMOTORA' ? promotoraNombres : [],
    promotoraClaves: role === 'PROMOTORA' ? promotoraNombres.map((n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()) : [],
    puedeCerrar: !!puedeCerrar,
    puedeCrearVentas: role === 'PROMOTORA' ? !!puedeCrearVentas : false,
    disabled: false,
    createdAt: Date.now(),
    createdBy: 'seed-script'
  });
  console.log(`OK  ${role.padEnd(8)} usuario="${username}" clave="${password}"`);
  return uid;
}

const TECHS = [
  { name: 'GERARDO MOLERO', color: 'bg-fuchsia-500 text-white' },
  { name: 'REINEL BRAVO', color: 'bg-green-500 text-white' }
];

for (const t of TECHS) {
  // El id es el nombre en mayúsculas, como los crea la app (las reglas de las ventas de la promotora lo usan para comprobar que el técnico existe).
  await base.collection('technicians').doc(t.name).set(t);
}
console.log(`OK  ${TECHS.length} técnicos creados`);

await upsertUser({ username: 'admin', password: 'Admin1234', nombre: 'Admin Demo', role: 'ADMIN' });
await upsertUser({ username: 'lectura', password: 'Lectura1234', nombre: 'Solo Lectura', role: 'ADMIN_LECTURA' });
await upsertUser({ username: 'lfernandez', password: 'Admin1234', nombre: 'Luis Fernández', role: 'ADMIN' });
await upsertUser({ username: 'usuario', password: 'Usuario1234', nombre: 'Usuario Demo', role: 'USUARIO', puedeCerrar: true });
await upsertUser({ username: 'tecnico1', password: 'Tecnico1234', nombre: 'Gerardo Molero', role: 'TECNICO', tecnicoAsociado: 'GERARDO MOLERO' });
await upsertUser({ username: 'tecnico2', password: 'Tecnico1234', nombre: 'Reinel Bravo', role: 'TECNICO', tecnicoAsociado: 'REINEL BRAVO' });
await upsertUser({ username: 'almacen', password: 'Almacen1234', nombre: 'Almacén Demo', role: 'ALMACEN' });
await upsertUser({ username: 'finanzas', password: 'Finanzas1234', nombre: 'Finanzas Demo', role: 'FINANZAS' });
await upsertUser({ username: 'administracion', password: 'Administracion1234', nombre: 'Administración Demo', role: 'ADMINISTRACION' });
await upsertUser({ username: 'caja', password: 'Caja1234', nombre: 'Caja Demo', role: 'CAJA' });
await upsertUser({ username: 'infra', password: 'Infra1234', nombre: 'Infraestructura Demo', role: 'INFRAESTRUCTURA' });
await upsertUser({ username: 'promotora', password: 'Promotora1234', nombre: 'Promotora Demo', role: 'PROMOTORA', puedeCrearVentas: true, promotoraNombres: ['Sariana'] });
await upsertUser({ username: 'promotora2', password: 'Promotora1234', nombre: 'Promotor Demo', role: 'PROMOTORA', puedeCrearVentas: true, promotoraNombres: ['Alexis Añez'] });

// El tabulador de planes: sin planes no se puede crear ninguna instalación.
const PLANES = [
  { id: 'plan-600', nombre: 'Hasta 600 Mb' },
  { id: 'plan-1gb', nombre: 'Hasta 1 GB' },
  { id: 'plan-2gb', nombre: 'Hasta 2 GB' },
];
for (const { id, ...plan } of PLANES) {
  await base.collection('planes').doc(id).set({ ...plan, actualizadoPor: 'admin', actualizadoEn: Date.now() });
}
console.log(`OK  ${PLANES.length} planes creados`);

await base.collection('tickets').doc('seed-ticket-gerardo').set({
  fecha: new Date().toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' }),
  fechaProgramada: '', codigo: 'AS1', nombre: 'Cliente de Gerardo', cedula: 'V-11111111',
  direccion: 'Dirección de prueba 1', telefono: '04120000001', nap: '',
  tipoTrabajo: 'AVERÍA', falla: 'Sin señal', tecnico: 'GERARDO MOLERO',
  observacion: '', observacionInterna: false, estado: 'PENDIENTE',
  creado: 'usuario', createdAt: Date.now(), historialEdiciones: [], isAsignado: true
});

await base.collection('tickets').doc('seed-ticket-reinel').set({
  fecha: new Date().toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' }),
  fechaProgramada: '', codigo: 'AS2', nombre: 'Cliente de Reinel', cedula: 'V-22222222',
  direccion: 'Dirección de prueba 2', telefono: '04120000002', nap: '',
  tipoTrabajo: 'INSTALACIÓN', falla: 'MTV', tecnico: 'REINEL BRAVO',
  observacion: '', observacionInterna: false, estado: 'PENDIENTE',
  creado: 'usuario', createdAt: Date.now(), historialEdiciones: [], isAsignado: true
});
console.log('OK  2 tickets de prueba creados (uno por técnico)');

console.log('\nListo. Login en la app con cualquiera de estos usuarios (usuario/clave, NO el email):');
console.log('  admin / Admin1234               -> ve y edita todo');
console.log('  administracion / Administracion1234 -> concilia los pagos de los clientes');
console.log('  usuario / Usuario1234           -> ve y edita todo, puede cerrar día y aprobar');
console.log('  tecnico1 / Tecnico1234          -> solo ve el ticket AS1 (GERARDO MOLERO)');
console.log('  tecnico2 / Tecnico1234          -> solo ve el ticket AS2 (REINEL BRAVO)');
console.log('  almacen / Almacen1234           -> solo ve Materiales (solo lectura)');
console.log('  finanzas / Finanzas1234         -> módulo de Finanzas');
console.log('  promotora / Promotora1234       -> instalaciones de "Sariana" + puede crear ventas (con plan)');
console.log('  promotora2 / Promotora1234      -> instalaciones de "Alexis Añez" + puede crear ventas (con plan)');
process.exit(0);
