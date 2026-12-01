import { collection, doc } from 'firebase/firestore';
import { deleteDoc, runTransaction } from './medidorFirestore.js';
import { db, appId } from './firebase';
import { armarReciboEquipo } from '../utils/almacen';

// Lo que Almacén escribe (ver utils/almacen y las reglas de recibosAlmacen). No toca las órdenes.
export const coleccionRecibosAlmacen = () => collection(db, 'artifacts', appId, 'public', 'data', 'recibosAlmacen');
const docRecibo = (id) => doc(coleccionRecibosAlmacen(), String(id));

// Anota que se recibió el equipo, en una transacción: si otra persona ya lo anotó mientras tanto, no se pisa. Devuelve { ok: true, recibo } o { error, campo }.
export async function recibirEquipo(orden, escrito, { por, ahora = Date.now() }) {
  return runTransaction(db, async (tx) => {
    const previo = await tx.get(docRecibo(orden.id));
    if (previo.exists()) return { error: `Ya lo recibió ${previo.data().por}.` };
    const r = armarReciboEquipo(orden, escrito, { por, ahora });
    if (r.error) return r;
    tx.set(docRecibo(orden.id), r.datos);
    return { ok: true, recibo: r.datos };
  });
}

// Solo el ADMIN: deshace una recepción anotada por error; la orden vuelve a estar pendiente de Almacén.
export const anularReciboEquipo = (ticketId) => deleteDoc(docRecibo(ticketId));
