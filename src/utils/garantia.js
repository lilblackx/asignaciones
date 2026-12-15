// Garantía de otro técnico: una orden que se hace de nuevo porque lo que hizo otro técnico falló (la garantía). La orden de la garantía lleva `garantiaDe` con la orden original: así, al
// revisarla, el administrador decide si le descuenta algo al técnico de la original (ver ajustes.js). Funciones puras (las usan los formularios de la orden, Revisión y las pruebas).
//   garantiaDe: { id, codigo, tecnico, cliente }    id es la clave de la orden original (claveOrden: la misma de revisionPagos y ordenesPagadas)
import { claveOrden, SIN_TECNICO } from './finanzas.js';
import { esCodigoSinNumero } from './correlativo.js';

export const esGarantia = (orden) => Boolean(orden?.garantiaDe?.id);

const sinTildes = (texto) => String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// El tipo de trabajo "GARANTIA" (la oficina vuelve a visitar a un cliente por algo que ya se hizo). No es la "garant\u00eda de otro t\u00e9cnico" de arriba.
export const esTipoGarantia = (tipoTrabajo) => sinTildes(tipoTrabajo).toUpperCase() === 'GARANTIA';

// Una orden de tipo GARANTIA lleva el c\u00f3digo de la orden original, no un n\u00famero nuevo del contador: si no, la oficina se lo cambiaba a mano y el n\u00famero autom\u00e1tico quedaba gastado sin ninguna orden.
// Estas son las \u00f3rdenes del cliente (por su c\u00e9dula) cuyo c\u00f3digo se puede reutilizar: con n\u00famero ya asignado, una por c\u00f3digo, la m\u00e1s reciente primero.
export function codigosParaGarantia(ordenes, cedula, limite = 5) {
  const ced = String(cedula || '').replace(/\D/g, '');
  if (ced.length < 5) return [];
  const vistos = new Set();
  return ordenes
    .filter((o) => String(o.cedula || '').replace(/\D/g, '') === ced && o.codigo && !esCodigoSinNumero(o.codigo) && !esTipoGarantia(o.tipoTrabajo))
    .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
    .filter((o) => { const c = String(o.codigo).toUpperCase(); if (vistos.has(c)) return false; vistos.add(c); return true; })
    .slice(0, limite)
    .map((o) => ({ codigo: String(o.codigo).toUpperCase(), tipoTrabajo: o.tipoTrabajo || '', estado: o.estado || '', tecnico: o.tecnico || '' }));
}

// El técnico de la orden original cuyo código se eligió o se escribió (exacto, sin importar mayúsculas). Las del mismo cliente (`cedula`) van primero y luego la más reciente; ignora garantías y órdenes sin técnico.
export function tecnicoDeOriginal(ordenes, codigo, cedula = '') {
  const cod = String(codigo || '').trim().toUpperCase();
  if (!cod || esCodigoSinNumero(cod)) return '';
  const ced = String(cedula || '').replace(/\D/g, '');
  const delCliente = (o) => ced.length > 0 && String(o.cedula || '').replace(/\D/g, '') === ced;
  const original = ordenes
    .filter((o) => String(o.codigo || '').trim().toUpperCase() === cod && !esTipoGarantia(o.tipoTrabajo) && o.tecnico && o.tecnico !== SIN_TECNICO)
    .sort((a, b) => Number(delCliente(b)) - Number(delCliente(a)) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))[0];
  return original ? original.tecnico : '';
}

// Al crear una GARANTIA del cliente con \u00f3rdenes anteriores el c\u00f3digo es obligatorio (el de la original). Sin \u00f3rdenes anteriores del cliente en la app, puede quedar vac\u00edo y toma un n\u00famero nuevo.
// En una garantía de otro técnico (`garantiaDe`, el valor del check) no se pide: es una orden nueva y toma un número nuevo.
export function errorCodigoGarantia(tipoTrabajo, codigo, candidatas, garantiaDe = null) {
  if (!llevaCodigoDeOriginal(tipoTrabajo, garantiaDe) || String(codigo || '').trim() || !candidatas.length) return '';
  return 'Una garant\u00eda lleva el c\u00f3digo de la orden original. Elige una de las \u00f3rdenes del cliente o escribe el c\u00f3digo.';
}

