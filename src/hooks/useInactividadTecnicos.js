import { useCallback, useEffect, useState } from 'react';
import { doc } from 'firebase/firestore';
import { onSnapshot, setDoc } from '../lib/medidorFirestore.js';
import { db, appId } from '../lib/firebase';
import { cambioDeInactividad, leerInactividad } from '../utils/inactividadTecnicos';

// La configuración de "Técnicos inactivos automáticamente" (config/inactividadTecnicos, ver utils/inactividadTecnicos.js). Solo escucha cuando `activo`:
// la oficina (el módulo Configuración y el texto del aviso cuando un técnico pasa a inactivo). Es un documento: una lectura al abrir y otra por cada cambio.
const ref = () => doc(db, 'artifacts', appId, 'public', 'data', 'config', 'inactividadTecnicos');

export function useInactividadTecnicos(firebaseUser, activo, usuario) {
  const [estado, setEstado] = useState({ config: leerInactividad(null), cargado: false, error: false });

  useEffect(() => {
    if (!firebaseUser || !activo) return undefined;
    return onSnapshot(ref(),
      (snap) => setEstado({ config: leerInactividad(snap.exists() ? snap.data() : null), cargado: true, error: false }),
      (error) => { console.warn('No se pudo leer config/inactividadTecnicos:', error); setEstado((e) => ({ ...e, cargado: true, error: true })); });
  }, [firebaseUser, activo]);

  // Solo el ADMIN: las reglas lo rechazan para los demás. `cambios`: { activa }, { minutos }, { soloFueraDeHorario } o el horario ({ horarioDias, horarioDesde, horarioHasta }). Devuelve true si se guardó.
  const { config } = estado;
  const cambiar = useCallback(async (cambios) => {
    try {
      await setDoc(ref(), cambioDeInactividad(config, cambios, usuario));
      return true;
    } catch (error) {
      console.error('No se pudo guardar la inactividad de técnicos:', error);
      return false;
    }
  }, [config, usuario]);

  return { ...estado, cambiar };
}
