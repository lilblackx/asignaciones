// Tipos de visita que el técnico puede registrar al pre-finalizar una orden.
//
// - Conector externo / interno: visita para cambiar un conector. Generan un cobro al cliente
//   (se calcula al finalizar con la tasa del momento) y el externo pide NAP y puerto. El técnico
//   indica CUÁNTOS conectores usó de cada color: el externo es siempre verde (al menos 1) y puede añadir
//   conectores internos azules (opcional); el interno, verdes y/o azules (al menos 1 en total). Se guarda
//   en `conectoresUsados: { verde, azul }` (en el externo, el azul es el interno); las
//   visitas anteriores solo tienen el color (`conectorExterno` / `conectorInterno`) y cuentan como 1.
// - Recableado: se registran el metraje inicial y final del cable (`metrajeInicial`, `metrajeFinal`; la app calcula el total en
//   `metrosCable`, ver utils/metraje) y, opcionalmente, los
//   conectores colocados: un conector externo (solo verde) y/o uno interno (verde o azul).
//   No genera cobro.
// - Cambio de equipo: el técnico indica el serial del equipo nuevo (obligatorio). Se guarda en
//   `serialEquipo`, junto con el tipo del equipo nuevo (MRTV, MTV, MR o SM; obligatorio) en `tipoEquipoNuevo`.
// - Configuración de VLAN: el técnico indica el número de VLAN configurada (1 a 4094; obligatorio). Se guarda en `vlanVisita`.
// - Reconexión: el técnico indica el serial del equipo (obligatorio, el mismo formato y verificación que el del cambio de equipo). Se guarda en `serialEquipo`; no lleva tipo de equipo,
//   ni genera cobro ni envío al inventario. La NAP y el puerto son opcionales.
// - Mudanza externa: pide lo mismo que el recableado (NAP y puerto, metraje y conectores); en vez del metraje se puede marcar "Drop existente". No genera cobro.
// - Drop atenuado, tensado de drop, configuración de router, fuente averiada, mudanza interna y retiro de equipos: solo se registra el tipo de visita,
//   sin datos extra.

import { esValidacionNap } from './validacionNap.js';
import { esInstalacion, parseSerial, parseVlan } from './instalacion.js';
import { napSinDato, separarNapPuerto, unirNapPuerto } from './napPuerto.js';
import { textoMarcas } from './metraje.js';
import { TIPOS_DE_EQUIPO } from '../constants.js';

export const TIPO_CONECTOR_EXTERNO = 'CONECTOR_EXTERNO';
export const TIPO_CONECTOR_INTERNO = 'CONECTOR_INTERNO';
export const TIPO_RECABLEADO = 'RECABLEADO';
export const TIPO_CAMBIO_EQUIPO = 'CAMBIO_EQUIPO';
export const TIPO_DROP_ATENUADO = 'DROP_ATENUADO';
export const TIPO_TENSADO_DROP = 'TENSADO_DROP';
export const TIPO_CONFIG_ROUTER = 'CONFIG_ROUTER';
export const TIPO_FUENTE_AVERIADA = 'FUENTE_AVERIADA';
export const TIPO_MUDANZA_INTERNA = 'MUDANZA_INTERNA';
export const TIPO_MUDANZA_EXTERNA = 'MUDANZA_EXTERNA';
export const TIPO_CONFIG_VLAN = 'CONFIG_VLAN';
export const TIPO_RECONEXION = 'RECONEXION';
// Visitas combinadas con cambio de equipo: la orden lleva un solo tipo de visita, así que el técnico elige la combinación en el mismo desplegable. Hacen lo de su visita de base
// (metros y conectores, el cobro del conector, el serial de la reconexión) y además piden el tipo y el serial del equipo nuevo, obligatorios. Ver tipoBase.
export const TIPO_RECABLEADO_CAMBIO_EQUIPO = 'RECABLEADO_CAMBIO_EQUIPO';
export const TIPO_RECONEXION_CAMBIO_EQUIPO = 'RECONEXION_CAMBIO_EQUIPO';
export const TIPO_CONECTOR_INTERNO_CAMBIO_EQUIPO = 'CONECTOR_INTERNO_CAMBIO_EQUIPO';

