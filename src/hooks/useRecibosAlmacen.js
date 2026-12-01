import { useEffect, useState } from 'react';
import { query, where } from 'firebase/firestore';
import { onSnapshot } from '../lib/medidorFirestore.js';
import { coleccionRecibosAlmacen } from '../lib/almacen';

// Las recepciones de equipos hechas desde `desde` (ms), en vivo: si Almacén recibe mientras se revisa, la orden se desbloquea sola. Hasta que llegan, las órdenes siguen pendientes de Almacén.
// Con `desde` sin número (función apagada) no se lee nada.
export function useRecibosAlmacen(firebaseUser, desde) {
  const [estado, setEstado] = useState({ mapa: {}, cargado: false, error: false });
  useEffect(() => {
    if (!firebaseUser || !Number.isFinite(desde)) return undefined;
    return onSnapshot(query(coleccionRecibosAlmacen(), where('en', '>=', desde)), (snap) => setEstado({ mapa: Object.fromEntries(snap.docs.map((d) => [d.id, d.data()])), cargado: true, error: false }), (e) => {
      console.error('No se pudieron leer las recepciones de almacén:', e);
      setEstado({ mapa: {}, cargado: true, error: true });
    });
  }, [firebaseUser, desde]);
  return estado;
}
