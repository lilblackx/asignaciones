import { getTipoTrabajoEstilo } from '../utils/ticketDisplay';
import { esGarantia, esTipoGarantia } from '../utils/garantia';
import { oracion } from '../utils/oracion';

// La etiqueta del tipo de trabajo de una orden. Al técnico, si la orden es una garantía de otro técnico, se le pega un segundo tramo («Otro técnico»)
// para que no piense que la garantía es suya; no dice el código ni el nombre del otro técnico. La oficina ve el chip de siempre (y su insignia «Garantía de IO123»).
export default function ChipTipoTrabajo({ ticket, paraTecnico = false, className = '' }) {
  const tipo = ticket.tipoTrabajo || 'AVERÍA';
  const base = 'text-etiqueta font-black px-1.5 py-0.5';
  const estilo = getTipoTrabajoEstilo(tipo).badge;
  if (!paraTecnico || !esGarantia(ticket)) {
    return <span className={`${base} rounded ${estilo} ${className}`}>{oracion(tipo)}</span>;
  }
  const ayuda = 'Esta garantía no es tuya: la orden original la hizo otro técnico.';
  return (
    <span className={`inline-flex items-stretch ${className}`} title={ayuda}>
      <span className={`${base} rounded-l ${estilo}`}>{oracion(tipo)}</span>
      <span className={`${base} rounded-r bg-teal-400 text-teal-950`}>{esTipoGarantia(tipo) ? 'Otro técnico' : 'Garantía de otro técnico'}</span>
    </span>
  );
}
