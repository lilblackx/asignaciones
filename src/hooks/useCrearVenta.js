import { useRef } from 'react';
import { collection, doc } from 'firebase/firestore';
import { getDocs, setDoc } from '../lib/medidorFirestore.js';
import { db, appId } from '../lib/firebase';
import { sendPush } from '../lib/notify';
import { armarVentaPromotora, errorVentaPromotora, esReconexionVenta, textoAvisoVenta } from '../utils/ventaPromotora';
import { legible } from '../utils/nombreTecnico';

// Los técnicos registrados, una sola lectura (son pocos): solo sirven para emparejar el "Instalador:" de la plantilla.
export async function leerTecnicos() {
  const snap = await getDocs(collection(db, 'artifacts', appId, 'public', 'data', 'technicians'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Crea la venta (instalación pendiente; con el técnico de la plantilla si lo hay, si no sin técnico) de una PROMOTORA con permiso de crear ventas. Devuelve la orden
// creada, o false si algo falló (el formulario queda abierto para no perder lo escrito).
export function useCrearVenta(firebaseUser, { username, nombre, verTodas, promotoraClaves }, setToastMsg) {
  // Evita que un doble toque en "Guardar" cree dos ventas.
  const creandoRef = useRef(false);

  return async (datos) => {
    if (!firebaseUser || creandoRef.current) return false;
    const error = errorVentaPromotora(datos, { verTodas, promotoraClaves });
    if (error) {
      setToastMsg({ type: 'error', text: error });
      return false;
    }
    creandoRef.current = true;
    try {
      const ref = doc(collection(db, 'artifacts', appId, 'public', 'data', 'tickets'));
      const venta = armarVentaPromotora(datos, { username, nombre });
      await setDoc(ref, venta);
      const que = esReconexionVenta(venta) ? 'Reconexión creada' : 'Venta creada';
      setToastMsg({ type: 'success', text: `${que}: ${venta.nombre}. ${venta.tecnico ? `Queda asignada a ${legible(venta.tecnico)}.` : 'La oficina le asignará el técnico.'}` });
      // Aviso a la oficina aunque tenga la app cerrada ("Nueva venta" o "Nueva reconexión"). Si no sale, la venta ya está guardada y la oficina la ve en su lista.
      sendPush(firebaseUser, { target: { type: 'oficina' }, title: textoAvisoVenta(venta), body: '', tipo: 'nuevaVenta', ticketId: ref.id });
      return { id: ref.id, ...venta };
    } catch (err) {
      console.error('No se pudo crear la venta:', err);
      setToastMsg({ type: 'error', text: `No se pudo crear la ${esReconexionVenta(datos) ? 'reconexión' : 'venta'}. Revisa tu conexión e intenta de nuevo.` });
      return false;
    } finally {
      creandoRef.current = false;
    }
  };
}
