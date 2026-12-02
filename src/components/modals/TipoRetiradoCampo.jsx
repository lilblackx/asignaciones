import { TIPOS_DE_EQUIPO } from '../../constants';
import SelectMenu from '../SelectMenu';
import Campo from '../Campo';

// El tipo (MRTV, MTV, MR o SM) del equipo que el técnico le quitó al cliente en un cambio o retiro de equipos: es lo que Almacén espera recibir (ver utils/almacen).
const ITEMS = [{ value: '', label: 'Elige el tipo de equipo' }, ...TIPOS_DE_EQUIPO.map((t) => ({ value: t, label: t }))];

export default function TipoRetiradoCampo({ valor, onValor, error }) {
  return (
    <Campo id="pf-tipo-retirado" etiqueta="Tipo del equipo que retiraste" requisito="obligatorio" error={error} className="rounded-campo border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-3">
      <SelectMenu id="pf-tipo-retirado" ariaLabel="Tipo del equipo que retiraste" value={valor} onChange={onValor} items={ITEMS} />
      <p className="text-etiqueta text-muted-foreground ml-1">Es el que tienes que entregar en Almacén.</p>
    </Campo>
  );
}
