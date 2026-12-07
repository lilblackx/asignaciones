// Almacén recibe los equipos: cuando una orden lleva un cambio de equipo (solo o combinado) o es un retiro de equipos, el técnico tiene que entregar en la oficina el equipo que le quitó al cliente
// antes de que la orden se pueda aprobar en Revisión. La persona de Almacén (rol ALMACEN, o el ADMIN) solo marca que lo recibió, en un documento aparte por orden (`recibosAlmacen`, id = id de la
// orden); si algo no cuadra (no lo entregó, entregó otro) lo aprueba escribiendo el motivo y la orden pasa a Revisión marcada con la diferencia. Si el cliente no quiso devolver el equipo, Almacén lo registra
// con la razón (`clienteNoDevolvio`): no es culpa del técnico, así que la orden pasa a Revisión sin alerta, solo con la nota. La orden no cambia.
// Funciones puras: las usan la pantalla de Almacén, Revisión y las pruebas.
import { TIPO_RETIRO_EQUIPOS, esCambioEquipo, esEquipoDeReconexion, etiquetaTipoVisita } from './tipoVisita.js';
import { diaDe } from './totalesMes.js';
import { ALMACEN_RECIBE_EQUIPOS, TIPOS_DE_EQUIPO } from '../constants.js';

// Desde qué día (Caracas) pasan por Almacén las órdenes: las finalizadas desde entonces. Debe ser el día en que se publica: con una fecha anterior, las que ya esperaban en Revisión quedarían
// frenadas. Para probar con otra fecha en local: VITE_ALMACEN_DESDE=AAAA-MM-DD en .env.development.local.
export const FECHA_INICIO_ALMACEN = import.meta.env?.VITE_ALMACEN_DESDE ?? '2026-12-02';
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

// ¿El equipo viene de una reconexión? Almacén lo ve marcado.
export const esDeReconexion = (o) => esEquipoDeReconexion(o);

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
// El serial del equipo que el cliente tenía al agendar la orden, tal como lo da SmartOLT (ver utils/clienteSmartolt): el que Almacén espera recibir. '' si no se pudo tomar.
export const serialPorRecibir = (o) => String(o?.serialSmartOlt || '').trim();
export const SIN_SERIAL = 'Serial no registrado';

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

// Lo que Almacén puede anotar de una orden: recibió el equipo, algo no cuadra (culpa del técnico) o el cliente no lo devolvió.
export const RESULTADO_RECIBIDO = 'RECIBIDO';
export const RESULTADO_DIFERENCIA = 'DIFERENCIA';
export const RESULTADO_NO_DEVOLVIO = 'NO_DEVOLVIO';
// Por qué el cliente se quedó con el equipo. Con "Otro" la nota es obligatoria y es el motivo.
export const RAZON_OTRA = 'Otro';
export const RAZONES_NO_DEVOLVIO = ['Se niega a devolverlo', 'Dice que el equipo es suyo (lo compró)', 'Perdió o dañó el equipo', 'No estaba en el domicilio', RAZON_OTRA];
export const clienteNoDevolvio = (recibo) => recibo?.clienteNoDevolvio === true;
// Solo la razón de la lista, sin la nota (Revisión no muestra la nota). Con "Otro", la nota es la razón y va completa.
export const razonNoDevolvio = (recibo) => {
  const motivo = String(recibo?.motivo || '');
  return RAZONES_NO_DEVOLVIO.find((r) => r !== RAZON_OTRA && (motivo === r || motivo.startsWith(`${r}: `))) || motivo;
};

