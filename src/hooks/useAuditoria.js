import { useCallback, useEffect, useRef, useState } from 'react';
import { collection, limit, orderBy, query, startAfter, where } from 'firebase/firestore';
import { getDocs } from '../lib/medidorFirestore.js';
import { db, appId } from '../lib/firebase';
import { rangoDeFechas } from '../utils/auditoria';

const PAGINA = 50;
const coleccion = (nombre) => collection(db, 'artifacts', appId, 'public', 'data', nombre);
const SIN_LEER = { clave: '', lineas: [], ultimo: null, hayMas: false, error: false };

async function leerPagina({ usuario, grupo, desde, hasta }, despuesDe) {
  const { desdeMs, hastaMs } = rangoDeFechas(desde, hasta);
  const filtros = [
    ...(usuario ? [where('usuario', '==', usuario)] : []),
    ...(grupo ? [where('grupo', '==', grupo)] : []),
    ...(desdeMs ? [where('en', '>=', desdeMs)] : []),
    ...(hastaMs ? [where('en', '<=', hastaMs)] : []),
    orderBy('en', 'desc'),
    ...(despuesDe ? [startAfter(despuesDe)] : []),
  ];
  const { docs } = await getDocs(query(coleccion('auditoria'), ...filtros, limit(PAGINA)));
  return { lineas: docs.map((d) => ({ id: d.id, ...d.data() })), ultimo: docs.at(-1) || null, hayMas: docs.length === PAGINA };
}

// Lee la auditoría al abrir, al cambiar un filtro y al pedir más: sin escucha en vivo, cada lectura es una que alguien pidió.
export function useAuditoria({ activo, usuario, grupo, desde, hasta }) {
  const [version, setVersion] = useState(0);
  const [estado, setEstado] = useState(SIN_LEER);
  const [pidiendoMas, setPidiendoMas] = useState(false);
  const [personas, setPersonas] = useState([]);
  const clave = JSON.stringify([usuario, grupo, desde, hasta, version]);
  // La consulta vigente: una respuesta de un filtro anterior que llega tarde se descarta.
  const vigente = useRef(clave);

  useEffect(() => {
    if (!activo) return;
    vigente.current = clave;
    leerPagina({ usuario, grupo, desde, hasta }, null)
      .then((pagina) => { if (vigente.current === clave) setEstado({ ...pagina, clave, error: false }); })
      .catch((error) => {
        console.error('No se pudo leer la auditoría:', error);
        if (vigente.current === clave) setEstado({ ...SIN_LEER, clave, error: true });
      });
  }, [activo, clave, usuario, grupo, desde, hasta]);

  useEffect(() => {
    if (!activo) return;
    getDocs(coleccion('users'))
      .then(({ docs }) => setPersonas([...new Set(docs.map((d) => d.data().username).filter(Boolean))].sort().concat('Sistema')))
      .catch((error) => console.warn('No se pudo leer la lista de personas:', error));
  }, [activo]);

  const cargarMas = useCallback(async () => {
    setPidiendoMas(true);
    try {
      const pagina = await leerPagina({ usuario, grupo, desde, hasta }, estado.ultimo);
      if (vigente.current === estado.clave) setEstado((previo) => ({ ...previo, ...pagina, lineas: [...previo.lineas, ...pagina.lineas], error: false }));
    } catch (error) {
      console.error('No se pudo leer más auditoría:', error);
      setEstado((previo) => ({ ...previo, error: true }));
    } finally {
      setPidiendoMas(false);
    }
  }, [usuario, grupo, desde, hasta, estado.ultimo, estado.clave]);

  const actualizar = useCallback(() => setVersion((v) => v + 1), []);
  const alDia = estado.clave === clave;

  return {
    lineas: alDia ? estado.lineas : [],
    personas,
    cargando: !alDia || pidiendoMas,
    error: alDia && estado.error,
    hayMas: alDia && estado.hayMas,
    cargarMas,
    actualizar,
  };
}
