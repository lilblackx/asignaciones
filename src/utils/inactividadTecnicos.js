// Técnicos inactivos automáticamente: con la función encendida en Configuración, el Worker marca como inactivo al técnico que pasa `minutos` sin usar la app
// (ver cf-worker/src/inactividad.js). Se guarda en config/inactividadTecnicos: lo escribe el ADMIN y lo leen la app y el Worker.
// La app del técnico anota su actividad en actividadTecnicos/{TECNICO} (ver hooks/useActividadTecnico.js).

export const MINUTOS_MINIMOS = 30;
export const MINUTOS_MAXIMOS = 1440;
export const MINUTOS_POR_DEFECTO = 120;
const OPCIONES_MINUTOS = [30, 60, 90, 120, 180, 240, 360, 480, 720, 1440];

// Como mucho una anotación de actividad cada este tiempo (es menor que el mínimo configurable: quien usa la app no vence).
export const ENTRE_ANOTACIONES_MS = 10 * 60 * 1000;

export const minutosValidos = (minutos) => Number.isInteger(minutos) && minutos >= MINUTOS_MINIMOS && minutos <= MINUTOS_MAXIMOS;

const momento = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

// Lo que dice el documento (o nada, si no existe): nace apagada y con 2 horas.
export function leerInactividad(datos) {
  const d = datos && typeof datos === 'object' ? datos : {};
  return {
    activa: d.activa === true,
    minutos: minutosValidos(d.minutos) ? d.minutos : MINUTOS_POR_DEFECTO,
    activadaEn: momento(d.activadaEn),
    actualizadoPor: typeof d.actualizadoPor === 'string' ? d.actualizadoPor : '',
    actualizadoEn: momento(d.actualizadoEn),
  };
}

// El documento completo que se guarda. `activadaEn` pasa a ahora al encenderla o al cambiar el tiempo estando encendida: el reloj arranca desde ese
// momento y nadie queda inactivo al instante. En los demás casos se conserva (las reglas exigen que el campo vaya siempre).
export function cambioDeInactividad(previo, { activa, minutos }, usuario, ahora = Date.now()) {
  if (!minutosValidos(minutos)) throw new Error(`Tiempo de inactividad fuera de rango: ${minutos}`);
  const antes = leerInactividad(previo);
  const encendida = activa === true;
  const reiniciaReloj = encendida && (!antes.activa || antes.minutos !== minutos);
  return {
    activa: encendida,
    minutos,
    activadaEn: reiniciaReloj ? ahora : antes.activadaEn,
    actualizadoPor: String(usuario || '').slice(0, 80),
    actualizadoEn: ahora,
  };
}

// "30 min", "2 h", "1 h 30".
export function etiquetaTiempo(minutos) {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas === 0) return `${resto} min`;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto}`;
}

// Las opciones del selector. Un tiempo guardado que no esté en la lista se agrega, para no mostrar otro en su lugar.
export function opcionesDeTiempo(actual) {
  const lista = minutosValidos(actual) && !OPCIONES_MINUTOS.includes(actual) ? [...OPCIONES_MINUTOS, actual].sort((a, b) => a - b) : OPCIONES_MINUTOS;
  return lista.map((value) => ({ value, label: etiquetaTiempo(value) }));
}

// ¿Toca anotar la actividad? Sin anotación previa, pasado el intervalo, o si la guardada quedó en el futuro (el reloj del teléfono se atrasó).
export function debeAnotarActividad(ultimaMs, ahoraMs) {
  if (!momento(ultimaMs) || ultimaMs > ahoraMs) return true;
  return ahoraMs - ultimaMs >= ENTRE_ANOTACIONES_MS;
}
