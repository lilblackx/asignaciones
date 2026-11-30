import { faltaElPago } from './pagoCliente.js';
import { faltanDetalles } from './detallesOrden.js';

// Qué órdenes se lleva el cierre del día: las canceladas y las finalizadas completas. Una finalizada a la que le falta el pago del cliente
// o los detalles de la orden (fotos) se queda en la lista hasta que los tenga. La usan el cierre manual (useReports), el automático (el Worker de avisos) y la pantalla de Cierre diario.
export const entraEnCierre = (t) => t.estado === 'CANCELADO' || (t.estado === 'FINALIZADO' && !faltaElPago(t) && !faltanDetalles(t));

// Lo que pasaría si se hace el cierre ahora, para mostrarlo antes de confirmar:
//   finalizadas y canceladas: las que pasan al historial; porCompletar: finalizadas que se quedan (sin pago o sin fotos); abiertas: el resto, que sigue para mañana.
export function resumenCierre(ordenes = []) {
  const r = { finalizadas: 0, canceladas: 0, porCompletar: 0, abiertas: 0 };
  ordenes.forEach((t) => {
    if (t.estado === 'CANCELADO') r.canceladas += 1;
    else if (t.estado === 'FINALIZADO') r[entraEnCierre(t) ? 'finalizadas' : 'porCompletar'] += 1;
    else r.abiertas += 1;
  });
  return r;
}
