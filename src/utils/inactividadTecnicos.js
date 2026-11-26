// Técnicos inactivos automáticamente: con la función encendida en Configuración, el Worker marca como inactivo al técnico que pasa `minutos` sin usar la app
// (ver cf-worker/src/inactividad.js). Se guarda en config/inactividadTecnicos: lo escribe el ADMIN y lo leen la app y el Worker.
// La app del técnico anota su actividad en actividadTecnicos/{TECNICO} (ver hooks/useActividadTecnico.js).
// Con `soloFueraDeHorario` (lo normal), en el horario laboral nadie queda inactivo y el tiempo sin usar la app solo cuenta fuera de él: empieza, como pronto, al terminar el último turno.
import { enOrdenDeSemana, resumenDias } from './diasSemana.js';

export const MINUTOS_MINIMOS = 30;
export const MINUTOS_MAXIMOS = 1440;
export const MINUTOS_POR_DEFECTO = 120;
// El horario laboral con el que nace: de lunes a sábado, de 8:00 a. m. a 6:00 p. m. (hora de Venezuela). En minutos desde la medianoche.
export const HORARIO_POR_DEFECTO = { horarioDias: [1, 2, 3, 4, 5, 6], horarioDesde: 8 * 60, horarioHasta: 18 * 60 };
const OPCIONES_MINUTOS = [30, 60, 90, 120, 180, 240, 360, 480, 720, 1440];

// Como mucho una anotación de actividad cada este tiempo (es menor que el mínimo configurable: quien usa la app no vence).
export const ENTRE_ANOTACIONES_MS = 10 * 60 * 1000;

export const minutosValidos = (minutos) => Number.isInteger(minutos) && minutos >= MINUTOS_MINIMOS && minutos <= MINUTOS_MAXIMOS;

const momento = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

// '' si el horario sirve ({ horarioDias, horarioDesde, horarioHasta }); si no, qué le falta.
export function errorHorario(h) {
  const dias = h?.horarioDias;
  if (!Array.isArray(dias) || dias.length === 0) return 'Elige al menos un día laboral.';
  if (dias.length > 7 || dias.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return 'Los días laborales no son válidos.';
  const { horarioDesde: desde, horarioHasta: hasta } = h;
  if (!Number.isInteger(desde) || !Number.isInteger(hasta) || desde < 0 || hasta > 1440) return 'Elige una hora válida.';
  if (hasta <= desde) return 'La salida debe ser después de la entrada.';
  return '';
}

const dos = (n) => String(n).padStart(2, '0');
// 480 <-> "08:00".
export const horaDeMinutos = (m) => `${dos(Math.floor(m / 60))}:${dos(m % 60)}`;
export const minutosDeHora = (hora) => { const [h, m] = String(hora).split(':').map(Number); return h * 60 + m; };
const hora12 = (m) => `${Math.floor(m / 60) % 12 || 12}:${dos(m % 60)} ${Math.floor(m / 60) % 24 < 12 ? 'a. m.' : 'p. m.'}`;
// "lun a sáb, de 8:00 a. m. a 6:00 p. m."
export const textoHorario = (h) => `${resumenDias(h.horarioDias)}, de ${hora12(h.horarioDesde)} a ${hora12(h.horarioHasta)}`;

// Venezuela está siempre 4 horas por detrás de UTC (sin horario de verano). Se suma en UTC para no depender de la zona de quien calcula.
const DESFASE_CARACAS_MS = 4 * 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;
const inicioDelDia = (ahoraMs) => Math.floor((ahoraMs - DESFASE_CARACAS_MS) / DIA_MS) * DIA_MS;
const diaDeLaSemana = (inicioLocal) => new Date(inicioLocal).getUTCDay();

// ¿Es horario laboral en este momento? La entrada cuenta; la salida, ya no.
export function enHorarioLaboral(h, ahoraMs) {
  const inicio = inicioDelDia(ahoraMs);
  const minuto = (ahoraMs - DESFASE_CARACAS_MS - inicio) / 60000;
  return h.horarioDias.includes(diaDeLaSemana(inicio)) && minuto >= h.horarioDesde && minuto < h.horarioHasta;
}

// Cuándo terminó el último turno (la salida más reciente que ya pasó), mirando hasta una semana atrás; 0 si no hay ninguna.
export function finDelUltimoTurno(h, ahoraMs) {
  const hoy = inicioDelDia(ahoraMs);
  for (let atras = 0; atras <= 7; atras += 1) {
    const inicio = hoy - atras * DIA_MS;
    if (!h.horarioDias.includes(diaDeLaSemana(inicio))) continue;
    const fin = inicio + h.horarioHasta * 60000 + DESFASE_CARACAS_MS;
    if (fin <= ahoraMs) return fin;
  }
  return 0;
}

// Lo que dice el documento (o nada, si no existe): nace apagada, con 2 horas y contando solo fuera del horario laboral. Un horario mal guardado vuelve al normal.
export function leerInactividad(datos) {
  const d = datos && typeof datos === 'object' ? datos : {};
  const horario = errorHorario(d) ? HORARIO_POR_DEFECTO : d;
  return {
    activa: d.activa === true,
    minutos: minutosValidos(d.minutos) ? d.minutos : MINUTOS_POR_DEFECTO,
    soloFueraDeHorario: d.soloFueraDeHorario !== false,
    horarioDias: [...horario.horarioDias],
    horarioDesde: horario.horarioDesde,
    horarioHasta: horario.horarioHasta,
    activadaEn: momento(d.activadaEn),
    actualizadoPor: typeof d.actualizadoPor === 'string' ? d.actualizadoPor : '',
    actualizadoEn: momento(d.actualizadoEn),
  };
}

// El documento completo que se guarda; lo que `cambios` no trae se conserva. `activadaEn` pasa a ahora al encenderla o al cambiar el tiempo o el horario estando encendida: el reloj arranca desde ese
// momento y nadie queda inactivo al instante. En los demás casos se conserva (las reglas exigen que el campo vaya siempre).
export function cambioDeInactividad(previo, cambios, usuario, ahora = Date.now()) {
  const antes = leerInactividad(previo);
  const nuevo = { ...antes, ...cambios };
  const { activa, minutos, soloFueraDeHorario, horarioDias, horarioDesde, horarioHasta } = nuevo;
  if (!minutosValidos(minutos)) throw new Error(`Tiempo de inactividad fuera de rango: ${minutos}`);
  const fallaHorario = errorHorario(nuevo);
  if (fallaHorario) throw new Error(fallaHorario);
  const encendida = activa === true;
  const horario = { soloFueraDeHorario: soloFueraDeHorario !== false, horarioDias: enOrdenDeSemana(horarioDias), horarioDesde, horarioHasta };
  const horarioDe = (c) => JSON.stringify([c.soloFueraDeHorario, enOrdenDeSemana(c.horarioDias), c.horarioDesde, c.horarioHasta]);
  const reiniciaReloj = encendida && (!antes.activa || antes.minutos !== minutos || horarioDe(antes) !== horarioDe(horario));
  return {
    activa: encendida,
    minutos,
    ...horario,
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