// Una orden con el check "Garantía de otro técnico" es una orden NUEVA para un técnico distinto: toma su propio número según su tipo de trabajo (AO, IO, VO...), no el de la original.
// Solo la orden de tipo GARANTIA que se queda con el mismo técnico (sin ese check) reutiliza el código de la original. `garantiaDe`: el valor del check (null si no está marcado; { id: '' } si
// está marcado pero aún sin original elegida: ya cuenta, para no pedir ni reutilizar el código de la original mientras se elige).
export const llevaCodigoDeOriginal = (tipoTrabajo, garantiaDe) => esTipoGarantia(tipoTrabajo) && !garantiaDe;

// El código escrito a mano al crear la orden, o '' para que tome el número automático de su tipo. En una garantía de otro técnico de tipo GARANTIA se descarta lo escrito: si no, el código de la
// original (que el formulario ofrece antes de marcar el check) pasaría a la orden nueva y gastaría su lugar.
export function codigoManualDeOrdenNueva(tipoTrabajo, codigo, garantiaDe) {
  if (esTipoGarantia(tipoTrabajo) && garantiaDe) return '';
  return String(codigo || '').trim();
}

const mismoTecnico = (a, b) => sinTildes(a) !== '' && sinTildes(a) === sinTildes(b);

// Lo que se guarda en la orden de la garantía para recordar cuál es la original.
export const datosGarantia = (original) => ({
  id: claveOrden(original),
  codigo: String(original.codigo || '').slice(0, 40),
  tecnico: String(original.tecnico || '').slice(0, 100),
  cliente: String(original.nombre || '').slice(0, 100),
});

// Errores al guardar una orden con el check "Garantía de otro técnico": sin original elegida, o con la original del mismo técnico (entonces no es de otro técnico).
// `ordenes` (opcional): con ellas se compara con el técnico ACTUAL de la original (si se le cambió el técnico después de elegirla, el guardado al elegir ya no vale).
export function errorGarantia(garantiaDe, { tecnico = '', ordenes = null } = {}) {
  if (!garantiaDe) return '';
  if (!garantiaDe.id) return 'Elige la orden original de la garantía.';
  const actual = ordenes ? ordenes.find((o) => claveOrden(o) === garantiaDe.id) : null;
  if (mismoTecnico(garantiaDe.tecnico, tecnico) || (actual && mismoTecnico(actual.tecnico, tecnico))) return 'La orden original es del mismo técnico: una garantía de otro técnico debe ser de uno distinto.';
  return '';
}

// Las órdenes que se pueden elegir como original: con técnico, sin cancelar, que no sean ya otra garantía, ni la misma orden, ni de `tecnico` (el de la garantía). Con texto busca por código, cliente,
// cédula, teléfono, dirección o técnico; sin texto solo ofrece las del mismo cliente (`cedula`). Las del mismo cliente van primero y luego las más recientes.
export function buscarOrdenesGarantia(ordenes, texto, { idExcluido = '', tecnico = '', cedula = '', limite = 8 } = {}) {
  const q = sinTildes(texto);
  const ced = String(cedula || '').replace(/\D/g, '');
  const delCliente = (o) => ced.length > 0 && String(o.cedula || '').replace(/\D/g, '') === ced;
  return ordenes
    .filter((o) => o.tecnico && o.tecnico !== SIN_TECNICO && o.estado !== 'CANCELADO' && !esGarantia(o) && claveOrden(o) !== idExcluido && !mismoTecnico(o.tecnico, tecnico))
    .filter((o) => (q ? [o.codigo, o.nombre, o.cedula, o.telefono, o.direccion, o.tecnico].some((v) => sinTildes(v).includes(q)) : delCliente(o)))
    .sort((a, b) => Number(delCliente(b)) - Number(delCliente(a)) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
    .slice(0, limite);
}
