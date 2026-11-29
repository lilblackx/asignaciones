import { textoEquipo } from '../../utils/onuReciente';

// Lo que distingue a un equipo de otro en la lista de un cliente con varios: la marca del autorizado más recientemente y su serial (ver utils/onuReciente).
export default function DatosDeEquipo({ onu, reciente = false }) {
  const detalle = textoEquipo(onu);
  if (!reciente && !detalle) return null;
  return (
    <span className="block mt-1 space-y-1">
      {reciente && <span className="inline-block text-etiqueta font-black px-2 py-0.5 rounded-full bg-sky-700 text-white">Más reciente</span>}
      {detalle && <span className="block text-etiqueta font-bold text-foreground break-words">{detalle}</span>}
    </span>
  );
}
