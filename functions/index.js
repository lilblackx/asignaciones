// Auditoría: un disparador por colección vigilada deja una línea en `auditoria` con quién cambió qué y cómo estaba antes.
// Qué se registra lo deciden src/colecciones.js y src/ordenes.js.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onDocumentWrittenWithAuthContext } from 'firebase-functions/v2/firestore';
import { COLECCIONES, describir } from './src/colecciones.js';
import { crearBuscadorDeCierres, describirOrden, describirReporte } from './src/ordenes.js';
import { quienFue, resolverAutor } from './src/quien.js';
import { armarEntrada, idEntrada } from './src/entrada.js';

initializeApp();

const BASE = 'artifacts/default-app-id/public/data';
// `maxInstances` acota el gasto si algo se dispara de más; `concurrency`, la memoria de cada instancia (un reporte de cierre pesa cerca de 1 MiB).
const OPCIONES = { region: 'us-central1', maxInstances: 3, concurrency: 10, memory: '256MiB', retry: true };
// Con reintentos, un fallo que no se arregla solo se repetiría un día entero: pasada una hora se abandona.
const MAX_EDAD_MS = 60 * 60 * 1000;
const YA_EXISTE = 6;

const coleccionDe = (nombre) => getFirestore().collection(`${BASE}/${nombre}`);

async function perfilDe(authId) {
  if (!authId || authId.includes('/')) return null;
  const perfil = await coleccionDe('users').doc(authId).get();
  return perfil.exists ? perfil.data() : null;
}

const vieneDeUnCierre = crearBuscadorDeCierres(async (desde) => (await coleccionDe('reports').where('createdAt', '>=', desde).get()).docs.map((d) => d.data()));

const disparador = (coleccion, describirCambio) => onDocumentWrittenWithAuthContext(
  { ...OPCIONES, document: `${BASE}/${coleccion}/{docId}` },
  async (event) => {
    const enMs = Date.parse(event.time);
    if (Date.now() - enMs > MAX_EDAD_MS) return;
    const antes = event.data?.before?.data() ?? null;
    const despues = event.data?.after?.data() ?? null;
    const { docId } = event.params;
    const descripcion = describirCambio({ coleccion, docId, antes, despues, enMs });
    if (!descripcion) return;
    if (coleccion === 'tickets' && descripcion.accion === 'borrar' && ['FINALIZADO', 'CANCELADO'].includes(antes.estado)
      && await vieneDeUnCierre(docId, enMs - MAX_EDAD_MS)) return;
    const quien = quienFue({ ...await resolverAutor({ authId: event.authId, antes, despues, perfilDe }), antes, despues });
    try {
      await coleccionDe('auditoria').doc(idEntrada(event.id)).create(armarEntrada({ descripcion, quien, coleccion, docId, enMs }));
    } catch (error) {
      if (error.code !== YA_EXISTE) throw error;
    }
  },
);

export const auditoria = Object.fromEntries([
  ...Object.keys(COLECCIONES).map((nombre) => [nombre, disparador(nombre, describir)]),
  ['tickets', disparador('tickets', describirOrden)],
  ['reports', disparador('reports', describirReporte)],
]);
