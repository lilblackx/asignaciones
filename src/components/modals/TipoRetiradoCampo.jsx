import { TIPOS_DE_EQUIPO } from '../../constants';
import SelectMenu from '../SelectMenu';

// El tipo (MRTV, MTV, MR o SM) del equipo que el técnico le quitó al cliente en un cambio o retiro de equipos: es lo que Almacén espera recibir (ver utils/almacen).
const ITEMS = [{ value: '', label: 'Elige el tipo de equipo' }, ...TIPOS_DE_EQUIPO.map((t) => ({ value: t, label: t }))];

export default function TipoRetiradoCampo({ valor, onValor, error }) {
  return (
    <div className="space-y-1 rounded-campo border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-3">
      <label htmlFor="pf-tipo-retirado" className="text-xs font-bold text-card-foreground ml-1">
        Tipo del equipo que retiraste <span className="font-normal text-red-700 dark:text-red-400">(obligatorio)</span>
      </label>
      <SelectMenu id="pf-tipo-retirado" ariaLabel="Tipo del equipo que retiraste" value={valor} onChange={onValor} items={ITEMS} />
      <p className="text-etiqueta text-muted-foreground ml-1">Es el que tienes que entregar en Almacén.</p>
      {error && <p role="alert" className="text-etiqueta text-red-700 dark:text-red-400 font-bold ml-1">{error}</p>}
    </div>
  );
}
