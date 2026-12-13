// La red de seguridad de Administración: que ningún cobro (cobrosClientes) se quede distinto de su orden o de su pago. La app ya los actualiza al cerrar, editar o cancelar una orden y al registrar el pago,
// pero esas escrituras van en segundo plano y pueden fallar (sin señal, sin permiso, la app cerrada a la mitad). Al abrir Administración se compara lo que hay y se corrige:
//   PAGO    el cliente ya tiene un pago guardado (pagosOrdenes) y el cobro no lo muestra
//   ORDEN   la orden finalizada o cancelada pide otra cosa (monto, retirar el cobro, avisar del cambio): la misma regla de siempre (sincronizarCobro)
//   FALTA   una orden finalizada que lleva cobro y no lo tiene
// Un cobro retirado a mano se respeta. Funciones puras: las usan el hook, la escritura y las pruebas.
import { armarCobro, sincronizarCobro } from './cobrosClientes.js';
import { lineaDePago, pagoClienteDe, resumenDePago } from './pagoEnOrden.js';
import { diaDe } from './totalesMes.js';

// Desde cuándo existen los cobros de Administración: a las órdenes cerradas antes no se les crea uno.
export const FECHA_INICIO_COBROS = '2026-10-29';
const ESTADOS_CERRADOS = ['FINALIZADO', 'CANCELADO'];

export const resumenDelPagoGuardado = (pago) => resumenDePago(pago, pago?.corregidoPor ? { corregidoPor: pago.corregidoPor, corregidoEn: pago.corregidoEn } : {});

// Los cambios para que el cobro muestre el pago guardado, o null si ya lo muestra, no hay pago o el cobro no está vigente.
export function cambiosPorPago(cobro, pago, { por, ahora }) {
  if (!cobro || cobro.anulado || pagoClienteDe(cobro) || !pago) return null;
  const resumen = resumenDelPagoGuardado(pago);
  if (!resumen) return null;
  const entrada = { en: ahora, por, detalle: `Pago del cliente copiado al cobro (no se había copiado): ${lineaDePago(resumen)}` };
  return { pagoCliente: resumen, actualizadoEn: ahora, historial: [...(cobro.historial || []), entrada] };
}

// Los cambios para que el cobro siga a su orden ya cerrada, o null. Una orden abierta (devuelta, reabierta) no se toca: su cobro la sigue cuando se vuelva a cerrar.
export function cambiosPorOrden(cobro, orden, { por, ahora }) {
  if (!cobro || !orden || !ESTADOS_CERRADOS.includes(orden.estado)) return null;
  return sincronizarCobro(cobro, orden, { por, ahora })?.cambios || null;
}

// El cobro que debería existir de esa orden, o null (no está finalizada, es anterior a los cobros o no lleva cobro).
export function cobroQueFalta(orden, { por, ahora }) {
  if (orden?.estado !== 'FINALIZADO') return null;
  const finalizada = Number(orden.finalizadoEn) || 0;
  if (!(finalizada > 0) || diaDe(finalizada) < FECHA_INICIO_COBROS) return null;
  return armarCobro(orden, { por, ahora });
}

// Qué escribir para un arreglo, con el cobro, la orden y el pago tal como están ahora: { crear: cobro } (FALTA), { cambios } (PAGO y ORDEN) o null si ya no hay nada que hacer (otra persona lo corrigió).
// La usan la app (dentro de una transacción) y el Worker (con una condición sobre la versión leída del cobro).
export function escrituraDelArreglo({ tipo }, { cobro = null, orden = null, pago = null }, { por, ahora }) {
  if (tipo === 'FALTA') {
    const nuevo = cobro ? null : cobroQueFalta(orden, { por, ahora });
    return nuevo ? { crear: nuevo } : null;
  }
  if (!cobro) return null;
  const cambios = tipo === 'PAGO' ? cambiosPorPago(cobro, pago, { por, ahora }) : cambiosPorOrden(cobro, orden, { por, ahora });
  return cambios ? { cambios } : null;
}

// Todo lo que hay que corregir con lo que se tiene a la vista. `ordenes`: { id: orden cerrada }; `pagos`: { id: pago guardado }; `sinCobro`: ids de órdenes de las que se comprobó que no tienen cobro.
// Devuelve [{ id, tipo, codigo, marca }]: `marca` identifica ese arreglo sobre esa versión del cobro, para no intentarlo dos veces seguidas.
export function porConciliar({ cobros = [], ordenes = {}, pagos = {}, sinCobro = [] }, { por = '', ahora = 0 } = {}) {
  const lista = [];
  const agregar = (id, tipo, codigo, version) => lista.push({ id, tipo, codigo: codigo || 'S/C', marca: `${id}|${tipo}|${version}` });
  for (const c of cobros) {
    if (cambiosPorPago(c, pagos[c.id], { por, ahora })) agregar(c.id, 'PAGO', c.codigo, c.actualizadoEn);
    else if (cambiosPorOrden(c, ordenes[c.id], { por, ahora })) agregar(c.id, 'ORDEN', c.codigo, c.actualizadoEn);
  }
  for (const id of sinCobro) {
    if (cobroQueFalta(ordenes[id], { por, ahora })) agregar(id, 'FALTA', ordenes[id].codigo, ordenes[id].finalizadoEn);
  }
  return lista;
}

export const TEXTO_ARREGLO = { PAGO: 'se agregó el pago del cliente', ORDEN: 'se actualizó según su orden', FALTA: 'se creó el cobro que faltaba' };
