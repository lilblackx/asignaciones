import { useEffect, useRef, useState } from 'react';
import { doc } from 'firebase/firestore';
import { deleteDoc, getDoc, setDoc } from '../lib/medidorFirestore.js';
import { db, appId } from '../lib/firebase';
import { ejecutarAutomatica } from '../lib/escrituraAutomatica';
import { ordenesPorAsignar } from '../utils/asignacionAutomatica';

// Asignación automática de instalaciones con el turno semanal (ver utils/asignacionAutomatica.js). Solo la sesión de un ADMIN con la app abierta y el interruptor
// encendido (`activa`): como pasa con completar las promotoras, no la hace ningún otro rol. Con varios ADMIN conectados a la vez, cada uno "reclama" la orden en
// asignacionesAutomaticas/{id} antes de asignarla (ese documento solo se puede crear, no cambiar): gana uno y los demás la dejan. Una orden se asigna sola una sola vez.
// Es una escritura automática: la frenan el interruptor remoto y el cortacircuitos (lib/escrituraAutomatica.js).
//   asignar(orden, tecnico)  guarda la asignación como cualquier otra (historial, aviso al técnico, número de la orden) y consume el turno; lanza si no se guardó.
// Una a la vez, y la siguiente espera a que el turno avance (si no avanza en ESPERA_TURNO_MS sigue igual: con un solo técnico el turno no cambia de posición).
const ESPERA_TURNO_MS = 8000;
const reclamo = (id) => doc(db, 'artifacts', appId, 'public', 'data', 'asignacionesAutomaticas', String(id));

export function useAsignacionAutomatica({ firebaseUser, habilitada, activa, desde, tickets, tecnicoSugerido, turnoActualIndex, asignar, usuario, avisar }) {
  const [vuelta, setVuelta] = useState(0);
  const enCurso = useRef(false);
  const ultima = useRef({ indice: null, hasta: 0 });
  const avisadas = useRef(new Set());
  const asignarRef = useRef(asignar);
  const avisarRef = useRef(avisar);
  useEffect(() => { asignarRef.current = asignar; avisarRef.current = avisar; });

  useEffect(() => {
    if (!firebaseUser || !habilitada || !activa) return undefined;
    const ahora = Date.now();
    const { listas, sinPoder, proximaEn } = ordenesPorAsignar(tickets, { desde, ahora });
    // Las que no se pueden asignar solas se dicen una vez; la oficina las completa o las asigna a mano.
    for (const { orden, motivo } of sinPoder) {
      if (avisadas.current.has(orden.id)) continue;
      avisadas.current.add(orden.id);
      avisarRef.current?.(`${orden.codigo || 'Una instalación'} no se asignó sola: ${motivo}. Complétala o asígnala a mano.`);
    }
    let reloj = null;
    const turnoAvanzo = ultima.current.indice !== turnoActualIndex || ahora >= ultima.current.hasta;
    let lanzada = false;
    if (listas.length > 0 && tecnicoSugerido && !enCurso.current && turnoAvanzo) {
      const tecnico = tecnicoSugerido;
      // La primera que se pueda intentar: una que ya se intentó o se dejó a otra sesión no frena a las demás.
      for (const orden of listas) {
        const tarea = ejecutarAutomatica(`asignar-turno:${orden.id}`, async () => {
          // Reclamarla: solo una sesión puede crear este documento.
          try {
            await setDoc(reclamo(orden.id), { tecnico, por: String(usuario || '').slice(0, 80), en: Date.now() });
          } catch {
            // O ya la reclamó otra sesión (no se hace nada), o falló de verdad: se mira el documento para saber cuál fue.
            const existente = await getDoc(reclamo(orden.id)).catch(() => null);
            if (existente?.exists()) return 'de-otra-sesion';
            throw new Error('No se pudo reclamar la orden para asignarla.');
          }
          try {
            await asignarRef.current(orden, tecnico);
            return 'asignada';
          } catch (error) {
            // Que quede libre para reintentar (o para asignarla a mano sin que otra sesión la dé por tomada).
            await deleteDoc(reclamo(orden.id)).catch(() => {});
            throw error;
          }
        });
        if (!tarea) continue;
        lanzada = true;
        enCurso.current = true;
        tarea.finally(() => {
          enCurso.current = false;
          ultima.current = { indice: turnoActualIndex, hasta: Date.now() + ESPERA_TURNO_MS };
          setVuelta((n) => n + 1);
        });
        break;
      }
    }
    if (!lanzada) {
      if (proximaEn !== null) {
        // Falta que cumpla la espera de la primera orden: se vuelve a mirar entonces.
        reloj = setTimeout(() => setVuelta((n) => n + 1), Math.max(1000, proximaEn - ahora) + 50);
      } else if (!turnoAvanzo && listas.length > 0) {
        reloj = setTimeout(() => setVuelta((n) => n + 1), Math.max(500, ultima.current.hasta - ahora) + 50);
      }
    }
    return () => { if (reloj) clearTimeout(reloj); };
  }, [firebaseUser, habilitada, activa, desde, tickets, tecnicoSugerido, turnoActualIndex, usuario, vuelta]);
}
