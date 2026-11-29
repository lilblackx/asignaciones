import { collection, doc } from 'firebase/firestore';
import { deleteDoc, getDoc, runTransaction, setDoc } from './medidorFirestore.js';
import { db, appId } from './firebase';
import { armarRecibo } from '../utils/caja';

// Lo que Caja escribe (ver utils/caja y las reglas de cajaRecibos). Solo lee los pagos; nunca los cambia.
const datos = (nombre) => collection(db, 'artifacts', appId, 'public', 'data', nombre);
export const coleccionRecibos = () => datos('cajaRecibos');
export const coleccionPagos = () => datos('pagosOrdenes');
const docRecibo = (id) => doc(coleccionRecibos(), String(id));

// La marca de la pantalla de Caja (ver ventanaDeCaja en utils/caja).
export const docMarca = () => doc(datos('config'), 'caja');
export const guardarMarca = (desde, { por, ahora = Date.now() }) => setDoc(docMarca(), { desde, por, en: ahora });

export async function leerRecibo(id) {
  const snap = await getDoc(docRecibo(id));
  return snap.exists() ? snap.data() : null;
}

// Anota lo recibido, en una transacción que vuelve a leer el pago y la recepción (si el pago cambió mientras tanto, se compara con el de ahora). Devuelve { ok: true, recibo } o { error, campo }.
export async function recibirEfectivo(ticketId, escrito, { por, ahora = Date.now() }) {
  return runTransaction(db, async (tx) => {
    const pago = await tx.get(doc(coleccionPagos(), String(ticketId)));
    if (!pago.exists()) return { error: 'Este pago ya no existe.' };
    const previo = await tx.get(docRecibo(ticketId));
    const r = armarRecibo(pago.data(), escrito, { por, ahora, previo: previo.exists() ? previo.data() : null });
    if (r.error) return r;
    tx.set(docRecibo(ticketId), r.datos);
    return { ok: true, recibo: r.datos };
  });
}

// Solo el ADMIN: deshace una recepción anotada por error; la orden vuelve a estar pendiente de Caja.
export const anularRecibo = (ticketId) => deleteDoc(docRecibo(ticketId));
