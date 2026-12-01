// Almacén recibe los equipos: cuando una orden lleva un cambio de equipo (solo o combinado) o es un retiro de equipos, el técnico tiene que entregar en la oficina el equipo que le quitó al cliente
// antes de que la orden se pueda aprobar en Revisión. La persona de Almacén (rol ALMACEN, o el ADMIN) solo marca que lo recibió, en un documento aparte por orden (`recibosAlmacen`, id = id de la
// orden); si algo no cuadra (no lo entregó, entregó otro) lo aprueba escribiendo el motivo y la orden pasa a Revisión marcada con la diferencia. La orden no cambia.
// Funciones puras: las usan la pantalla de Almacén, Revisión y las pruebas.
import { TIPO_RETIRO_EQUIPOS, esCambioEquipo, etiquetaTipoVisita } from './tipoVisita.js';
import { diaDe } from './totalesMes.js';
import { ALMACEN_RECIBE_EQUIPOS, TIPOS_DE_EQUIPO } from '../constants.js';

// Desde qué día (Caracas) pasan por Almacén las órdenes: las finalizadas desde entonces. Debe ser el día en que se publica: con una fecha anterior, las que ya esperaban en Revisión quedarían
// frenadas. Para probar con otra fecha en local: VITE_ALMACEN_DESDE=AAAA-MM-DD en .env.development.local.
export const FECHA_INICIO_ALMACEN = import.meta.env?.VITE_ALMACEN_DESDE ?? '2026-12-01';
// La pantalla muestra lo de los últimos DIAS_DE_ALMACEN días.
export const DIAS_DE_ALMACEN = 60;
export const MAX_MOTIVO_ALMACEN = 300;
export const MENSAJE_PENDIENTE_ALMACEN = 'Pendiente por aprobación de almacén';
const DIA_MS = 86400000;
const inicioDelDia = (iso) => Date.parse(`${iso}T00:00:00-04:00`);

const TRABAJOS_CON_EQUIPO = ['CAMBIO DE EQUIPO', 'RETIRO EQUIPO'];
const trabajoDe = (o) => String(o?.tipoTrabajo || '').trim().toUpperCase();
// ¿En esta orden el técnico le quita un equipo al cliente?
export const llevaEquipoPorEntregar = (o) => esCambioEquipo(o?.tipoVisita) || o?.tipoVisita === TIPO_RETIRO_EQUIPOS || TRABAJOS_CON_EQUIPO.includes(trabajoDe(o));
// "Retiro de equipos", "Cambio de equipo", "Recableado + cambio de equipo"...
export const queSeEntrega = (o) => (o?.tipoVisita === TIPO_RETIRO_EQUIPOS || esCambioEquipo(o?.tipoVisita) ? etiquetaTipoVisita(o.tipoVisita) : trabajoDe(o) === 'RETIRO EQUIPO' ? 'Retiro de equipos' : 'Cambio de equipo');

// El tipo (MRTV, MTV, MR o SM) del equipo que el técnico retira, que es el que Almacén espera recibir. Lo elige el técnico al pre-finalizar y es obligatorio en cambios y retiros de equipo.
export const pideTipoRetirado = (tipoTrabajo, tipoVisita, activa = ALMACEN_RECIBE_EQUIPOS) => activa && Boolean(tipoVisita) && llevaEquipoPorEntregar({ tipoTrabajo, tipoVisita });
// '' si no hace falta o está bien. `exigir` false: una orden vieja sin el tipo no obliga a ponerlo al editarla.
export const errorTipoRetirado = (tipoTrabajo, tipoVisita, tipo, { exigir = true, activa } = {}) => (
  exigir && pideTipoRetirado(tipoTrabajo, tipoVisita, activa) && !TIPOS_DE_EQUIPO.includes(tipo) ? 'Elige el tipo del equipo que retiraste.' : ''
);
// Tal como se guarda en la orden ('' y no omitirlo es lo que permite borrar uno anterior).
export const datosTipoRetirado = (tipoTrabajo, tipoVisita, tipo, activa) => ({ tipoEquipoRetirado: pideTipoRetirado(tipoTrabajo, tipoVisita, activa) && TIPOS_DE_EQUIPO.includes(tipo) ? tipo : '' });
export const SIN_TIPO_DE_EQUIPO = 'Tipo sin indicar';
export const tipoPorRecibir = (o) => (TIPOS_DE_EQUIPO.includes(o?.tipoEquipoRetirado) ? o.tipoEquipoRetirado : '');

// ¿Esta orden pasa por Almacén? Con la función encendida, finalizada desde que existe y con un equipo que entregar. `activa` y `desde` se cambian solo en las pruebas.
export function pasaPorAlmacen(orden, { desde = FECHA_INICIO_ALMACEN, activa = ALMACEN_RECIBE_EQUIPOS } = {}) {
  const finalizada = Number(orden?.finalizadoEn) || 0;
  return activa && orden?.estado === 'FINALIZADO' && finalizada > 0 && diaDe(finalizada) >= desde && llevaEquipoPorEntregar(orden);
}

// 'PENDIENTE' (falta recibir), 'RECIBIDO' o '' (no pasa por Almacén).
export function estadoDeAlmacen(orden, recibo, opciones) {
  if (!pasaPorAlmacen(orden, opciones)) return '';
  return recibo ? 'RECIBIDO' : 'PENDIENTE';
}

