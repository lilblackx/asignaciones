// El comprobante del pago del cliente: la foto o captura que sube quien registra el pago. Va en Cloud Storage, en `comprobantes/{id de la orden}/{nombre}.jpg` (carpeta aparte de las fotos de las
// órdenes porque la ven menos roles: ADMIN, ADMINISTRACION, FINANZAS y el técnico de la orden; ver storage.rules). Cada parte del pago guarda solo el nombre del archivo en `comprobante`: la ruta se arma
// con el id de su orden, así una parte no puede apuntar al comprobante de otra. El bucket los borra a los 60 días, como las demás fotos.
export const CARPETA_COMPROBANTES = 'comprobantes';
const NOMBRE = /^[A-Za-z0-9._-]{1,76}\.jpg$/;

export const esNombreDeComprobante = (nombre) => typeof nombre === 'string' && NOMBRE.test(nombre);

// Las formas de pago que llevan comprobante: todas menos efectivo. Al técnico se le exige solo en las instalaciones (en las demás órdenes es opcional, como para la oficina); las reglas de Firestore hacen lo mismo.
export const exigeComprobante = (forma) => Boolean(forma) && forma !== 'Efectivo';

export const MENSAJE_FALTA_COMPROBANTE = 'Sube la foto o captura del comprobante de este pago.';

export const rutaComprobante = (ticketId, nombre) => (ticketId && esNombreDeComprobante(nombre) ? `${CARPETA_COMPROBANTES}/${String(ticketId)}/${nombre}` : '');

// El número de la parte y la hora, así volver a intentar no pisa un archivo anterior (Storage no deja sobrescribir).
export const nombreDeComprobante = (indice, ahora = Date.now()) => `p${indice + 1}-${ahora.toString(36)}.jpg`;

// El pago ya validado ({ pago, pagos? }) con los nombres de los comprobantes recién subidos en sus partes (`nombres[i]` es el de la parte i; '' o sin él, la parte queda como venía).
export function conNombresDeComprobante(valor, nombres) {
  const mixto = Array.isArray(valor.pagos) && valor.pagos.length > 1;
  const partes = (mixto ? valor.pagos : [valor.pago]).map((parte, i) => (nombres[i] ? { ...parte, comprobante: nombres[i] } : parte));
  return { ...valor, pago: partes[0], ...(mixto ? { pagos: partes } : {}) };
}
