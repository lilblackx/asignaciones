import { collection, doc, limit, orderBy, query, startAfter, where } from 'firebase/firestore';
import { setDoc, updateDoc, runTransaction } from './medidorFirestore.js';
import { getDoc, getDocs } from './medidorFirestore';
import { db, appId } from './firebase';
import { armarCarga, armarCobro, armarConfirmacionCambio, armarDevolucionCobro, sincronizarCobro } from '../utils/cobrosClientes';

// Lo que se lee y se escribe del cobro de cada orden para Administración (ver utils/cobrosClientes y las reglas de cobrosClientes).
export const coleccionCobros = () => collection(db, 'artifacts', appId, 'public', 'data', 'cobrosClientes');
const docCobro = (ticketId) => doc(coleccionCobros(), String(ticketId));

// Al finalizarse la orden: emite su cobro (pendiente). Si ya tenía el suyo (la orden se devolvió y se vuelve a cerrar, quizá con otro monto o exonerada), el cobro la sigue (ver sincronizarCobro) en la misma lectura.
// Devuelve el cobro emitido, o null si no se emitió ninguno (no lleva cobro, o ya existía).
export async function emitirCobro(ticket, { por, ahora = Date.now() }) {
  const snap = await getDoc(docCobro(ticket.id));
  if (snap.exists()) {
    const r = sincronizarCobro(snap.data(), ticket, { por, ahora });
    if (r) await updateDoc(docCobro(ticket.id), r.cambios);
    return null;
  }
  const cobro = armarCobro(ticket, { por, ahora });
  if (!cobro) return null;
  await setDoc(docCobro(ticket.id), cobro);
  return cobro;
}

// Después de editar o cancelar una orden: el cobro sigue a la orden (ver sincronizarCobro). Sin cobro emitido o sin cambios, no escribe nada.
export async function sincronizarCobroDeOrden(ticket, { por, ahora = Date.now() }) {
  const snap = await getDoc(docCobro(ticket.id));
  if (!snap.exists()) return null;
  const r = sincronizarCobro(snap.data(), ticket, { por, ahora });
  if (!r) return null;
  await updateDoc(docCobro(ticket.id), r.cambios);
  return r.cambios;
}

// Administración marca el cobro como cargado, lo devuelve a pendiente o confirma que corrigió un cambio de monto, todo en una transacción que vuelve a leerlo (dos personas a la vez
// no se pisan). accion: 'cargar' | 'devolver' | 'confirmar'. Devuelve { ok: true } o { error, campo }.
export async function trabajarCobro(ticketId, accion, datos = {}, { por, ahora = Date.now() }) {
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(docCobro(ticketId));
    if (!snap.exists()) return { error: 'Este cobro ya no existe.' };
    const actual = snap.data();
    const r = accion === 'devolver' ? armarDevolucionCobro(actual, { por, ahora })
      : accion === 'confirmar' ? armarConfirmacionCambio(actual, { por, ahora })
        : armarCarga(actual, datos, { por, ahora });
    if (r.error) return r;
    tx.update(docCobro(ticketId), r.cambios);
    return { ok: true };
  });
}

// El cobro de una orden (una lectura), o null si no tiene.
export async function leerCobro(ticketId) {
  const snap = await getDoc(docCobro(ticketId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

const CIERRES_POR_PAGINA = 5;
const MARGEN_CIERRE_MS = 24 * 60 * 60 * 1000;

// Lee la orden de un cobro: de `tickets` o, si ya se archivó, de los reportes de cierre. La orden solo puede estar en un cierre posterior a la emisión del cobro:
// se recorren de a pocos, del más nuevo hacia atrás, hasta encontrarla. Devuelve null si no está; un error de lectura llega a quien llama.
export async function leerOrdenDeCobro(ticketId, { emitidoEn = 0 } = {}) {
  if (!ticketId) return null;
  const snapTicket = await getDoc(doc(collection(db, 'artifacts', appId, 'public', 'data', 'tickets'), String(ticketId)));
  if (snapTicket.exists()) return { id: snapTicket.id, ...snapTicket.data() };

  const condiciones = [where('tipoReporte', '==', 'CIERRE')];
  if (emitidoEn > 0) condiciones.push(where('createdAt', '>=', emitidoEn - MARGEN_CIERRE_MS));
  let ultimo = null;
  do {
    const pagina = await getDocs(query(
      collection(db, 'artifacts', appId, 'public', 'data', 'reports'),
      ...condiciones,
      orderBy('createdAt', 'desc'),
      ...(ultimo ? [startAfter(ultimo)] : []),
      limit(CIERRES_POR_PAGINA),
    ));
    for (const reporte of pagina.docs) {
      const encontrada = (reporte.data().ticketsDetalle || []).find((x) => String(x?.id) === String(ticketId));
      if (encontrada) return encontrada;
    }
    ultimo = pagina.docs.length === CIERRES_POR_PAGINA ? pagina.docs[pagina.docs.length - 1] : null;
  } while (ultimo);
  return null;
}
