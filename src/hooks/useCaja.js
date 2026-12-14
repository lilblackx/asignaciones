import { useEffect, useMemo, useState } from 'react';
import { query, where } from 'firebase/firestore';
import { onSnapshot } from '../lib/medidorFirestore.js';
import { coleccionCanceladas, coleccionPagos, coleccionRecibos, docMarca, guardarMarca, leerRecibo } from '../lib/caja';
import { debeGuardarMarca, filasDeCaja, marcaQueCorresponde, pasaPorCaja, sinCanceladas, ventanaDeCaja } from '../utils/caja';

const aMapa = (snap) => Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
// Con estos cambios de metadatos llega también el aviso de que lo mostrado ya lo confirmó el servidor (sin ellos, si coincide con lo guardado en el teléfono, no llega).
const CON_METADATOS = { includeMetadataChanges: true };

// La pantalla de Caja, en vivo. Lee desde la marca (ver ventanaDeCaja): así el efectivo pendiente sale siempre, tenga la antigüedad que tenga, sin leer toda la historia. La marca solo se cambia con lo que
// confirmó el servidor. Los pagos se piden por `actualizadoEn` (nunca es anterior al registro): así entra también un pago viejo que la oficina corrige ahora y vuelve a quedar por recibir.
export function useCaja(firebaseUser, { hoy, usuario, sinGuardar = false }) {
  const [marca, setMarca] = useState({ cargada: false, desde: 0 });
  const [pagos, setPagos] = useState({ desde: null, lista: [], delServidor: false });
  const [recibos, setRecibos] = useState({ desde: null, mapa: {}, delServidor: false });
  // Las órdenes con efectivo que se cancelaron: ese efectivo ya no se pide (ver marcarCajaDeCancelada).
  const [canceladas, setCanceladas] = useState({ desde: null, mapa: {}, delServidor: false });
  // Las recepciones de pagos anteriores a lo que se está leyendo (llegan aquí por una corrección): se piden una por una. id -> recepción, o null si no tiene.
  const [sueltos, setSueltos] = useState({});
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!firebaseUser) return undefined;
    return onSnapshot(docMarca(), CON_METADATOS, (snap) => {
      if (snap.metadata.fromCache) return;
      setMarca({ cargada: true, desde: Number(snap.data()?.desde) || 0 });
    }, (e) => { console.error('No se pudo leer la marca de Caja:', e); setError(true); });
  }, [firebaseUser]);

  const { normal, desde } = useMemo(() => ventanaDeCaja(hoy, marca.desde), [hoy, marca.desde]);

  useEffect(() => {
    if (!firebaseUser || !marca.cargada) return undefined;
    const alFallar = (que) => (e) => { console.error(`No se pudieron leer ${que}:`, e); setError(true); };
    const bajas = [
      onSnapshot(query(coleccionPagos(), where('actualizadoEn', '>=', desde)), CON_METADATOS, (snap) => setPagos({ desde, lista: snap.docs.map((d) => d.data()), delServidor: !snap.metadata.fromCache }), alFallar('los pagos')),
      onSnapshot(query(coleccionRecibos(), where('en', '>=', desde)), CON_METADATOS, (snap) => setRecibos({ desde, mapa: aMapa(snap), delServidor: !snap.metadata.fromCache }), alFallar('las recepciones de caja')),
      onSnapshot(query(coleccionCanceladas(), where('en', '>=', desde)), CON_METADATOS, (snap) => setCanceladas({ desde, mapa: aMapa(snap), delServidor: !snap.metadata.fromCache }), alFallar('las órdenes canceladas')),
    ];
    return () => bajas.forEach((baja) => baja());
  }, [firebaseUser, marca.cargada, desde]);

  const porBuscar = useMemo(
    () => pagos.lista.filter((p) => Number(p.registradoEn) < desde && pasaPorCaja(p) && !recibos.mapa[String(p.ticketId)] && !canceladas.mapa[String(p.ticketId)] && !(String(p.ticketId) in sueltos)).map((p) => String(p.ticketId)),
    [pagos.lista, recibos.mapa, canceladas.mapa, sueltos, desde],
  );
  useEffect(() => {
    if (porBuscar.length === 0) return undefined;
    let vigente = true;
    Promise.all(porBuscar.map((id) => leerRecibo(id).then((r) => [id, r])))
      .then((pares) => { if (vigente) setSueltos((previos) => ({ ...previos, ...Object.fromEntries(pares) })); })
      .catch((e) => { console.error('No se pudieron leer recepciones anteriores:', e); if (vigente) setError(true); });
    return () => { vigente = false; };
  }, [porBuscar]);

  const todos = useMemo(() => ({ ...Object.fromEntries(Object.entries(sueltos).filter(([, r]) => r)), ...recibos.mapa }), [sueltos, recibos.mapa]);
  // Un pago cuya orden se canceló sin que Caja lo hubiera recibido no se pide. Si Caja ya lo había recibido, se sigue viendo.
  const visibles = useMemo(() => sinCanceladas(pagos.lista, canceladas.mapa, todos), [pagos.lista, canceladas.mapa, todos]);
  const alDia = pagos.desde === desde && recibos.desde === desde && canceladas.desde === desde && porBuscar.length === 0;
  const confirmado = alDia && pagos.delServidor && recibos.delServidor && canceladas.delServidor;

  useEffect(() => {
    if (!confirmado || sinGuardar) return;
    const nueva = marcaQueCorresponde(filasDeCaja(visibles, todos), { normal });
    if (debeGuardarMarca(marca.desde, nueva)) guardarMarca(nueva, { por: usuario }).catch((e) => console.error('No se pudo guardar la marca de Caja:', e));
  }, [confirmado, sinGuardar, visibles, todos, normal, marca.desde, usuario]);

  // Mientras se vuelve a leer (cambió la marca) se sigue viendo lo anterior.
  const cargado = pagos.desde !== null && recibos.desde !== null && canceladas.desde !== null;
  return { pagos: visibles, recibos: todos, cargado, error };
}

// Para Revisión: las recepciones hechas desde `desde`, en vivo (si Caja recibe mientras se revisa, la orden se desbloquea sola). Hasta que llegan, las órdenes en efectivo siguen pendientes de Caja.
export function useRecibosDeCaja(firebaseUser, desde) {
  const [estado, setEstado] = useState({ mapa: {}, error: false });
  useEffect(() => {
    if (!firebaseUser || !Number.isFinite(desde)) return undefined;
    return onSnapshot(query(coleccionRecibos(), where('en', '>=', desde)), (snap) => setEstado({ mapa: aMapa(snap), error: false }), (e) => {
      console.error('No se pudieron leer las recepciones de caja:', e);
      setEstado({ mapa: {}, error: true });
    });
  }, [firebaseUser, desde]);
  return estado;
}
