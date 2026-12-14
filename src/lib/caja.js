import { collection, doc } from 'firebase/firestore';
import { deleteDoc, getDoc, runTransaction, setDoc } from './medidorFirestore.js';
import { db, appId } from './firebase';
import { armarRecibo, pasaPorCaja } from '../utils/caja';
import { pagoClienteDe } from '../utils/pagoEnOrden';

// Lo que Caja escribe (ver utils/caja y las reglas de cajaRecibos). Solo lee los pagos; nunca los cambia.
const datos = (nombre) => collection(db, 'artifacts', appId, 'public', 'data', nombre);
export const coleccionRecibos = () => datos('cajaRecibos');
export const coleccionPagos = () => datos('pagosOrdenes');
const docRecibo = (id) => doc(coleccionRecibos(), String(id));
export const coleccionCanceladas = () => datos('cajaCanceladas');
const docCancelada = (id) => doc(coleccionCanceladas(), String(id));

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

// Una orden con efectivo por recibir que se cancela sale de Caja: se asume que el técnico le devuelve el dinero al cliente. Lo anota quien cancela (la oficina), en un documento aparte por orden
// (`cajaCanceladas`, id = id de la orden) que Caja lee para no pedir ese efectivo; si la orden se reabre, se borra. Solo se escribe si la orden tiene un pago con efectivo que pasa por Caja. Nunca falla hacia afuera:
// la cancelación ya quedó guardada y Caja puede cerrar ese caso con una recepción.
export async function marcarCajaDeCancelada(orden, { por, ahora = Date.now() }) {
  if (!orden?.id || !pasaPorCaja(pagoClienteDe(orden))) return;
  try {
    await setDoc(docCancelada(orden.id), { ticketId: String(orden.id), codigo: String(orden.codigo || '').slice(0, 40), tecnico: String(orden.tecnico || '').slice(0, 100), por: String(por || ''), en: ahora });
  } catch (error) {
    console.warn('No se pudo avisar a Caja que la orden se canceló:', error);
  }
}

// La orden dejó de estar cancelada: su efectivo vuelve a pedirse en Caja (si no hay marca, no hace nada).
export async function quitarCajaDeCancelada(orden) {
  if (!orden?.id) return;
  try {
    await deleteDoc(docCancelada(orden.id));
  } catch (error) {
    if (error?.code !== 'not-found') console.warn('No se pudo quitar la marca de cancelada en Caja:', error);
  }
}
