// Caja: el efectivo que el cliente le dio al técnico tiene que entregarse en la oficina antes de que la orden se pueda aprobar en Revisión. Vale para todo pago con alguna parte en efectivo (la parte en
// efectivo de un pago mixto también), lo registre el técnico o la oficina por él. La persona de Caja (rol CAJA, o el ADMIN) anota cuánto recibió, en un documento aparte por orden
// (`cajaRecibos`, id = id de la orden); si no coincide con lo registrado, escribe el motivo y la orden pasa a Revisión marcada con la diferencia. El pago del cliente no cambia.
// Funciones puras: las usan la pantalla de Caja, Revisión y las pruebas.
import { partesDePago, MONEDA_BS, MONEDA_USD } from './pagoCliente.js';
import { pagoClienteDe, TIPO_PAGO } from './pagoEnOrden.js';
import { montoDelCampo } from './montoCalculadora.js';
import { formatoMontoBs, parseMontoBs, textoMonto } from './cobro.js';
import { diaDe } from './totalesMes.js';
import { CAJA_ACTIVA } from '../constants.js';

// Desde qué día (Caracas) pasa por Caja el efectivo: los pagos registrados desde entonces. Debe ser el día en que se publica el módulo: con una fecha anterior, las órdenes en efectivo que ya
// estaban esperando en Revisión quedarían frenadas. Para probar con otra fecha en local: VITE_CAJA_DESDE=AAAA-MM-DD en .env.development.local.
export const FECHA_INICIO_CAJA = import.meta.env?.VITE_CAJA_DESDE ?? '2026-12-02';
// Lo recibido se ve de los últimos DIAS_DE_CAJA días. Lo pendiente se ve siempre, tenga la antigüedad que tenga (ver ventanaDeCaja y la marca).
export const DIAS_DE_CAJA = 60;
// La marca (config/caja, `desde`) puede quedarse hasta estos días atrás de la ventana normal sin volver a guardarla: así no se vuelve a leer todo cada día.
export const HOLGURA_DE_LA_MARCA_DIAS = 7;
const DIA_MS = 86400000;
const inicioDelDia = (iso) => Date.parse(`${iso}T00:00:00-04:00`);
export const inicioDeCaja = (desde = FECHA_INICIO_CAJA) => inicioDelDia(desde) || 0;
export const MAX_MOTIVO_CAJA = 300;

const redondear = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Lo que se pagó en efectivo, por moneda: { USD, BS }, o null si el pago no tiene efectivo. `pago`: el resumen `pagoCliente` o el documento de pagosOrdenes.
export function efectivoDe(pago) {
  const totales = { [MONEDA_USD]: 0, [MONEDA_BS]: 0 };
  for (const parte of partesDePago(pago)) {
    if (parte?.forma === 'Efectivo' && parte.moneda in totales) totales[parte.moneda] = redondear(totales[parte.moneda] + (Number(parte.monto) || 0));
  }
  return totales[MONEDA_USD] > 0 || totales[MONEDA_BS] > 0 ? totales : null;
}

// ¿Este pago (el documento o su resumen) pasa por Caja? Con el módulo encendido, con efectivo y registrado desde que existe. `activa` se cambia solo en las pruebas.
export function pasaPorCaja(pago, { desde = FECHA_INICIO_CAJA, activa = CAJA_ACTIVA } = {}) {
  if (!activa) return false;
  const registrado = Number(pago?.registradoEn) || 0;
  return Boolean(efectivoDe(pago)) && registrado > 0 && diaDe(registrado) >= desde;
}

// "10 $ + 1.500 Bs"; "0" si no hay nada.
export function textoEfectivo(montos) {
  const partes = [montos?.[MONEDA_USD] > 0 && textoMonto(formatoMontoBs(montos[MONEDA_USD]), MONEDA_USD), montos?.[MONEDA_BS] > 0 && textoMonto(formatoMontoBs(montos[MONEDA_BS]), MONEDA_BS)].filter(Boolean);
  return partes.join(' + ') || '0';
}

const igual = (a, b) => redondear(a?.[MONEDA_USD]) === redondear(b?.[MONEDA_USD]) && redondear(a?.[MONEDA_BS]) === redondear(b?.[MONEDA_BS]);
export const esperadoDelRecibo = (r) => ({ [MONEDA_USD]: Number(r?.esperadoUsd) || 0, [MONEDA_BS]: Number(r?.esperadoBs) || 0 });
export const recibidoDelRecibo = (r) => ({ [MONEDA_USD]: Number(r?.recibidoUsd) || 0, [MONEDA_BS]: Number(r?.recibidoBs) || 0 });

