// Quién puede mandar cada aviso push. `perfil`: el de quien llama (ver utils/perfilRest); `destino`: target.type; `tipo`: el tipo del aviso.
import { puede } from '../../src/utils/permisos.js';

const AVISOS_DE_FINANZAS = ['pagoTecnico', 'adelantoTecnico', 'descuentoTecnico'];

// Avisar a un técnico es de quien asigna; avisar a la oficina o a los aprobadores lo hace cualquier cuenta activa (el técnico al pre-finalizar).
// Una PROMOTORA solo avisa a la oficina de una venta nueva, y solo si puede crear ventas. FINANZAS solo le avisa a un técnico que se le registró un pago, un adelanto o un descuento.
// Avisar a ADMINISTRACION de un cobro nuevo lo hace quien finaliza la orden (quien edita órdenes, o un técnico); nadie más, ni otro aviso a ese destino.
// ADMIN_LECTURA no envía ningún aviso. Los topes por tipo de cuenta (técnico, promotora, finanzas) no son permisos: siguen mirando el rol.
export function puedeNotificar(perfil, destino, tipo) {
  const rol = perfil && perfil.disabled !== true ? perfil.role || null : null;
  if (!rol || rol === 'ADMIN_LECTURA') return false;
  if (destino === 'administracion') return (rol === 'TECNICO' || puede(perfil, 'ordenes.editar')) && tipo === 'pagoCliente';
  if (rol === 'PROMOTORA') return destino === 'oficina' && tipo === 'nuevaVenta' && puede(perfil, 'ventas.crear');
  if (rol === 'FINANZAS') return destino === 'tecnico' && AVISOS_DE_FINANZAS.includes(tipo) && puede(perfil, 'finanzas.gestionar');
  if (destino === 'tecnico') return puede(perfil, 'ordenes.editar');
  return true;
}
