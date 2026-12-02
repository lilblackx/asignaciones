import { textoEquipo } from '../../utils/onuReciente';
import Insignia from '../Insignia';

// Lo que distingue a un equipo de otro en la lista de un cliente con varios: la marca del autorizado más recientemente y su serial (ver utils/onuReciente).
export default function DatosDeEquipo({ onu, reciente = false }) {
  const detalle = textoEquipo(onu);
  if (!reciente && !detalle) return null;
  return (
    <span className="block mt-1 space-y-1">
      {reciente && <Insignia tono="cielo" fuerte>Más reciente</Insignia>}
      {detalle && <span className="block text-etiqueta font-bold text-foreground break-words">{detalle}</span>}
    </span>
  );
}
