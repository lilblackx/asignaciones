import { useCallback, useEffect, useState } from 'react';
import { collection, doc } from 'firebase/firestore';
import { deleteDoc, onSnapshot, setDoc } from '../lib/medidorFirestore.js';
import { db, appId } from '../lib/firebase';
import { CATALOGO_VACIO, armarPlan, ordenarPlanes, planValido } from '../utils/planes';

const coleccion = () => collection(db, 'artifacts', appId, 'public', 'data', 'planes');

// El tabulador de planes (colección `planes`, ver utils/planes). Solo escucha cuando `activo` (hay una ventana que lo necesita): quien lo llama lo activa solo para ADMIN, USUARIO y
// PROMOTORA, porque a los demás roles las reglas les niegan la lectura. Guardar y borrar son del ADMIN y de la usuaria de ventas; `usuario`: su nombre de usuario.
export function usePlanes(firebaseUser, activo, usuario) {
  const [catalogo, setCatalogo] = useState(CATALOGO_VACIO);

  useEffect(() => {
    if (!firebaseUser || !activo) return undefined;
    // Con los cambios de metadatos: una lista vacía que sale de la caché todavía no significa que no haya planes; se espera la respuesta del servidor.
    return onSnapshot(coleccion(), { includeMetadataChanges: true }, (snap) => {
      const planes = ordenarPlanes(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter(planValido));
      setCatalogo({ planes, cargado: planes.length > 0 || !snap.metadata.fromCache, error: false });
    }, (error) => {
      console.error('No se pudieron cargar los planes:', error);
      setCatalogo({ planes: [], cargado: true, error: true });
    });
  }, [firebaseUser, activo]);

  // `valor`: lo ya validado ({ nombre, costo, moneda }, ver validarPlan); sin `id` es un plan nuevo. El documento se reemplaza completo. Devuelve true si se guardó.
  const guardarPlan = useCallback(async (valor, id = '') => {
    try {
      await setDoc(id ? doc(coleccion(), id) : doc(coleccion()), armarPlan(valor, { por: usuario }));
      return true;
    } catch (error) {
      console.error('No se pudo guardar el plan:', error);
      return false;
    }
  }, [usuario]);

  const borrarPlan = useCallback(async (id) => {
    try {
      await deleteDoc(doc(coleccion(), id));
      return true;
    } catch (error) {
      console.error('No se pudo borrar el plan:', error);
      return false;
    }
  }, []);

  return { ...catalogo, guardarPlan, borrarPlan };
}