// combinación -> su visita de base
const COMBINADOS = {
  [TIPO_RECABLEADO_CAMBIO_EQUIPO]: TIPO_RECABLEADO,
  [TIPO_RECONEXION_CAMBIO_EQUIPO]: TIPO_RECONEXION,
  [TIPO_CONECTOR_INTERNO_CAMBIO_EQUIPO]: TIPO_CONECTOR_INTERNO,
};
// La visita de base de un tipo: la misma si no es una combinación ("RECABLEADO_CAMBIO_EQUIPO" -> "RECABLEADO").
export const tipoBase = (tipoVisita) => COMBINADOS[tipoVisita] || tipoVisita;
export const esCombinadoConCambio = (tipoVisita) => Object.hasOwn(COMBINADOS, tipoVisita);
export const esRecableado = (tipoVisita) => tipoBase(tipoVisita) === TIPO_RECABLEADO;
export const TIPO_RETIRO_EQUIPOS = 'RETIRO_EQUIPOS';
// Visitas en las que se tiende cable: el recableado (y su combinación) y la mudanza externa. Piden lo mismo (NAP y puerto, metraje inicial y final y, si los hubo, conectores) y gastan material del
// inventario. Para el PAGO y la consulta del cobro cuenta solo `esRecableado`: la mudanza externa no se paga como recableado.
export const llevaCable = (tipoVisita) => esRecableado(tipoVisita) || tipoVisita === TIPO_MUDANZA_EXTERNA;
// Mudanza externa reusando el drop que ya estaba (como el "metraje existente" de una instalación): no se piden metros ni se descuenta cable; los conectores sí. Se guarda con `metrosCable: 0` y sin marcas
// (un metraje escrito nunca da 0, ver utils/metraje).
export const TEXTO_DROP_EXISTENTE = 'Drop existente';
export const esDropExistente = (t) => t?.tipoVisita === TIPO_MUDANZA_EXTERNA && t.metrosCable === 0;
// El nombre con que se presentan esos datos.
export const nombreDatosCable = (tipoVisita) => (tipoVisita === TIPO_MUDANZA_EXTERNA ? 'Mudanza externa' : 'Recableado');

export const ETIQUETA_TIPO_VISITA = {
  [TIPO_CONECTOR_EXTERNO]: 'Conector externo',
  [TIPO_CONECTOR_INTERNO]: 'Conector interno',
  [TIPO_RECABLEADO]: 'Recableado',
  [TIPO_CAMBIO_EQUIPO]: 'Cambio de equipo',
  [TIPO_DROP_ATENUADO]: 'Drop atenuado',
  [TIPO_TENSADO_DROP]: 'Tensado de drop',
  [TIPO_CONFIG_ROUTER]: 'Configuración de router',
  [TIPO_FUENTE_AVERIADA]: 'Fuente averiada',
  [TIPO_MUDANZA_INTERNA]: 'Mudanza interna',
  [TIPO_MUDANZA_EXTERNA]: 'Mudanza externa',
  [TIPO_CONFIG_VLAN]: 'Configuración de VLAN',
  [TIPO_RECONEXION]: 'Reconexión',
  [TIPO_RECABLEADO_CAMBIO_EQUIPO]: 'Recableado + cambio de equipo',
  [TIPO_RECONEXION_CAMBIO_EQUIPO]: 'Reconexión + cambio de equipo',
  [TIPO_CONECTOR_INTERNO_CAMBIO_EQUIPO]: 'Conector interno + cambio de equipo',
  [TIPO_RETIRO_EQUIPOS]: 'Retiro de equipos',
};

