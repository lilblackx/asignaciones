import { Star } from 'lucide-react';
import { esInstalacion } from '../utils/instalacion';
import { esVentaDelTecnico } from '../utils/tecnicoVenta';
import Insignia from './Insignia';

// Marca discreta de una instalación que vendió el propio técnico (venía en la plantilla y sigue asignada a él): "Tu venta" para el
// técnico y "Venta" para la oficina. Mismo tamaño y estilo que las demás insignias. La estrella es la misma del aviso verde al crear la orden. No dice nada del pago.
export default function InsigniaVentaTecnico({ ticket, paraTecnico = false }) {
  if (!esInstalacion(ticket?.tipoTrabajo) || !esVentaDelTecnico(ticket.ventaTecnico, ticket.tecnico)) return null;
  const ayuda = paraTecnico ? 'Esta venta la trajiste tú.' : `Venta traída por ${ticket.tecnico}.`;
  return (
    <Insignia tono="ambar" icono={Star} title={ayuda} aria-label={ayuda} className="[&>svg]:fill-current">
      {paraTecnico ? 'Tu venta' : 'Venta'}
    </Insignia>
  );
}
