import Aviso from '../Aviso';
import { legible } from '../../utils/nombreTecnico';
import { diaLegible } from '../../utils/periodoReporte';
import { textoOrdenes } from '../../utils/finanzas';

// Las órdenes aprobadas y sin pagar de días anteriores al periodo elegido: un pago de este periodo no las incluye y, si nadie las mira, se quedan sin pagar.
// `ordenes`: [{ clave, codigo, tecnico, dia }] (aprobadasFueraDelPeriodo). Con `tecnico` habla solo de ese técnico (al registrar su pago). "Ver Por pagar" cambia el periodo a Por pagar, donde sí entran.
export default function AvisoFueraDelPeriodo({ ordenes, tecnico = '', onVerPorPagar }) {
  if (!ordenes || ordenes.length === 0) return null;
  const n = ordenes.length;
  const desde = diaLegible(ordenes[0].dia).slice(0, 5);
  const porTecnico = [...ordenes.reduce((m, o) => m.set(o.tecnico, (m.get(o.tecnico) || 0) + 1), new Map())];
  const titulo = tecnico
    ? `${legible(tecnico)} tiene ${textoOrdenes(n)} aprobada${n === 1 ? '' : 's'} de días anteriores sin pagar`
    : `${textoOrdenes(n)} aprobada${n === 1 ? '' : 's'} de días anteriores ${n === 1 ? 'sigue' : 'siguen'} sin pagar`;
  const detalle = tecnico
    ? `Son de antes de este periodo (desde el ${desde}) y este pago no ${n === 1 ? 'la incluye' : 'las incluye'}. Para pagar${n === 1 ? 'la' : 'las'} junto con lo demás, paga desde Por pagar.`
    : `Son de antes de este periodo (desde el ${desde}) y los pagos de este periodo no las incluyen. Págalas desde Por pagar.${porTecnico.length > 1 ? `\n${porTecnico.map(([t, c]) => `${legible(t)}: ${c}`).join(' · ')}` : ''}`;
  return (
    <Aviso
      nivel="atencion"
      role="status"
      titulo={titulo}
      codigos={ordenes.map((o) => o.codigo).filter(Boolean)}
      accion={onVerPorPagar ? { etiqueta: 'Ver Por pagar', onClick: onVerPorPagar } : undefined}
    >
      {detalle}
    </Aviso>
  );
}
