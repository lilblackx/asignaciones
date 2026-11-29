import { collection, doc, query, where } from 'firebase/firestore';
import { runTransaction } from './medidorFirestore.js';
import { db, appId } from './firebase';
import { cambiosPorOrden, cambiosPorPago, cobroQueFalta } from '../utils/conciliarCobros';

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
    if (tipo === 'FALTA') {
      const nuevo = cobro.exists() ? null : cobroQueFalta(laOrden, { por, ahora });
      if (!nuevo) return false;
      tx.set(docDeCobro(id), nuevo);
      return true;
    }
    if (!cobro.exists()) return false;
    const actual = cobro.data();
    const cambios = tipo === 'PAGO' ? cambiosPorPago(actual, pago.exists() ? pago.data() : null, { por, ahora }) : cambiosPorOrden(actual, laOrden, { por, ahora });
    if (!cambios) return false;
    tx.update(docDeCobro(id), cambios);
    return true;
  });
}