export const TIPOS_VISITA = [
  { value: '', label: 'Ninguno' },
  { value: TIPO_CONECTOR_EXTERNO, label: ETIQUETA_TIPO_VISITA[TIPO_CONECTOR_EXTERNO] },
  { value: TIPO_CONECTOR_INTERNO, label: ETIQUETA_TIPO_VISITA[TIPO_CONECTOR_INTERNO] },
  { value: TIPO_RECABLEADO, label: ETIQUETA_TIPO_VISITA[TIPO_RECABLEADO] },
  { value: TIPO_CAMBIO_EQUIPO, label: ETIQUETA_TIPO_VISITA[TIPO_CAMBIO_EQUIPO] },
  { value: TIPO_DROP_ATENUADO, label: ETIQUETA_TIPO_VISITA[TIPO_DROP_ATENUADO] },
  { value: TIPO_TENSADO_DROP, label: ETIQUETA_TIPO_VISITA[TIPO_TENSADO_DROP] },
  { value: TIPO_CONFIG_ROUTER, label: ETIQUETA_TIPO_VISITA[TIPO_CONFIG_ROUTER] },
  { value: TIPO_FUENTE_AVERIADA, label: ETIQUETA_TIPO_VISITA[TIPO_FUENTE_AVERIADA] },
  { value: TIPO_MUDANZA_INTERNA, label: ETIQUETA_TIPO_VISITA[TIPO_MUDANZA_INTERNA] },
  { value: TIPO_MUDANZA_EXTERNA, label: ETIQUETA_TIPO_VISITA[TIPO_MUDANZA_EXTERNA] },
  { value: TIPO_CONFIG_VLAN, label: ETIQUETA_TIPO_VISITA[TIPO_CONFIG_VLAN] },
  { value: TIPO_RECONEXION, label: ETIQUETA_TIPO_VISITA[TIPO_RECONEXION] },
  { value: TIPO_RECABLEADO_CAMBIO_EQUIPO, label: ETIQUETA_TIPO_VISITA[TIPO_RECABLEADO_CAMBIO_EQUIPO] },
  { value: TIPO_RECONEXION_CAMBIO_EQUIPO, label: ETIQUETA_TIPO_VISITA[TIPO_RECONEXION_CAMBIO_EQUIPO] },
  { value: TIPO_CONECTOR_INTERNO_CAMBIO_EQUIPO, label: ETIQUETA_TIPO_VISITA[TIPO_CONECTOR_INTERNO_CAMBIO_EQUIPO] },
  { value: TIPO_RETIRO_EQUIPOS, label: ETIQUETA_TIPO_VISITA[TIPO_RETIRO_EQUIPOS] },
];

// El tipo de visita es obligatorio al pre-finalizar cualquier orden que no sea una instalación (que no lo lleva): el técnico escoge uno de los tipos, sin opción "Ninguno".
// '' si está bien; si no, el mensaje.
export const errorTipoVisita = (tipoTrabajo, tipoVisita) => (
  esInstalacion(tipoTrabajo) || esValidacionNap(tipoTrabajo) || TIPOS_VISITA.some((t) => t.value && t.value === tipoVisita) ? '' : 'Elige el tipo de visita.'
);

// Solo estas visitas piden la NAP y el puerto, en dos campos y obligatorios (con el conector externo, el drop atenuado y el recableado se llega a la caja del cliente); en el resto
// de visitas (conector interno, cambio de equipo, configuración de router, fuente averiada) no se piden y la orden conserva la NAP que ya traía. Las instalaciones los piden aparte.
export const pideNapPuertoVisita = (tipoVisita) => tipoVisita === TIPO_CONECTOR_EXTERNO || tipoVisita === TIPO_DROP_ATENUADO || llevaCable(tipoVisita);

// '' si la visita no los pide o `nap` (el texto de la orden, "NAP 08 - Puerto 3") trae una NAP real y el puerto; si no, el mensaje.
export function errorNapPuertoVisita(tipoVisita, nap) {
  if (!pideNapPuertoVisita(tipoVisita)) return '';
  const { nap: caja, puerto } = separarNapPuerto(nap);
  return napSinDato(caja) || !puerto ? 'Indica la NAP y el puerto.' : '';
}

// La reconexión (sola o con cambio de equipo) muestra la NAP y el puerto sin exigirlos: a veces se reconecta sin tocar la caja.
export const napPuertoOpcional = (tipoVisita) => esReconexion(tipoVisita);

