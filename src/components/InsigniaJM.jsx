import { esOltJM } from '../utils/olt';
import Insignia from './Insignia';

// Marca "JM" de una orden cuyo cliente depende de la OLT de JMTV (campo `olt`). Solo la ven Finanzas y la Revisión de órdenes; es informativa,
// no cambia el pago. Mismo tamaño que la marca "Venta", en violeta para no confundirlas, y sin más texto.
export default function InsigniaJM({ orden, className = '' }) {
  if (!esOltJM(orden?.olt)) return null;
  return <Insignia tono="violeta" className={`align-middle ${className}`}>JM</Insignia>;
}