// La recepción que se guarda. `resultado`: uno de los RESULTADO_ (sin él vale `diferencia`, como antes). Con diferencia el motivo es obligatorio; si el cliente no lo devolvió, la razón (y con "Otro", la
// nota). `clienteNoDevolvio` solo se guarda cuando es cierto: las recepciones de siempre quedan igual. Devuelve { datos } o { error, campo }.
export function armarReciboEquipo(orden, { resultado, diferencia = false, motivo = '', razon = '' } = {}, { por, ahora, previo = null }) {
  if (!orden?.id || !llevaEquipoPorEntregar(orden)) return { error: 'Esta orden no tiene un equipo por entregar.' };
  const cual = resultado || (diferencia ? RESULTADO_DIFERENCIA : RESULTADO_RECIBIDO);
  const nota = String(motivo || '').replace(/\s+/g, ' ').trim();
  let texto = nota;
  if (cual === RESULTADO_NO_DEVOLVIO) {
    if (!RAZONES_NO_DEVOLVIO.includes(razon)) return { error: 'Elige por qué no lo devolvió.', campo: 'razon' };
    if (razon === RAZON_OTRA && !nota) return { error: 'Escribe por qué no lo devolvió.', campo: 'motivo' };
    texto = razon === RAZON_OTRA ? nota : nota ? `${razon}: ${nota}` : razon;
  } else if (cual === RESULTADO_DIFERENCIA && !nota) return { error: 'Escribe qué pasó.', campo: 'motivo' };
  else if (cual !== RESULTADO_DIFERENCIA && cual !== RESULTADO_RECIBIDO) return { error: 'Elige qué pasó con el equipo.' };
  if (texto.length > MAX_MOTIVO_ALMACEN) return { error: `El motivo es demasiado largo (máximo ${MAX_MOTIVO_ALMACEN} caracteres).`, campo: 'motivo' };
  const detalle = cual === RESULTADO_DIFERENCIA ? `Aprobada con diferencia: ${texto}` : cual === RESULTADO_NO_DEVOLVIO ? `El cliente no devolvió el equipo: ${texto}` : 'Equipo recibido';
  return {
    datos: {
      ticketId: String(orden.id),
      codigo: String(orden.codigo || '').slice(0, 40),
      tecnico: String(orden.tecnico || '').slice(0, 100),
      tipoEquipo: tipoPorRecibir(orden),
      diferencia: cual === RESULTADO_DIFERENCIA,
      motivo: cual === RESULTADO_RECIBIDO ? '' : texto,
      ...(cual === RESULTADO_NO_DEVOLVIO ? { clienteNoDevolvio: true } : {}),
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
// `marca`: 'DIFERENCIA' o 'NO_DEVOLVIO' deja solo esas (`soloDiferencia`, lo mismo que 'DIFERENCIA').
export function historialDeAlmacen(recibos, ordenes, { desde = '', hasta = '9999-12-31', tecnico = '', busqueda = '', soloDiferencia = false, marca = soloDiferencia ? RESULTADO_DIFERENCIA : '' } = {}) {
  const porId = new Map((ordenes || []).map((o) => [String(o.id), o]));
  const filas = Object.entries(recibos || {})
    .filter(([, recibo]) => Number(recibo?.en) > 0)
    .map(([id, recibo]) => {
      const orden = porId.get(id) || null;
      return { id, recibo, orden, dia: diaDe(Number(recibo.en)), codigo: recibo.codigo || orden?.codigo || 'S/C', tecnico: recibo.tecnico || orden?.tecnico || 'Sin técnico', nombre: orden?.nombre || '', tipoEquipo: recibo.tipoEquipo || tipoPorRecibir(orden) };
    })
    .filter((f) => f.dia >= desde && f.dia <= hasta && (!tecnico || f.tecnico === tecnico) && (marca !== RESULTADO_DIFERENCIA || f.recibo.diferencia) && (marca !== RESULTADO_NO_DEVOLVIO || clienteNoDevolvio(f.recibo)) && coincideConBusqueda([f.codigo, f.nombre, f.tecnico, f.orden?.cedula, f.tipoEquipo], busqueda))
    .sort((a, b) => Number(b.recibo.en) - Number(a.recibo.en));
  const dias = [...new Set(filas.map((f) => f.dia))].map((dia) => ({ dia, filas: filas.filter((f) => f.dia === dia) }));
  return { filas, dias, diferencias: filas.filter((f) => f.recibo.diferencia).length, noDevueltos: filas.filter((f) => clienteNoDevolvio(f.recibo)).length };
}