// ¿La recepción sigue valiendo para este pago? Sí, si se anotó sobre el mismo efectivo, o si es posterior al último cambio que se conoce del pago (la copia de una orden archivada puede ser más vieja que el
// pago que vio Caja). Si la oficina corrige el pago después y cambia el efectivo, Caja tiene que recibirlo otra vez.
export function recepcionVigente(recibo, pago) {
  const efectivo = efectivoDe(pago);
  if (!recibo || !efectivo) return false;
  if (igual(esperadoDelRecibo(recibo), efectivo)) return true;
  return Number(recibo.en) >= (Number(pago?.corregidoEn) || Number(pago?.registradoEn) || Infinity);
}

// 'PENDIENTE' (falta recibir), 'RECIBIDO' o '' (no pasa por Caja).
export function estadoDeCaja(pago, recibo, opciones) {
  if (!pasaPorCaja(pago, opciones)) return '';
  return recepcionVigente(recibo, pago) ? 'RECIBIDO' : 'PENDIENTE';
}

const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// "5:18 a. m." en hora de Caracas.
export const horaDeCaja = (ms) => new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', hour: 'numeric', minute: '2-digit', hour12: true }).format(Number(ms) || 0);

// Los periodos del historial. El último es todo lo que la pantalla tiene leído (DIAS_DE_CAJA días).
export const PERIODOS_DE_HISTORIAL = [['HOY', 'Hoy'], ['7_DIAS', '7 días'], ['MES', 'Este mes'], ['TODO', `${DIAS_DE_CAJA} días`]];
// El primer día ("AAAA-MM-DD") de un periodo del historial. `hoy`: "AAAA-MM-DD".
export function desdeDelHistorial(periodo, hoy) {
  if (periodo === 'HOY') return hoy;
  if (periodo === 'MES') return `${hoy.slice(0, 8)}01`;
  // A mediodía, para que restar días no cambie de fecha.
  return diaDe(inicioDelDia(hoy) + DIA_MS / 2 - ((periodo === '7_DIAS' ? 7 : DIAS_DE_CAJA) - 1) * DIA_MS);
}
// "Hoy", "Ayer" o "viernes 27/11".
export function tituloDelDia(dia, hoy) {
  if (dia === hoy) return 'Hoy';
  if (dia === diaDe(inicioDelDia(hoy) - DIA_MS / 2)) return 'Ayer';
  const semana = new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', weekday: 'long' }).format(inicioDelDia(dia) + DIA_MS / 2);
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)} ${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
}

// El historial de lo recibido: cada recepción entre `desde` y `hasta` (días, incluidos), de la más nueva a la más vieja y agrupada por el día en que se recibió. Sale de las recepciones, no de los
// pagos: así está también la de un pago que ya no está entre los leídos (de él solo falta el nombre del cliente). `cambioDespues`: el pago se corrigió y hay que recibirlo otra vez.
// `recibos`: { id de la orden: recibo }; `pagos`: documentos de pagosOrdenes.
export function historialDeCaja(recibos, pagos, { desde = '', hasta = '9999-12-31', tecnico = '', busqueda = '', soloDiferencia = false } = {}) {
  const porOrden = new Map((pagos || []).map((p) => [String(p.ticketId), p]));
  const buscado = sinTildes(busqueda).trim();
  const filas = Object.entries(recibos || {})
    .filter(([, recibo]) => Number(recibo?.en) > 0)
    .map(([id, recibo]) => {
      const pago = porOrden.get(id) || null;
      return { id, recibo, pago, dia: diaDe(Number(recibo.en)), codigo: recibo.codigo || pago?.codigo || 'S/C', tecnico: recibo.tecnico || pago?.tecnico || 'Sin técnico', nombre: pago?.nombre || '', cambioDespues: Boolean(pago) && !recepcionVigente(recibo, pago) };
    })
    .filter((f) => f.dia >= desde && f.dia <= hasta && (!tecnico || f.tecnico === tecnico) && (!soloDiferencia || f.recibo.diferencia)
      && (!buscado || sinTildes([f.codigo, f.nombre, f.tecnico, f.pago?.cedula].filter(Boolean).join(' ')).includes(buscado)))
    .sort((a, b) => Number(b.recibo.en) - Number(a.recibo.en));
  const recibido = (f) => recibidoDelRecibo(f.recibo);
  const dias = [...new Set(filas.map((f) => f.dia))].map((dia) => {
    const delDia = filas.filter((f) => f.dia === dia);
    return { dia, filas: delDia, total: sumaEfectivo(delDia, recibido) };
  });
  return { filas, dias, total: sumaEfectivo(filas, recibido), diferencias: filas.filter((f) => f.recibo.diferencia).length };
}