// Lo que queda en `nap` cuando son opcionales. Sin tocar los campos, o con los dos vacíos, la orden conserva `anterior` tal cual. Se puede escribir solo la NAP,
// pero no un puerto sin NAP. { valor } | { error }
export function parseNapPuertoOpcional(nap, puerto, anterior = '') {
  const caja = String(nap || '').trim();
  const numero = String(puerto || '').trim();
  const previo = separarNapPuerto(anterior);
  const sinCambios = caja === (napSinDato(previo.nap) ? '' : previo.nap) && numero === previo.puerto;
  if (sinCambios || (napSinDato(caja) && !numero)) return { valor: anterior || '' };
  if (napSinDato(caja)) return { error: 'Escribe la NAP de ese puerto o borra el puerto.' };
  return { valor: numero ? unirNapPuerto(caja, numero) : caja };
}

// Las opciones que ve el técnico al pre-finalizar: los tipos, sin "Ninguno" (la oficina sí puede dejar uno sin tipo al corregir una orden vieja).
export const TIPOS_VISITA_OBLIGATORIO = TIPOS_VISITA.filter((t) => t.value);

// --- Cambio de equipo ---------------------------------------------------------------------

// Pide el equipo nuevo (tipo y serial): el cambio de equipo y todas sus combinaciones.
export const esCambioEquipo = (tipoVisita) => tipoVisita === TIPO_CAMBIO_EQUIPO || esCombinadoConCambio(tipoVisita);
export const esReconexion = (tipoVisita) => tipoBase(tipoVisita) === TIPO_RECONEXION;
// ¿El equipo de esta orden es de una reconexión? Por la visita (Reconexión, sola o con cambio de equipo) o por el tipo de trabajo RECONEXIÓN. Lleva la marca "Reconexión" al
// inventario del almacén y en el panel de Almacén.
export const ETIQUETA_RECONEXION = 'Reconexión';
export const esEquipoDeReconexion = (o) => esReconexion(o?.tipoVisita) || String(o?.tipoTrabajo || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase() === 'RECONEXION';
// Piden el serial del equipo: el cambio de equipo (el del equipo nuevo) y la reconexión (el del equipo del cliente).
export const pideSerialEquipo = (tipoVisita) => esCambioEquipo(tipoVisita) || esReconexion(tipoVisita);

// Serial del equipo (el nuevo en un cambio de equipo, el del cliente en una reconexión): mismo formato que el de la ONU de una instalación, y obligatorio.
// { valor } | { error }
export function parseSerialEquipo(raw, tipoVisita = TIPO_CAMBIO_EQUIPO) {
  const serial = parseSerial(raw);
  if (serial.error) return serial;
  if (!serial.valor) return { error: esReconexion(tipoVisita) && !esCambioEquipo(tipoVisita) ? 'Escribe el serial del equipo.' : 'Escribe el serial del equipo nuevo.' };
  return serial;
}

// Tipo del equipo nuevo (MRTV, MTV, MR o SM, los mismos de las instalaciones): obligatorio en un cambio de equipo.
// '' si no hace falta o está bien; si no, el mensaje. `exigir` false: una orden vieja que se arregló sin el tipo no obliga a ponerlo al editarla.
export const errorTipoEquipoNuevo = (tipoVisita, tipo, exigir = true) => (
  exigir && esCambioEquipo(tipoVisita) && !TIPOS_DE_EQUIPO.includes(tipo) ? 'Elige el tipo del equipo nuevo.' : ''
);

// Serial y tipo del equipo tal como se guardan en la orden: el serial en un cambio de equipo o una reconexión, y el tipo solo en el cambio de equipo; en cualquier otro tipo quedan
// vacíos ('' y no omitir el campo es lo que permite borrar uno anterior).
export const datosSerialEquipo = (tipoVisita, serial, tipoEquipo = '') => ({
  serialEquipo: pideSerialEquipo(tipoVisita) ? (parseSerial(serial).valor ?? '') : '',
  tipoEquipoNuevo: esCambioEquipo(tipoVisita) && TIPOS_DE_EQUIPO.includes(tipoEquipo) ? tipoEquipo : '',
});

// --- Configuración de VLAN ----------------------------------------------------------------

export const esConfigVlan = (tipoVisita) => tipoVisita === TIPO_CONFIG_VLAN;

// Número de VLAN configurada (de 1 a 4094, el mismo de las instalaciones): obligatorio en una visita de configuración de VLAN.
// { valor } | { error }
export function parseVlanVisita(raw) {
  const vlan = parseVlan(raw);
  if (vlan.error) return vlan;
  if (!vlan.valor) return { error: 'Escribe la VLAN que configuraste.' };
  return vlan;
}

// '' si no hace falta o está bien; si no, el mensaje.
export const errorVlanVisita = (tipoVisita, vlan) => (esConfigVlan(tipoVisita) ? parseVlanVisita(vlan).error || '' : '');

// VLAN de la visita tal como se guarda en la orden (`vlanVisita`, texto): solo en una configuración de VLAN; en cualquier otro
// tipo queda vacía ('' y no omitir el campo es lo que permite borrar una anterior).
export const datosVlanVisita = (tipoVisita, vlan) => ({
  vlanVisita: esConfigVlan(tipoVisita) ? (parseVlan(vlan).valor ?? '') : '',
});

export const esVisitaConector = (tipoVisita) => tipoVisita === TIPO_CONECTOR_EXTERNO || tipoBase(tipoVisita) === TIPO_CONECTOR_INTERNO;

// Solo las visitas de conector generan cobro; el recableado no.
export const generaCobro = (tipoVisita) => esVisitaConector(tipoVisita);

// Tipos de visita en los que el técnico registra conectores (recableado o visita de conector).
export const llevaConectores = (tipoVisita) => llevaCable(tipoVisita) || esVisitaConector(tipoVisita);

// ¿Cuándo ve el técnico el aviso de cobro? Con conector interno, apenas pre-finaliza (el cobro se
// le informa al cliente en el momento); en las demás visitas con cobro, hasta que se finaliza la orden.
export const avisaCobroAlPreFinalizar = (tipoVisita) => tipoBase(tipoVisita) === TIPO_CONECTOR_INTERNO;

export const etiquetaTipoVisita = (tipoVisita) => ETIQUETA_TIPO_VISITA[tipoVisita] || tipoVisita || '';

// --- Recableado ---------------------------------------------------------------------------

export const COLOR_VERDE = 'VERDE';
export const COLOR_AZUL = 'AZUL';
export const ETIQUETA_COLOR = { [COLOR_VERDE]: 'Verde', [COLOR_AZUL]: 'Azul' };

// Colores que se pueden elegir según el conector: el externo solo es verde.
export const COLORES_CONECTOR_EXTERNO = [COLOR_VERDE];
export const COLORES_CONECTOR_INTERNO = [COLOR_VERDE, COLOR_AZUL];

export const METROS_MAX = 9999;

// Texto escrito por el técnico -> metros enteros. Obligatorio en un recableado.
export function parseMetros(raw) {
  const txt = String(raw ?? '').trim();
  if (txt === '') return { error: 'Indica los metros de cable que usaste.' };
  if (!/^\d{1,4}$/.test(txt)) return { error: 'Escribe los metros como un número entero. Ejemplo: 35' };
  const valor = parseInt(txt, 10);
  if (valor < 1) return { error: 'Los metros de cable deben ser mayores a 0.' };
  return { valor };
}

// Deja solo un color permitido para ese conector ('' si no hay o no es válido).
export const colorConectorExterno = (color) => (COLORES_CONECTOR_EXTERNO.includes(color) ? color : '');
export const colorConectorInterno = (color) => (COLORES_CONECTOR_INTERNO.includes(color) ? color : '');

// --- Cantidad de conectores de una visita de conector ---------------------------------------

// Tope por color: evita un error de dedo (un "20" por un "2").
export const MAX_CONECTORES_POR_COLOR = 10;

const entero = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);

