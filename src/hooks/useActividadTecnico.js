import { useEffect, useRef } from 'react';
import { doc, serverTimestamp } from 'firebase/firestore';
import { setDoc } from '../lib/medidorFirestore.js';
import { db, appId } from '../lib/firebase';
import { ejecutarAutomatica } from '../lib/escrituraAutomatica';
import { debeAnotarActividad } from '../utils/inactividadTecnicos';

// La app del técnico anota en actividadTecnicos/{TECNICO} cuándo se usó por última vez: al abrirla, al volver a ella y al tocar o escribir, como mucho
// una vez cada 10 minutos. Con eso el Worker sabe a quién marcar inactivo (ver cf-worker/src/inactividad.js). No lee nada.
// La hora que cuenta (`en`) la pone el servidor: un teléfono con el reloj mal, o una anotación que sale tarde por falta de señal, no deja inactivo a quien está
// usando la app. El reloj del teléfono solo sirve para el freno de los 10 minutos.
// Es una escritura automática: la frenan el interruptor remoto y el cortacircuitos (lib/escrituraAutomatica.js).
const EVENTOS_DE_USO = ['pointerdown', 'keydown'];
const claveLocal = (uid) => `asignaciones:actividadTecnico:${uid}`;

const leerGuardada = (uid) => { try { return Number(localStorage.getItem(claveLocal(uid))) || 0; } catch { return 0; } };
const guardar = (uid, en) => { try { localStorage.setItem(claveLocal(uid), String(en)); } catch { /* sin almacenamiento solo vale la referencia */ } };

export function useActividadTecnico({ firebaseUser, tecnico, activo }) {
  const uid = firebaseUser?.uid;
  // La última anotación pedida en esta pestaña. En el navegador se guarda la última que llegó, para no repetirla al recargar.
  const ultimaRef = useRef({ uid: null, en: 0 });

  useEffect(() => {
    if (!uid || !activo || !tecnico) return undefined;
    const anotar = () => {
      if (document.visibilityState !== 'visible') return;
      const ahora = Date.now();
      const enPestana = ultimaRef.current.uid === uid ? ultimaRef.current.en : 0;
      // Una hora en el futuro (el reloj se atrasó) no frena nada, y tampoco debe tapar lo ya pedido en esta pestaña.
      const ultima = Math.max(0, ...[enPestana, leerGuardada(uid)].filter((en) => en <= ahora));
      if (!debeAnotarActividad(ultima, ahora)) return;
      const envio = ejecutarAutomatica(`actividad:${tecnico}:${ahora}`, async () => {
        try {
          await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'actividadTecnicos', tecnico), { tecnico, en: serverTimestamp(), uid });
          guardar(uid, ahora);
        } catch (error) {
          console.error('No se pudo anotar la actividad del técnico:', error);
          throw error;
        }
      });
      // Con las automáticas pausadas no se intenta nada: se anota en el primer uso después de reanudarlas.
      if (envio) ultimaRef.current = { uid, en: ahora };
    };

    anotar();
    const opciones = { passive: true, capture: true };
    document.addEventListener('visibilitychange', anotar);
    EVENTOS_DE_USO.forEach((evento) => window.addEventListener(evento, anotar, opciones));
    return () => {
      document.removeEventListener('visibilitychange', anotar);
      EVENTOS_DE_USO.forEach((evento) => window.removeEventListener(evento, anotar, opciones));
    };
  }, [uid, activo, tecnico]);
}