// "hoy, 5:18 a. m.", "ayer, ..." o "27/11, ...", y los días que han pasado (0 = hoy). `hoy`: "AAAA-MM-DD".
export function antiguedadDeCaja(ms, hoy) {
  const momento = Number(ms) || 0;
  if (!momento) return { cuando: 'sin fecha', dias: 0 };
  const dia = diaDe(momento);
  const dias = Math.max(0, Math.round((inicioDelDia(hoy) - inicioDelDia(dia)) / DIA_MS) || 0);
  const hora = horaDeCaja(momento);
  return { cuando: `${dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : `${dia.slice(8, 10)}/${dia.slice(5, 7)}`}, ${hora}`, dias };
}

export const MENSAJE_PENDIENTE_CAJA = 'Pendiente por aprobación de caja';

// Lo que frena la aprobación en Revisión: '' si no le falta Caja. `orden` con su `pagoCliente`; `recibo`: el de esa orden, o null/undefined si no hay (o todavía no se ha leído).
export function motivoSinCaja(orden, recibo, opciones) {
  const pago = pagoClienteDe(orden);
  if (!pago || pago.tipo !== TIPO_PAGO.PAGO || estadoDeCaja(pago, recibo, opciones) !== 'PENDIENTE') return '';
  return `${MENSAJE_PENDIENTE_CAJA}: falta que Caja reciba ${textoEfectivo(efectivoDe(pago))} en efectivo.`;
}

// Un monto recibido puede ser 0 (no entregó nada en esa moneda). { valor } | { error }
function leerRecibido(texto) {
  const limpio = String(montoDelCampo(texto) ?? '').trim();
  if (limpio === '' || /^0+([.,]0+)?$/.test(limpio)) return { valor: 0 };
  const m = parseMontoBs(limpio);
  return m.error ? { error: m.error.replace('a cobrar', 'recibido') } : { valor: redondear(m.valor) };
}

// La recepción que se guarda. `pago`: el documento de pagosOrdenes; `escrito`: { usd, bs } como se escriben en el campo; `motivo` (obligatorio si no coincide); `previo`: la recepción anterior, si la hay.
// Devuelve { datos } o { error, campo }.
export function armarRecibo(pago, { usd = '', bs = '', motivo = '' } = {}, { por, ahora, previo = null }) {
  const esperado = efectivoDe(pago);
  if (!esperado) return { error: 'Este pago no tiene efectivo.', campo: 'usd' };
  const recibido = {};
  for (const [moneda, texto, campo] of [[MONEDA_USD, usd, 'usd'], [MONEDA_BS, bs, 'bs']]) {
    if (!(esperado[moneda] > 0)) { recibido[moneda] = 0; continue; }
    const r = leerRecibido(texto);
    if (r.error) return { error: r.error, campo };
    recibido[moneda] = r.valor;
  }
  const diferencia = !igual(esperado, recibido);
  const nota = String(motivo || '').replace(/\s+/g, ' ').trim();
  if (diferencia && !nota) return { error: 'El monto recibido es distinto: escribe por qué.', campo: 'motivo' };
  if (nota.length > MAX_MOTIVO_CAJA) return { error: `El motivo es demasiado largo (máximo ${MAX_MOTIVO_CAJA} caracteres).`, campo: 'motivo' };
  const detalle = `Recibido ${textoEfectivo(recibido)}${diferencia ? ` de ${textoEfectivo(esperado)}. Motivo: ${nota}` : ''}`;
  return {
    datos: {
      ticketId: String(pago.ticketId),
      codigo: String(pago.codigo || '').slice(0, 40),
      tecnico: String(pago.tecnico || '').slice(0, 100),
      esperadoUsd: esperado[MONEDA_USD],
      esperadoBs: esperado[MONEDA_BS],
      recibidoUsd: recibido[MONEDA_USD],
      recibidoBs: recibido[MONEDA_BS],
      diferencia,
      motivo: diferencia ? nota : '',
      por,
      en: ahora,
      historial: [...(previo?.historial || []), { en: ahora, por, detalle }].slice(-20),
    },
  };
}