// Conectores de una visita de conector por color: { verde, azul }. Si la visita guardó las cantidades se usan
// esas; las visitas anteriores solo tienen el color y cuentan como 1 conector de ese color. En cualquier otro
// tipo de visita no aplica ({ verde: 0, azul: 0 }); en el externo, el azul es un conector interno opcional.
export function cantidadesConector(t) {
  const externo = tipoBase(t?.tipoVisita) === TIPO_CONECTOR_EXTERNO;
  if (!externo && tipoBase(t?.tipoVisita) !== TIPO_CONECTOR_INTERNO) return { verde: 0, azul: 0 };
  const c = t.conectoresUsados;
  if (c && typeof c === 'object') return { verde: entero(c.verde), azul: entero(c.azul) };
  const color = externo ? colorConectorExterno(t.conectorExterno) : colorConectorInterno(t.conectorInterno);
  return { verde: color === COLOR_VERDE ? 1 : 0, azul: color === COLOR_AZUL ? 1 : 0 };
}

// "2 verdes, 1 azul" ('' si no hay ninguno).
export function textoCantidades({ verde = 0, azul = 0 } = {}) {
  return [
    verde > 0 && `${verde} verde${verde === 1 ? '' : 's'}`,
    azul > 0 && `${azul} azul${azul === 1 ? '' : 'es'}`,
  ].filter(Boolean).join(', ');
}

