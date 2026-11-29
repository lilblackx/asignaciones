// La orden de tipo VALIDACION NAP: el técnico revisa una caja, no atiende a un cliente. No lleva datos del cliente, tipo de visita ni cobro. Al pre-finalizar anota la nomenclatura de la NAP
// (se guarda en `nap`), si es de 8 o 16 puertos, cuántos están libres y cuántos ocupados, y sube de 4 a 5 fotos:
//   validacionNap: { capacidad, libres, ocupados, fotos: [{ ruta, bytes }] }
// Las fotos van a Cloud Storage igual que las de los "Detalles de la orden" (ver utils/detallesOrden y storage.rules); el bucket las borra a los 60 días.
import { napSinDato } from './napPuerto.js';

export const MIN_FOTOS_NAP = 4;
export const MAX_FOTOS_NAP = 5;
export const CAPACIDADES_NAP = [8, 16];
// Con lo que se guarda una orden creada sin cliente: las listas, el historial y los reportes muestran este texto donde va el nombre.
export const NOMBRE_VALIDACION_NAP = 'Validación NAP';

export const esValidacionNap = (tipoTrabajo) => String(tipoTrabajo || '').trim().toUpperCase() === 'VALIDACION NAP';

export const datosNapDe = (ticket) => (ticket?.validacionNap && typeof ticket.validacionNap === 'object' ? ticket.validacionNap : null);
export const fotosNapDe = (ticket) => {
  const fotos = datosNapDe(ticket)?.fotos;
  return Array.isArray(fotos) ? fotos.filter((f) => f && typeof f.ruta === 'string' && f.ruta) : [];
};

const leerPuertos = (texto, capacidad, cuales) => {
  const limpio = String(texto ?? '').trim();
  if (limpio === '') return { error: `Indica los puertos ${cuales}.` };
  if (!/^\d{1,2}$/.test(limpio)) return { error: 'Escribe solo un número.' };
  const valor = Number(limpio);
  return capacidad && valor > capacidad ? { error: `La NAP es de ${capacidad} puertos.` } : { valor };
};

// Lo que escribe el técnico -> { valor: { nap, capacidad, libres, ocupados }, errores, error }. Los puertos libres y ocupados no pueden sumar más que la capacidad
// (pueden sumar menos: un puerto dañado no está libre ni ocupado).
export function parseValidacionNap({ nap, capacidad, libres, ocupados } = {}) {
  const errores = {};
  const nomenclatura = String(nap || '').trim();
  if (napSinDato(nomenclatura)) errores.nap = 'Indica la nomenclatura real de la NAP (no vale "SN").';
  const tamano = Number(capacidad);
  const conTamano = CAPACIDADES_NAP.includes(tamano);
  if (!conTamano) errores.capacidad = 'Marca si la NAP es de 8 o de 16 puertos.';
  const l = leerPuertos(libres, conTamano ? tamano : 0, 'libres');
  const o = leerPuertos(ocupados, conTamano ? tamano : 0, 'ocupados');
  if (l.error) errores.libres = l.error;
  if (o.error) errores.ocupados = o.error;
  if (conTamano && !l.error && !o.error && l.valor + o.valor > tamano) errores.ocupados = `Libres y ocupados suman ${l.valor + o.valor} y la NAP es de ${tamano} puertos.`;
  const error = Object.keys(errores).length > 0;
  return { errores, error, valor: error ? null : { nap: nomenclatura, capacidad: tamano, libres: l.valor, ocupados: o.valor } };
}

export function errorFotosNap(fotos) {
  const n = Array.isArray(fotos) ? fotos.length : 0;
  if (n < MIN_FOTOS_NAP) return `Sube al menos ${MIN_FOTOS_NAP} fotos de la NAP (llevas ${n}).`;
  return n > MAX_FOTOS_NAP ? `Son máximo ${MAX_FOTOS_NAP} fotos.` : '';
}

// ¿La orden tiene todo lo que se exige? La nomenclatura, el tamaño, los puertos libres y ocupados y las fotos.
export const validacionNapCompleta = (ticket) => !parseValidacionNap({ nap: ticket?.nap, ...datosNapDe(ticket) }).error && !errorFotosNap(fotosNapDe(ticket));

// "16 puertos · 5 libres · 11 ocupados"; '' si la orden no tiene los datos.
export function textoPuertosNap(ticket) {
  const d = datosNapDe(ticket);
  return d && CAPACIDADES_NAP.includes(d.capacidad) ? `${d.capacidad} puertos · ${d.libres} libres · ${d.ocupados} ocupados` : '';
}
