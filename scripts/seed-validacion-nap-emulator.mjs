// Órdenes de VALIDACION NAP de prueba en el emulador local. NUNCA toca producción: firebase-admin, al ver estas variables, escribe solo en los emuladores.
// Requiere `npm run emulators` (Firestore, Auth y Storage) y, antes, `npm run seed:emulator` (usuarios y técnicos).
// Uso: `npm run seed:validacionnap`. Se puede repetir: vuelve a dejar las mismas órdenes (ids "seed-nap-...") como al principio.
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.FIREBASE_STORAGE_EMULATOR_HOST = '127.0.0.1:9199';

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

const carpeta = dirname(fileURLToPath(import.meta.url));
const app = initializeApp({ projectId: 'seguimientons-f2026', storageBucket: 'seguimientons-f2026.firebasestorage.app' });
const db = getFirestore(app);
const bucket = getStorage(app).bucket();
const tickets = db.collection('artifacts').doc('default-app-id').collection('public').doc('data').collection('tickets');

const ahora = Date.now();
const MIN = 60 * 1000;
const fecha = new Date().toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' });

const orden = (codigo, tecnico, direccion, extra = {}) => ({
  fecha, fechaProgramada: '', codigo, nombre: 'Validación NAP', cedula: '', telefono: '', plantillaOriginal: '', direccion, nap: '',
  ubicacion: '', napCoordenadas: '', tipoTrabajo: 'VALIDACION NAP', falla: 'VALIDACION NAP', tecnico, observacion: '', observacionInterna: false,
  observacionTecnico: '', estado: 'PENDIENTE', creado: 'admin', creadoNombre: 'Admin Demo', createdAt: ahora - 60 * MIN, historialEdiciones: [], isAsignado: true, ...extra,
});

// Fotos de muestra en el emulador de Storage (las 3 imágenes del proyecto, repetidas hasta completar las que pide la orden).
async function subirMuestras(id, cuantas) {
  const fotos = [];
  for (let i = 1; i <= cuantas; i += 1) {
    const bytes = readFileSync(join(carpeta, 'muestras', `foto-${((i - 1) % 3) + 1}.jpg`));
    const ruta = `ordenes/${id}/0${i}-muestra.jpg`;
    await bucket.file(ruta).save(bytes, { contentType: 'image/jpeg' });
    fotos.push({ ruta, bytes: bytes.length });
  }
  return fotos;
}

const porAprobar = async (id, codigo, tecnico, direccion, nap, capacidad, libres, ocupados, cuantas) => orden(codigo, tecnico, direccion, {
  estado: 'PRE-FINALIZADO', prefinalizadoEn: ahora - 5 * MIN, nap, observacionTecnico: 'Caja revisada, quedó cerrada.',
  validacionNap: { capacidad, libres, ocupados, fotos: await subirMuestras(id, cuantas) },
});

const ordenes = {
  'seed-nap-1': orden('AS901', 'GERARDO MOLERO', 'Sector La Prueba, calle 1, poste frente a la bodega'),
  'seed-nap-2': orden('AS902', 'GERARDO MOLERO', 'Urbanización Demo, avenida 2', { observacion: 'Revisar cuántos puertos quedan libres.' }),
  'seed-nap-3': orden('AS903', 'REINEL BRAVO', 'Barrio Ensayo, calle 3'),
  'seed-nap-4': await porAprobar('seed-nap-4', 'AS904', 'GERARDO MOLERO', 'Sector Los Datos, calle 4', 'N10D14', 16, 5, 11, 4),
  'seed-nap-5': await porAprobar('seed-nap-5', 'AS905', 'REINEL BRAVO', 'Sector Los Datos, calle 5', 'N02D03', 8, 0, 7, 5),
};

for (const [id, datos] of Object.entries(ordenes)) await tickets.doc(id).set(datos);
console.log(`OK  ${Object.keys(ordenes).length} órdenes de VALIDACION NAP creadas:`);
console.log('  AS901, AS902  pendientes de GERARDO MOLERO (tecnico1)');
console.log('  AS903         pendiente de REINEL BRAVO (tecnico2)');
console.log('  AS904         por aprobar: NAP de 16 puertos, 4 fotos (GERARDO MOLERO)');
console.log('  AS905         por aprobar: NAP de 8 puertos, 5 fotos, un puerto dañado (REINEL BRAVO)');
process.exit(0);