// Lo que frena la aprobación en Revisión: '' si no le falta Almacén. `recibo`: el de esa orden, o null/undefined si no hay (o todavía no se ha leído).
export const motivoSinAlmacen = (orden, recibo, opciones) => (estadoDeAlmacen(orden, recibo, opciones) === 'PENDIENTE' ? `${MENSAJE_PENDIENTE_ALMACEN}: falta que Almacén reciba el equipo.` : '');

// La recepción que se guarda. `diferencia`: algo no cuadra (entonces el motivo es obligatorio). Devuelve { datos } o { error, campo }.
export function armarReciboEquipo(orden, { diferencia = false, motivo = '' } = {}, { por, ahora, previo = null }) {
  if (!orden?.id || !llevaEquipoPorEntregar(orden)) return { error: 'Esta orden no tiene un equipo por entregar.' };
  const nota = String(motivo || '').replace(/\s+/g, ' ').trim();
  if (diferencia && !nota) return { error: 'Escribe qué pasó.', campo: 'motivo' };
  if (nota.length > MAX_MOTIVO_ALMACEN) return { error: `El motivo es demasiado largo (máximo ${MAX_MOTIVO_ALMACEN} caracteres).`, campo: 'motivo' };
  const detalle = diferencia ? `Aprobada con diferencia: ${nota}` : 'Equipo recibido';
  return {
    datos: {
      ticketId: String(orden.id),
      codigo: String(orden.codigo || '').slice(0, 40),
      tecnico: String(orden.tecnico || '').slice(0, 100),
      tipoEquipo: tipoPorRecibir(orden),
      diferencia: Boolean(diferencia),
      motivo: diferencia ? nota : '',
      por,
      en: ahora,
      historial: [...(previo?.historial || []), { en: ahora, por, detalle }].slice(-20),
    },
  };
}

// Las órdenes que pasan por Almacén, cada una con su recepción, de la que más tiempo lleva esperando a la más nueva. `ordenes`: las vivas y las de los cierres, sin repetir.
export function filasDeAlmacen(ordenes, recibos, opciones) {
  return (ordenes || [])
    .filter((o) => o?.id && pasaPorAlmacen(o, opciones))
    .map((o) => {
      const recibo = recibos?.[String(o.id)] || null;
      return { id: String(o.id), orden: o, recibo, estado: estadoDeAlmacen(o, recibo, opciones), tecnico: o.tecnico || 'Sin técnico', desde: Number(o.finalizadoEn) || 0 };
    })
    .sort((a, b) => a.desde - b.desde);
}

// Agrupadas por técnico: [[nombre, filas]]. `porAtraso` (lo que está por recibir): primero quien tiene el equipo hace más tiempo; sin él, por nombre.
export function seccionesDeAlmacen(filas, { porAtraso = false } = {}) {
  const porTecnico = new Map();
  for (const f of filas || []) {
    if (!porTecnico.has(f.tecnico)) porTecnico.set(f.tecnico, []);
    porTecnico.get(f.tecnico).push(f);
  }
  const masViejo = (lista) => Math.min(...lista.map((f) => f.desde || Infinity));
  return [...porTecnico.entries()].sort(([a, listaA], [b, listaB]) => ((porAtraso && masViejo(listaA) - masViejo(listaB)) || a.localeCompare(b)));
}

// Desde qué día se leen las órdenes y las recepciones: los últimos DIAS_DE_ALMACEN días, sin ir antes de que existiera la función. `hoy`: "AAAA-MM-DD".
export function ventanaDeAlmacen(hoy, desde = FECHA_INICIO_ALMACEN) {
  const limite = diaDe(inicioDelDia(hoy) + DIA_MS / 2 - (DIAS_DE_ALMACEN - 1) * DIA_MS);
  return desde > limite ? desde : limite;
}

const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const coincideConBusqueda = (valores, busqueda) => {
  const buscado = sinTildes(busqueda).trim();
  return !buscado || sinTildes(valores.filter(Boolean).join(' ')).includes(buscado);
};

// El historial de lo recibido: cada recepción entre `desde` y `hasta` (días, incluidos), de la más nueva a la más vieja y agrupada por día. Sale de las recepciones: así está también la de una orden
// que ya no está entre las leídas (de ella solo faltan el cliente y el equipo). `recibos`: { id de la orden: recibo }.
export function historialDeAlmacen(recibos, ordenes, { desde = '', hasta = '9999-12-31', tecnico = '', busqueda = '', soloDiferencia = false } = {}) {
  const porId = new Map((ordenes || []).map((o) => [String(o.id), o]));
  const filas = Object.entries(recibos || {})
    .filter(([, recibo]) => Number(recibo?.en) > 0)
    .map(([id, recibo]) => {
      const orden = porId.get(id) || null;
      return { id, recibo, orden, dia: diaDe(Number(recibo.en)), codigo: recibo.codigo || orden?.codigo || 'S/C', tecnico: recibo.tecnico || orden?.tecnico || 'Sin técnico', nombre: orden?.nombre || '', tipoEquipo: recibo.tipoEquipo || tipoPorRecibir(orden) };
    })
    .filter((f) => f.dia >= desde && f.dia <= hasta && (!tecnico || f.tecnico === tecnico) && (!soloDiferencia || f.recibo.diferencia) && coincideConBusqueda([f.codigo, f.nombre, f.tecnico, f.orden?.cedula, f.tipoEquipo], busqueda))
    .sort((a, b) => Number(b.recibo.en) - Number(a.recibo.en));
  const dias = [...new Set(filas.map((f) => f.dia))].map((dia) => ({ dia, filas: filas.filter((f) => f.dia === dia) }));
  return { filas, dias, diferencias: filas.filter((f) => f.recibo.diferencia).length };
}
