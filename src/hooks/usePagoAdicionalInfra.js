import { useCallback, useEffect, useRef, useState } from 'react';
import { collection, doc } from 'firebase/firestore';
import { getDocs, setDoc } from '../lib/medidorFirestore.js';
import { db, appId } from '../lib/firebase';
import { armarAdicionalInfra, parseAdicionalInfra } from '../utils/adicionales';
import { dolares } from '../utils/finanzas';
import { legible } from '../utils/nombreTecnico';

const datos = (nombre) => collection(db, 'artifacts', appId, 'public', 'data', nombre);

// Lo que necesita INFRAESTRUCTURA (con el permiso puedeAgregarPagos) para registrarle un pago adicional a un técnico: la lista de técnicos (una sola lectura, cuando se abre la pantalla)
// y guardar el pago. Se guarda en pagosAdicionales con la misma forma que los de Finanzas; entra directo al próximo pago del técnico y no avisa. `usuario`: el nombre de usuario de quien lo registra
// (las reglas piden que coincida con su perfil). `registrados`: lo que se registró en esta sesión, para ver que quedó (no se vuelve a leer nada).
export function usePagoAdicionalInfra({ firebaseUser, usuario, activo, setToastMsg }) {
  const [tecnicos, setTecnicos] = useState(null);
  const [errorLista, setErrorLista] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [registrados, setRegistrados] = useState([]);
  const guardandoRef = useRef(false);
  const pedidaRef = useRef(false);

  const cargarTecnicos = useCallback(async () => {
    if (!firebaseUser) return;
    setErrorLista(false);
    try {
      const snap = await getDocs(datos('technicians'));
      const lista = snap.docs
        .map((d) => ({ nombre: String(d.data().name || d.id), activo: d.data().activo !== false }))
        .sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre, 'es'));
      setTecnicos(lista);
    } catch (e) {
      console.error('No se pudo leer la lista de técnicos:', e);
      setErrorLista(true);
    }
  }, [firebaseUser]);

  // La lista se pide la primera vez que se abre la pantalla.
  useEffect(() => {
    if (!activo || pedidaRef.current) return;
    pedidaRef.current = true;
    cargarTecnicos();
  }, [activo, cargarTecnicos]);

  const reintentar = () => { pedidaRef.current = true; cargarTecnicos(); };

  // `form`: { tecnico, monto, motivo } (texto). Devuelve { error, campo } si algo no está bien, true si se guardó o false si falló al guardar.
  const guardar = async (form) => {
    if (!firebaseUser || !usuario || guardandoRef.current) return false;
    const r = parseAdicionalInfra(form, (tecnicos || []).map((t) => t.nombre));
    if (r.error) return { error: r.error, campo: r.campo };
    guardandoRef.current = true;
    setOcupado(true);
    try {
      const ahora = Date.now();
      const adicional = armarAdicionalInfra(r.valor, { por: usuario, ahora });
      await setDoc(doc(datos('pagosAdicionales')), adicional);
      setRegistrados((lista) => [{ tecnico: adicional.tecnico, monto: adicional.monto, motivo: adicional.nota, en: ahora }, ...lista]);
      setToastMsg({ type: 'success', text: `Pago adicional registrado: ${legible(adicional.tecnico)}, ${dolares(adicional.monto)}. Finanzas lo suma a su próximo pago.` });
      return true;
    } catch (e) {
      console.error('No se pudo registrar el pago adicional:', e);
      setToastMsg({ type: 'error', text: 'No se pudo registrar el pago adicional. Revisa tu conexión e intenta de nuevo.' });
      return false;
    } finally {
      guardandoRef.current = false;
      setOcupado(false);
    }
  };

  return { tecnicos, errorLista, reintentar, ocupado, registrados, guardar };
}
