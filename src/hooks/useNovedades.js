import { useCallback, useEffect, useState } from 'react';
import { novedadesPendientes, novedadesRecientes } from '../utils/novedades';

// Novedades del administrador (ver utils/novedades.js). Solo con `activo` (rol ADMIN). Gasta lo mínimo: pide /novedades.json (del hosting, no es Firestore)
// solo la primera vez que abre esta versión de la app en este dispositivo; si hay algo que no ha visto, la ventana se abre sola una vez. Desde el menú se
// vuelve a abrir cuando quiera, con las últimas.
const clave = (uid, que) => `novedades-${que}:${uid}`;
const leer = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento: se volverá a mostrar */ } };

async function pedirCommits() {
  const res = await fetch(`/novedades.json?v=${encodeURIComponent(__APP_BUILD__)}`);
  if (!res.ok) throw new Error(`novedades.json ${res.status}`);
  const datos = await res.json();
  return Array.isArray(datos?.commits) ? datos.commits : [];
}

export function useNovedades({ uid, activo }) {
  const [ventana, setVentana] = useState(null); // { novedades, nuevas } o null
  const [cargando, setCargando] = useState(false);

  // Al abrir una versión nueva: lo que este dispositivo no vio.
  useEffect(() => {
    if (!activo || !uid || leer(clave(uid, 'version')) === __APP_BUILD__) return undefined;
    let cancelado = false;
    pedirCommits()
      .then((commits) => {
        if (cancelado) return;
        guardar(clave(uid, 'version'), __APP_BUILD__);
        const nuevas = novedadesPendientes(commits, leer(clave(uid, 'visto')));
        if (commits[0]?.h) guardar(clave(uid, 'visto'), commits[0].h);
        if (nuevas.length) setVentana({ novedades: nuevas, nuevas: true });
      })
      .catch((e) => console.warn('No se pudieron leer las novedades:', e));
    return () => { cancelado = true; };
  }, [activo, uid]);

  // Desde el menú: las últimas, aunque ya las haya visto.
  const abrir = useCallback(async () => {
    setCargando(true);
    setVentana({ novedades: [], nuevas: false });
    try {
      const commits = await pedirCommits();
      setVentana({ novedades: novedadesRecientes(commits), nuevas: false });
    } catch (e) {
      console.warn('No se pudieron leer las novedades:', e);
      setVentana({ novedades: [], nuevas: false, error: true });
    } finally {
      setCargando(false);
    }
  }, []);

  return { ventana, cargando, abrir, cerrar: () => setVentana(null) };
}
