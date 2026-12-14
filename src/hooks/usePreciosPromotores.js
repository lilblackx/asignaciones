import { useCallback, useEffect, useState } from 'react';
import { doc } from 'firebase/firestore';
import { onSnapshot, setDoc } from '../lib/medidorFirestore.js';
import { db, appId } from '../lib/firebase';
import { PRECIOS_PROMOTORES_VACIOS, armarPreciosPromotores } from '../utils/ventasPorPlan';

const documento = () => doc(db, 'artifacts', appId, 'public', 'data', 'tarifasPago', 'promotores');

// Finanzas: lo que se le paga a un promotor por cada instalación y reconexión de cada plan (tarifasPago/promotores). Se escucha solo con
// el Tabulador o la pestaña Promotores abiertos (`activo`), para no leerlo en el resto de Finanzas. `precios` es null mientras carga.
export function usePreciosPromotores(firebaseUser, activo, usuario, setToastMsg) {
  const [precios, setPrecios] = useState(null);
  const [error, setError] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!firebaseUser || !activo) return undefined;
    return onSnapshot(documento(), (s) => { setPrecios(s.exists() ? s.data() : PRECIOS_PROMOTORES_VACIOS); setError(false); }, (e) => {
      console.error('No se pudo leer el pago a promotores:', e);
      setPrecios(PRECIOS_PROMOTORES_VACIOS);
      setError(true);
    });
  }, [firebaseUser, activo]);

  // `filas`: [{ planId, nombre, instalacion, reconexion }] ya leídas (null = sin precio). Devuelve true si se guardó.
  const guardar = useCallback(async (filas) => {
    setOcupado(true);
    try {
      await setDoc(documento(), armarPreciosPromotores(filas, { por: usuario }));
      setToastMsg({ type: 'success', text: 'Pago a promotores guardado.' });
      return true;
    } catch (e) {
      console.error('No se pudo guardar el pago a promotores:', e);
      setToastMsg({ type: 'error', text: 'No se pudo guardar el pago a promotores.' });
      return false;
    } finally {
      setOcupado(false);
    }
  }, [usuario, setToastMsg]);

  return { precios, cargado: precios !== null, error, ocupado, guardar };
}