// Cantidades escritas por el técnico (texto) -> { valor: { verde, azul } } o { error, campo }.
// Un campo vacío cuenta como 0. Externo: verdes, al menos 1 (azules internos opcionales). Interno: verdes y/o azules, al menos 1 en total.
export function parseCantidadesConector(tipoVisita, { verde, azul } = {}) {
  const leer = (raw, nombre) => {
    const txt = String(raw ?? '').trim();
    if (txt === '') return { valor: 0 };
    if (!/^\d{1,2}$/.test(txt)) return { error: `Escribe la cantidad de conectores ${nombre} como un número entero. Ejemplo: 2` };
    const n = parseInt(txt, 10);
    if (n > MAX_CONECTORES_POR_COLOR) return { error: `Máximo ${MAX_CONECTORES_POR_COLOR} conectores ${nombre}.` };
    return { valor: n };
  };
  if (!esVisitaConector(tipoVisita)) return { valor: null };
  const v = leer(verde, 'verdes');
  if (v.error) return { error: v.error, campo: 'verde' };
  const a = leer(azul, 'azules');
  if (a.error) return { error: a.error, campo: 'azul' };
  if (tipoBase(tipoVisita) === TIPO_CONECTOR_EXTERNO) {
    if (v.valor < 1) return { error: 'Indica cuántos conectores verdes usaste.', campo: 'verde' };
    return { valor: { verde: v.valor, azul: a.valor } };
  }
  if (v.valor + a.valor < 1) return { error: 'Indica cuántos conectores usaste: verdes, azules o ambos.', campo: 'verde' };
  return { valor: { verde: v.valor, azul: a.valor } };
}

// Mensaje de error de las cantidades ya numéricas (la segunda comprobación al guardar), o '' si están bien.
export const errorCantidadesConector = (tipoVisita, conectores) =>
  parseCantidadesConector(tipoVisita, { verde: String(conectores?.verde ?? ''), azul: String(conectores?.azul ?? '') }).error || '';

