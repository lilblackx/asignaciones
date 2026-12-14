import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc } from 'firebase/firestore';
import { onSnapshot, setDoc } from '../lib/medidorFirestore.js';
import { db, appId } from '../lib/firebase';
import { useAhora } from './useAhora';
import { delMomento, desdeHistorico, diaCaracas, fusionarDias, opcionesDeTasa } from '../utils/tasasDolar';

// Las tasas BCV del dólar de los últimos 7 días (ver utils/tasasDolar.js), para elegir con cuál se paga. Se juntan tres fuentes: lo guardado en config/tasasDolar, el historial de DolarAPI
// (así el lunes está aunque nadie abriera Finanzas ese día) y la tasa del momento (`enVivo`, de useTasaDolar). Lo que falte por guardar lo guarda quien tenga abierta la pantalla (una escritura
// como mucho por cambio: normalmente una al día); si esa escritura falla (permiso, sin conexión) el selector sigue funcionando con lo que trajo la API. Costo: una lectura al abrir.
// `guardarManual` y `quitarManual` cargan o quitan la tasa a mano de un día (para cuando la API no la trae); devuelven true si se guardó.
const REF = () => doc(db, 'artifacts', appId, 'public', 'data', 'config', 'tasasDolar');
const API_HISTORICO = 'https://ve.dolarapi.com/v1/historicos/dolares/oficial';

export function useTasasDolar(firebaseUser, usuario, enVivo, sinGuardar = false) {
  const [guardadas, setGuardadas] = useState({ dias: null, manuales: {}, error: false });
  const [historico, setHistorico] = useState({ lista: null, cargado: false, error: false });
  const [pedido, setPedido] = useState(0);
  const guardado = useRef('');

  useEffect(() => {
    if (!firebaseUser) return undefined;
    return onSnapshot(REF(),
      (snap) => setGuardadas({ dias: snap.exists() && snap.data().dias && typeof snap.data().dias === 'object' ? snap.data().dias : {}, manuales: snap.data()?.manuales || {}, error: false }),
      (error) => { console.warn('No se pudieron leer las tasas guardadas (config/tasasDolar):', error); setGuardadas({ dias: {}, manuales: {}, error: true }); });
  }, [firebaseUser]);

  useEffect(() => {
    let vigente = true;
    fetch(API_HISTORICO)
      .then((r) => { if (!r.ok) throw new Error(`La API respondió ${r.status}`); return r.json(); })
      .then((lista) => { if (vigente) setHistorico({ lista, cargado: true, error: false }); })
      .catch((error) => { console.warn('No se pudo traer el historial de la tasa BCV:', error); if (vigente) setHistorico((h) => ({ ...h, cargado: true, error: true })); });
    return () => { vigente = false; };
  }, [pedido]);

  // El día de hoy (de Caracas) se renueva solo: con la pantalla abierta de un día a otro, la ventana de 7 días avanza.
  const hoy = diaCaracas(useAhora());
  const { dias, manuales, hayCambios } = useMemo(() => {
    const nuevos = { ...desdeHistorico(historico.lista, hoy), ...delMomento(enVivo?.tasa, enVivo?.fecha, hoy) };
    return fusionarDias(guardadas.dias, nuevos, hoy, guardadas.manuales);
  }, [guardadas.dias, guardadas.manuales, historico.lista, enVivo?.tasa, enVivo?.fecha, hoy]);

  // El campo `manuales` solo va cuando hay alguno.
  const escribir = useCallback((nuevosDias, aMano) => setDoc(REF(), { dias: nuevosDias, ...(Object.keys(aMano).length ? { manuales: aMano } : {}), actualizadoEn: Date.now(), actualizadoPor: String(usuario || '').slice(0, 80) }), [usuario]);

  const listo = guardadas.dias !== null && historico.cargado && !enVivo?.cargando;
  useEffect(() => {
    if (sinGuardar || !firebaseUser || !listo || !hayCambios || Object.keys(dias).length === 0) return;
    const firma = JSON.stringify(dias);
    if (guardado.current === firma) return;
    guardado.current = firma;
    escribir(dias, manuales)
      .catch((error) => console.warn('No se pudieron guardar las tasas de los últimos días:', error));
  }, [sinGuardar, firebaseUser, listo, hayCambios, dias, manuales, escribir]);

  const actualizar = useCallback(() => setPedido((n) => n + 1), []);
  const cambiarAMano = useCallback(async (nuevosDias, aMano) => {
    guardado.current = '';
    try {
      await escribir(nuevosDias, aMano);
      return true;
    } catch (error) {
      console.warn('No se pudo guardar la tasa a mano:', error);
      return false;
    }
  }, [escribir]);
  const guardarManual = useCallback((dia, tasa) => cambiarAMano({ ...dias, [dia]: tasa }, { ...manuales, [dia]: true }), [cambiarAMano, dias, manuales]);
  const quitarManual = useCallback((dia) => {
    const sinDia = (mapa) => Object.fromEntries(Object.entries(mapa).filter(([d]) => d !== dia));
    return cambiarAMano(sinDia(dias), sinDia(manuales));
  }, [cambiarAMano, dias, manuales]);
  const opciones = useMemo(() => opcionesDeTasa(dias, hoy, manuales), [dias, hoy, manuales]);
  // Sin haber leído lo guardado no se escribe a mano: se pisarían los días que ya estaban.
  const puedeCargar = guardadas.dias !== null && !guardadas.error;
  return { opciones, hoy, cargado: guardadas.dias !== null && historico.cargado, errorHistorial: historico.error, actualizar, puedeCargar, guardarManual, quitarManual };
}
