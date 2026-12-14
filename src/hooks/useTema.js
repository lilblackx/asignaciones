import { useCallback, useSyncExternalStore } from 'react';

const PREFIJO = 'asignaciones:preferencia:tema:';
// El tema común del equipo se guarda en la clave de la pantalla de ingreso (PREFIJO sin usuario).
const CLAVE = PREFIJO;
let valor = null;
const oyentes = new Set();

const leerGuardado = (clave) => {
  try {
    const crudo = JSON.parse(localStorage.getItem(clave));
    return typeof crudo === 'boolean' ? crudo : null;
  } catch { return null; }
};

const guardar = (oscuro) => {
  valor = oscuro;
  try { localStorage.setItem(CLAVE, JSON.stringify(oscuro)); } catch { /* sin almacenamiento: solo no se recuerda */ }
};

// Antes cada usuario tenía su propio tema: si este equipo todavía no tiene el común, se toma el que había guardado el usuario que entra
// (y desde ahí queda como el común). Sin nada guardado, oscuro.
const leer = (usuario) => {
  if (valor !== null) return valor;
  const comun = leerGuardado(CLAVE);
  if (comun !== null) { valor = comun; return valor; }
  const delUsuario = usuario ? leerGuardado(PREFIJO + usuario) : null;
  if (delUsuario !== null) { guardar(delUsuario); return valor; }
  return true;
};

const suscribir = (avisar) => {
  oyentes.add(avisar);
  return () => oyentes.delete(avisar);
};

// El tema (oscuro o claro) de la app: UNO solo en este equipo, el mismo en la pantalla de ingreso y dentro de la app (cambiarlo en un lado lo cambia
// en el otro), compartido por todas las pantallas y módulos abiertos a la vez (la oficina, Finanzas, Ventas, Almacén...) y recordado entre visitas.
// `nombre`: el usuario de la sesión, solo para tomar su tema de antes la primera vez. Devuelve [oscuro, setOscuro] igual que un useState.
export function useTema(nombre) {
  const usuario = nombre || '';
  const oscuro = useSyncExternalStore(suscribir, () => leer(usuario));
  const setOscuro = useCallback((nuevo) => {
    guardar(typeof nuevo === 'function' ? nuevo(leer(usuario)) : nuevo);
    oyentes.forEach((avisar) => avisar());
  }, [usuario]);
  return [oscuro, setOscuro];
}