// Datos de metros y conectores tal como se guardan en la orden:
//   - Recableado y mudanza externa: metros y los conectores que se hayan marcado (opcionales).
//   - Visita de conector: las cantidades por color (`conectoresUsados`) y, por compatibilidad, el color si solo se
//     usó uno (el externo siempre es verde).
//   - Cualquier otro tipo: todo queda vacío.
// `null`/'' (y no omitir el campo) es lo que permite borrar un valor anterior.
export function datosConectores(tipoVisita, { metros, metrajeInicial, metrajeFinal, conectorExterno, conectorInterno, conectores } = {}) {
  const vacios = { metrosCable: null, metrajeInicial: null, metrajeFinal: null, conectorExterno: '', conectorInterno: '', conectoresUsados: null };
  if (llevaCable(tipoVisita)) {
    return { ...vacios, metrosCable: metros ?? null, metrajeInicial: metrajeInicial ?? null, metrajeFinal: metrajeFinal ?? null, conectorExterno: colorConectorExterno(conectorExterno), conectorInterno: colorConectorInterno(conectorInterno) };
  }
  if (tipoBase(tipoVisita) === TIPO_CONECTOR_EXTERNO) {
    const azul = entero(conectores?.azul);
    return { ...vacios, conectorExterno: COLOR_VERDE, conectorInterno: azul > 0 ? COLOR_AZUL : '', conectoresUsados: { verde: entero(conectores?.verde), azul } };
  }
  if (tipoBase(tipoVisita) === TIPO_CONECTOR_INTERNO) {
    const verde = entero(conectores?.verde);
    const azul = entero(conectores?.azul);
    const unSoloColor = verde > 0 && azul === 0 ? COLOR_VERDE : azul > 0 && verde === 0 ? COLOR_AZUL : '';
    return { ...vacios, conectorInterno: unSoloColor, conectoresUsados: { verde, azul } };
  }
  return vacios;
}

// Conectores de una visita de conector, para el historial: "Conectores: 2 verdes, 1 azul". Una visita anterior,
// que solo guardó el color, dice "Conector azul". '' si no hay.
export function textoConectorVisita(t) {
  if (!esVisitaConector(t?.tipoVisita)) return '';
  if (t.conectoresUsados && typeof t.conectoresUsados === 'object') {
    const { verde, azul } = cantidadesConector(t);
    if (tipoBase(t.tipoVisita) === TIPO_CONECTOR_EXTERNO && azul > 0) {
      return `Conectores: ${verde} externo${verde === 1 ? '' : 's'} verde${verde === 1 ? '' : 's'}, ${azul} interno${azul === 1 ? '' : 's'} azul${azul === 1 ? '' : 'es'}`;
    }
    const texto = textoCantidades(cantidadesConector(t));
    return texto ? `Conectores: ${texto}` : '';
  }
  const color = tipoBase(t.tipoVisita) === TIPO_CONECTOR_EXTERNO ? t.conectorExterno : t.conectorInterno;
  return ETIQUETA_COLOR[color] ? `Conector ${ETIQUETA_COLOR[color].toLowerCase()}` : '';
}

// El conector de una visita de conector, por separado del cobro de la visita: su tipo ('Externo' o 'Interno'), su
// color si fue uno solo (la etiqueta del color va vacía si no se registró) y las cantidades por color.
// null si la orden no es una visita de conector.
export function conectorDeVisita(t) {
  const externo = tipoBase(t?.tipoVisita) === TIPO_CONECTOR_EXTERNO;
  if (!externo && tipoBase(t?.tipoVisita) !== TIPO_CONECTOR_INTERNO) return null;
  const color = externo ? colorConectorExterno(t.conectorExterno) : colorConectorInterno(t.conectorInterno);
  return { tipo: externo ? 'Externo' : 'Interno', color, etiquetaColor: ETIQUETA_COLOR[color] || '', cantidades: cantidadesConector(t) };
}

export const tieneDatosRecableado = (t) => Boolean(t) && (t.metrosCable != null || Boolean(t.conectorExterno) || Boolean(t.conectorInterno));

// Partes legibles del recableado de una orden, en el orden en que se muestran:
//   ['35 m de cable', 'Conector externo: Verde', 'Conector interno: Azul']
export function partesRecableado(t) {
  if (!t) return [];
  const partes = [];
  if (esDropExistente(t)) partes.push(TEXTO_DROP_EXISTENTE);
  else if (t.metrosCable != null) partes.push(`${t.metrosCable} m de cable${textoMarcas(t) ? ` (${textoMarcas(t)})` : ''}`);
  if (t.conectorExterno) partes.push(`Conector externo: ${ETIQUETA_COLOR[t.conectorExterno] || t.conectorExterno}`);
  if (t.conectorInterno) partes.push(`Conector interno: ${ETIQUETA_COLOR[t.conectorInterno] || t.conectorInterno}`);
  return partes;
}
