import { collection, doc, query, where } from 'firebase/firestore';
import { runTransaction } from './medidorFirestore.js';
import { db, appId } from './firebase';
import { escrituraDelArreglo } from '../utils/conciliarCobros';

const datos = (nombre) => collection(db, 'artifacts', appId, 'public', 'data', nombre);
export const docPagoGuardado = (id) => doc(datos('pagosOrdenes'), String(id));
export const docDeCobro = (id) => doc(datos('cobrosClientes'), String(id));
export const consultaOrdenesCerradas = () => query(datos('tickets'), where('estado', 'in', ['FINALIZADO', 'CANCELADO']));

// Aplica un arreglo (ver porConciliar) en una transacción que vuelve a leer el cobro, la orden y el pago: si otra persona ya lo corrigió, no escribe nada. Devuelve true si escribió.
export async function aplicarArreglo({ id, tipo }, { por, ahora = Date.now() }) {
  return runTransaction(db, async (tx) => {
    const cobro = await tx.get(docDeCobro(id));
    const orden = tipo === 'PAGO' ? null : await tx.get(doc(datos('tickets'), String(id)));
    const pago = tipo === 'PAGO' ? await tx.get(docPagoGuardado(id)) : null;
    const laOrden = orden?.exists() ? { id: orden.id, ...orden.data() } : null;
    const escritura = escrituraDelArreglo({ tipo }, { cobro: cobro.exists() ? cobro.data() : null, orden: laOrden, pago: pago?.exists() ? pago.data() : null }, { por, ahora });
    if (!escritura) return false;
    if (escritura.crear) tx.set(docDeCobro(id), escritura.crear);
    else tx.update(docDeCobro(id), escritura.cambios);
    return true;
  });
}