// La lista de Caja: cada pago con efectivo con su recepción. `pagos`: documentos de pagosOrdenes; `recibos`: { id de la orden: recibo }.
export function filasDeCaja(pagos, recibos, opciones) {
  return (pagos || [])
    .filter((p) => pasaPorCaja(p, opciones))
    .map((p) => {
      const recibo = recibos?.[String(p.ticketId)] || null;
      return { id: String(p.ticketId), pago: p, recibo, estado: estadoDeCaja(p, recibo, opciones), efectivo: efectivoDe(p) };
    })
    .sort((a, b) => (Number(a.pago.registradoEn) || 0) - (Number(b.pago.registradoEn) || 0));
}

// Los pagos que Caja pide: sin los de una orden que se canceló (ver marcarCajaDeCancelada) cuyo efectivo nadie había recibido todavía. Si Caja ya lo recibió, se sigue viendo. `canceladas` y `recibos`: { id de la orden: documento }.
export const sinCanceladas = (pagos, canceladas, recibos) => (pagos || []).filter((p) => !canceladas?.[String(p.ticketId)] || recibos?.[String(p.ticketId)]);

// La pantalla no lee toda la historia: lee desde la `marca`, una fecha antes de la cual se comprobó que no queda ningún efectivo por recibir (sin marca, desde que existe el módulo).
// `hoy`: "AAAA-MM-DD". Devuelve { normal, desde }: `normal`, el principio de los últimos DIAS_DE_CAJA días; `desde`, desde dónde hay que leer.
export function ventanaDeCaja(hoy, marca, { inicio = inicioDeCaja() } = {}) {
  const normal = Math.max(inicio, inicioDelDia(hoy) - DIAS_DE_CAJA * DIA_MS);
  return { normal, desde: Math.max(inicio, Math.min(normal, Number(marca) > 0 ? Number(marca) : inicio)) };
}

// La marca que corresponde a lo leído: el día del efectivo pendiente más antiguo o, si ninguno es anterior a la ventana normal, el principio de esta. `filas`: TODO lo leído, sin filtrar.
export function marcaQueCorresponde(filas, { normal, inicio = inicioDeCaja() }) {
  const pendientes = (filas || []).filter((f) => f.estado === 'PENDIENTE').map((f) => inicioDelDia(diaDe(Number(f.pago.registradoEn))));
  return Math.max(inicio, Math.min(normal, ...pendientes));
}

// ¿Hay que guardarla? Sí la primera vez y siempre que tenga que retroceder; para adelantarla, solo cuando la ventana guardada ya sobra en más de HOLGURA_DE_LA_MARCA_DIAS.
export const debeGuardarMarca = (guardada, nueva) => !(Number(guardada) > 0) || nueva < guardada || nueva - guardada > HOLGURA_DE_LA_MARCA_DIAS * DIA_MS;

// Las filas agrupadas por técnico: [[nombre, filas]], con las filas en el orden en que llegan. `porAtraso` (lo que está por recibir): primero quien tiene el efectivo registrado hace más tiempo; sin él, por nombre.
export function seccionesDeCaja(filas, { porAtraso = false } = {}) {
  const porTecnico = new Map();
  for (const f of filas || []) {
    const nombre = f.pago.tecnico || 'Sin técnico';
    if (!porTecnico.has(nombre)) porTecnico.set(nombre, []);
    porTecnico.get(nombre).push(f);
  }
  const masViejo = (lista) => Math.min(...lista.map((f) => Number(f.pago.registradoEn) || Infinity));
  return [...porTecnico.entries()].sort(([a, listaA], [b, listaB]) => ((porAtraso && masViejo(listaA) - masViejo(listaB)) || a.localeCompare(b)));
}

export function sumaEfectivo(filas, montos = (f) => f.efectivo) {
  return (filas || []).reduce((t, f) => ({ [MONEDA_USD]: redondear(t[MONEDA_USD] + (montos(f)?.[MONEDA_USD] || 0)), [MONEDA_BS]: redondear(t[MONEDA_BS] + (montos(f)?.[MONEDA_BS] || 0)) }), { [MONEDA_USD]: 0, [MONEDA_BS]: 0 });
}
