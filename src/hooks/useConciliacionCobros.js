import { useEffect, useMemo, useRef, useState } from 'react';
import { getDoc, onSnapshot } from '../lib/medidorFirestore.js';
import { aplicarArreglo, consultaOrdenesCerradas, docDeCobro, docPagoGuardado } from '../lib/conciliarCobros';
import { cobroQueFalta, porConciliar, resumenDelPagoGuardado } from '../utils/conciliarCobros';
import { pagoClienteDe } from '../utils/pagoEnOrden';

// Cada cuánto, como mucho, se vuelve a preguntar por el pago de todos los cobros que no lo muestran: con la pestaña a la vista o al volver a ella. Entre vueltas solo se pregunta
// por los cobros nuevos. Cada vuelta cuesta una lectura por cobro, y Administración cambia de pestaña a cada rato para copiar en el portal.
const REVISAR_CADA_MS = 30 * 60 * 1000;

// La red de seguridad de Administración (ver utils/conciliarCobros): con la pantalla abierta compara los cobros con sus órdenes cerradas y con sus pagos, y corrige lo que quedó distinto.
// Devuelve los cobros para mostrar (con el pago aunque todavía no se haya podido copiar), lo corregido en esta sesión y lo que no se pudo corregir.
export function useConciliacionCobros({ firebaseUser, cobros, cargado, por }) {
  const [ordenes, setOrdenes] = useState({});
  const [pagos, setPagos] = useState({});
  const [sinCobro, setSinCobro] = useState([]);
  const [corregidos, setCorregidos] = useState([]);
  const [fallidos, setFallidos] = useState([]);
  const [vuelta, setVuelta] = useState(0);
  const intentados = useRef(new Set());
  const comprobadas = useRef(new Set());
  // Por cuáles cobros ya se preguntó en esta vuelta.
  const consultados = useRef({ vuelta: 0, ids: new Set() });

  useEffect(() => {
    let ultima = Date.now();
    const repetir = (espera = 0) => {
      if (document.visibilityState !== 'visible' || Date.now() - ultima < espera) return;
      ultima = Date.now();
      setVuelta((v) => v + 1);
    };
    const reloj = setInterval(() => repetir(), REVISAR_CADA_MS);
    const alVolver = () => repetir(REVISAR_CADA_MS);
    document.addEventListener('visibilitychange', alVolver);
    return () => { clearInterval(reloj); document.removeEventListener('visibilitychange', alVolver); };
  }, []);

  // Las órdenes finalizadas y canceladas que siguen sin archivar (las archivadas en un Cierre ya no cambian).
  useEffect(() => {
    if (!firebaseUser) return undefined;
    return onSnapshot(consultaOrdenesCerradas(), (snap) => setOrdenes(Object.fromEntries(snap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]))),
      (e) => console.error('No se pudieron leer las órdenes para revisar los cobros:', e));
  }, [firebaseUser]);

  // El pago guardado de cada cobro que no lo muestra: una lectura al aparecer el cobro, y otra en cada vuelta mientras siga sin aparecer.
  const sinCopia = useMemo(() => cobros.filter((c) => !c.anulado && !pagoClienteDe(c)).map((c) => c.id).sort().join('|'), [cobros]);
  useEffect(() => {
    if (!firebaseUser || !sinCopia) return;
    if (consultados.current.vuelta !== vuelta) consultados.current = { vuelta, ids: new Set() };
    const { ids } = consultados.current;
    const nuevos = sinCopia.split('|').filter((id) => !ids.has(id));
    if (nuevos.length === 0) return;
    nuevos.forEach((id) => ids.add(id));
    // La respuesta se guarda aunque la lista cambie mientras llega: no se vuelve a preguntar por ese cobro hasta la próxima vuelta. Si la lectura falla, se pregunta en el siguiente cambio.
    Promise.all(nuevos.map((id) => getDoc(docPagoGuardado(id)).then((s) => (s.exists() ? [id, s.data()] : null)).catch(() => { ids.delete(id); return null; })))
      .then((pares) => {
        const hallados = pares.filter(Boolean);
        if (hallados.length > 0) setPagos((previos) => ({ ...previos, ...Object.fromEntries(hallados) }));
      });
  }, [firebaseUser, sinCopia, vuelta]);

  // Órdenes finalizadas que llevan cobro y no están entre los cobros a la vista: se comprueba una vez si de verdad no lo tienen.
  useEffect(() => {
    if (!firebaseUser || !cargado) return;
    const aLaVista = new Set(cobros.map((c) => c.id));
    const dudosas = Object.values(ordenes).filter((o) => !aLaVista.has(o.id) && !comprobadas.current.has(o.id) && cobroQueFalta(o, { por, ahora: 0 }));
    dudosas.forEach((o) => {
      comprobadas.current.add(o.id);
      getDoc(docDeCobro(o.id)).then((s) => { if (!s.exists()) setSinCobro((previos) => [...previos, o.id]); }).catch(() => comprobadas.current.delete(o.id));
    });
  }, [firebaseUser, cargado, ordenes, cobros, por]);

  // Cada arreglo se intenta una vez por versión del cobro: si al escribirlo no cambia nada, no se repite en bucle.
  useEffect(() => {
    if (!firebaseUser || !cargado) return;
    for (const arreglo of porConciliar({ cobros, ordenes, pagos, sinCobro })) {
      if (intentados.current.has(arreglo.marca)) continue;
      intentados.current.add(arreglo.marca);
      aplicarArreglo(arreglo, { por })
        .then((escrito) => {
          setFallidos((previos) => previos.filter((f) => f.id !== arreglo.id));
          if (escrito) setCorregidos((previos) => [...previos, arreglo]);
        })
        .catch((e) => {
          console.error(`No se pudo corregir el cobro ${arreglo.codigo}:`, e);
          setFallidos((previos) => [...previos.filter((f) => f.id !== arreglo.id), arreglo]);
          // Sin conexión o por un fallo pasajero: se vuelve a intentar en la próxima vuelta.
          setTimeout(() => intentados.current.delete(arreglo.marca), REVISAR_CADA_MS - 1000);
        });
    }
  }, [firebaseUser, cargado, cobros, ordenes, pagos, sinCobro, por, vuelta]);

  const cobrosConPago = useMemo(() => cobros.map((c) => (!pagoClienteDe(c) && pagos[c.id] ? { ...c, pagoCliente: resumenDelPagoGuardado(pagos[c.id]) } : c)), [cobros, pagos]);
  return { cobros: cobrosConPago, corregidos, fallidos };
}
